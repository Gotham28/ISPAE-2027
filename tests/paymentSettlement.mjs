import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Client } from 'pg';
import { createServer } from 'vite';
import { requireIspaePaymentTestDatabase } from './paymentTestDatabase.mjs';

const sign = (secret, payload) => createHmac('sha256', secret).update(payload).digest('hex');
const amount = 950000;

const testDatabaseUrl = requireIspaePaymentTestDatabase();

test('synthetic live settlement, access recovery and scheduled receipts', async context => {
  const url = new URL(testDatabaseUrl.href);
  const admin = new Client({ connectionString: url.href });
  await admin.connect();
  const dbName = 'settlement_' + randomUUID().replaceAll('-', '');
  let created = false;
  let db;
  let app;
  let pool;
  context.after(async () => {
    try {
      await pool?.end();
      await app?.close();
      await db?.end();
      if (created) await admin.query('DROP DATABASE ' + dbName);
    } finally {
      await admin.end();
    }
  });
  await admin.query('CREATE DATABASE ' + dbName);
  created = true;
  url.pathname = '/' + dbName;
  db = new Client({ connectionString: url.href });
  await db.connect();
  const apply = async path => db.query(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
  await apply('db/schema.sql');
  await apply('db/payments.sql');
  const key = randomUUID();
  const webhookKey = randomUUID();
  const reportKey = randomUUID();
  const cronKey = randomUUID();
  Object.assign(process.env, {
    DATABASE_URL: url.href, PAYMENT_MODE: 'live', VERCEL_ENV: 'production',
    PAYMENT_TEST_PREVIEW: 'false', PAYMENT_ORDERS_PAUSED: 'true',
    ISPAE_ORIGIN: 'https://conference.example.org',
    RAZORPAY_KEY_ID: 'rzp_live_synthetic', RAZORPAY_KEY_SECRET: key, RAZORPAY_WEBHOOK_SECRET: webhookKey,
    PAYMENT_ADMIN_TOKEN: 'invalid', PAYMENT_EMAILS_ENABLED: 'true', CRON_SECRET: cronKey,
  });
  delete process.env.PAYMENT_RECEIPTS_FROM;
  delete process.env.PAYMENT_LIVE_TEST_CODE;
  delete process.env.EMAIL_FROM;

  const payments = new Map();
  const mail = [];
  context.mock.method(globalThis, 'fetch', (input, options) => {
    const url = new URL(input);
    if (url.href === 'https://api.resend.com/emails') {
      mail.push(options.headers['Idempotency-Key']);
      return mail.length === 1 ? new Response(null, { status: 503 }) : Response.json({ id: 'synthetic_mail' });
    }
    assert.equal(url.origin, 'https://api.razorpay.com');
    const [, , resource, id, child] = url.pathname.split('/');
    if (resource === 'orders' && !id && options.method === 'POST') {
      const order = JSON.parse(options.body);
      assert.equal(order.amount, 1000);
      assert.equal(order.currency, 'INR');
      return Response.json({ ...order, id: 'order_LiveTest10' });
    }
    if (resource === 'orders' && child === 'payments') {
      return Response.json({ items: [...payments.values()].filter(payment => payment.order_id === id) });
    }
    assert.equal(resource, 'payments');
    assert.ok(payments.has(id), 'No provider call without a synthetic payment');
    return Response.json(payments.get(id));
  });

  app = await createServer({ configFile: false, envFile: false, optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false } });
  const { handlePayment } = await app.ssrLoadModule('/server/paymentHandler.ts');
  const { database, retryPaymentAccess } = await app.ssrLoadModule('/server/payments.ts');
  const { deliverReceipt, reconcileOpenOrders } = await app.ssrLoadModule('/server/paymentJobs.ts');
  const { default: cron } = await app.ssrLoadModule('/api/cron/emails.ts');
  pool = database();

  async function post(action, fields, headers = {}, expected = 200) {
    const response = await handlePayment(new Request('http://127.0.0.1/api/payments/' + action, {
      method: 'POST', body: JSON.stringify(fields), headers: { 'Content-Type': 'application/json', ...headers },
    }));
    const result = await response.json();
    assert.equal(response.status, expected, action + ' ' + JSON.stringify(result));
    return result;
  }
  async function delegate(label) {
    const ref = 'ISPAE27-' + randomUUID().replaceAll('-', '').slice(0, 24).toUpperCase();
    const email = label + '@example.org';
    const { rows: [{ id }] } = await db.query(`
      INSERT INTO registrations (reference_code,name,email,contact_no,designation,institution,state_city,category,dietary,payment_status)
      VALUES ($1,'Synthetic delegate',$2,'1234567890','Doctor','Fixture','Kochi','ISPAE Member','Veg','pending') RETURNING id`, [ref, email]);
    const orderId = 'order_' + label;
    await db.query(`
      INSERT INTO payment_orders (registration_id,mode,razorpay_order_id,category,tariff_period,currency,amount_minor,status)
      VALUES ($1,'live',$2,'ISPAE Member','early','INR',$3,'open')`, [id, orderId, amount]);
    return { id, orderId, lookup: { ref, email } };
  }
  function capture(account, label, refunded = 0) {
    const payment = {
      id: 'pay_' + label, order_id: account.orderId, amount, currency: 'INR', captured: true,
      status: refunded === amount ? 'refunded' : 'captured', amount_refunded: refunded, method: 'upi',
    };
    payments.set(payment.id, payment);
    return payment;
  }
  async function event(event, payload, created_at) {
    const fields = { event, payload, created_at };
    await post('webhook', fields, {
      'x-razorpay-event-id': randomUUID(), 'x-razorpay-signature': sign(webhookKey, JSON.stringify(fields)),
    });
  }
  const captureEvent = payment => event('payment.captured', { payment: { entity: payment } });
  const refundEvent = (payment, id, amount) => event('refund.processed', {
    refund: { entity: { id: 'rfnd_' + id, payment_id: payment.id, currency: 'INR', status: 'processed', amount } },
  });
  const status = async account => (await post('status', account.lookup)).payment;
  const access = async account => (await db.query(`
    SELECT p.source, p.paid_at AS "paidAt", r.paid_at AS "registrationPaidAt"
    FROM ispae_2027.paid_registrations p JOIN registrations r ON r.id=p.registration_id WHERE p.registration_id=$1`,
  [account.id])).rows[0];

  // Use fixture keys and a disposable database. Neither call creates a real order.
  assert.deepEqual(await post('config', {}), { mode: 'live', preview: false, state: 'unavailable' });
  await post('create-order', {}, {}, 503);
  process.env.PAYMENT_ORDERS_PAUSED = 'false';
  try {
    assert.deepEqual(await post('config', {}), { mode: 'live', preview: false, state: 'enabled' });
    const fee = await post('quote', { category: 'ISPAE Member' });
    assert.equal(fee.enabled, true);
    assert.equal(fee.amountPaise, amount);
    assert.equal((await db.query('SELECT 1 FROM payment_orders')).rowCount, 0);
  } finally {
    process.env.PAYMENT_ORDERS_PAUSED = 'true';
  }

  const unavailable = await delegate('unavailable');
  const unavailablePayment = capture(unavailable, 'Unavailable', 1000);
  const verified = await post('verify', {
    ...unavailable.lookup, razorpay_order_id: unavailable.orderId, razorpay_payment_id: unavailablePayment.id,
    razorpay_signature: sign(key, unavailable.orderId + '|' + unavailablePayment.id),
  });
  assert.equal(verified.payment.status, 'partially_refunded');
  assert.equal((await status(unavailable)).receipt.refundedMinor, 1000);
  assert.equal((await db.query('SELECT 1 FROM payment_access_sync WHERE registration_id=$1', [unavailable.id])).rowCount, 1);
  await apply('database/abstracts.sql');
  await apply('database/reviewers.sql');
  await apply('database/abstract-workflow.sql');
  await apply('database/emails.sql');
  await db.query('UPDATE payment_access_sync SET retry_at=now()');
  await retryPaymentAccess();
  const recovered = await access(unavailable);
  assert.equal(recovered.source, 'razorpay');
  assert.deepEqual(recovered.paidAt, recovered.registrationPaidAt);
  assert.equal((await db.query('SELECT 1 FROM payment_access_sync')).rowCount, 0);

  const before = await delegate('before');
  const beforePayment = capture(before, 'Before');
  await refundEvent(beforePayment, 'Before', 10000);
  await captureEvent(beforePayment);
  const after = await delegate('after');
  const afterPayment = capture(after, 'After');
  await captureEvent(afterPayment);
  assert.equal((await access(after)).source, 'razorpay');
  await refundEvent(afterPayment, 'After', 10000);
  for (const account of [before, after]) {
    const local = await status(account);
    assert.equal(local.status, 'partially_refunded');
    assert.equal(local.receipt.refundedMinor, 10000);
    assert.equal((await access(account)).source, 'razorpay');
  }

  const earlier = Math.floor(Date.now() / 1000) - 7200;
  await event('payment.captured', { payment: { entity: beforePayment } }, earlier);
  assert.equal((await access(before)).paidAt.getTime(), earlier * 1000);
  const extraPayment = capture(before, 'Extra');
  await captureEvent(extraPayment);
  await refundEvent(beforePayment, 'BeforeFull', amount - 10000);
  assert.ok((await access(before)).paidAt.getTime() > earlier * 1000);
  const extra = await status(before);
  assert.equal(extra.receipt.id, beforePayment.id);
  assert.equal(new Date(extra.receipt.paidAt).getTime(), earlier * 1000);
  assert.equal(extra.status, 'partially_refunded');
  assert.equal(extra.receipt.extraCapture, true);
  assert.equal(extra.receipt.capturedMinor, amount * 2);
  assert.equal(extra.receipt.totalRefundedMinor, amount);
  assert.equal((await access(before)).source, 'razorpay');

  capture(before, 'Extra', amount);
  await db.query('UPDATE payment_orders SET reconcile_after=now() WHERE razorpay_order_id=$1', [before.orderId]);
  await reconcileOpenOrders();
  const refunded = await status(before);
  assert.equal(refunded.receipt.id, beforePayment.id);
  assert.equal(new Date(refunded.receipt.paidAt).getTime(), earlier * 1000);
  assert.equal(refunded.status, 'refunded');
  assert.equal(refunded.receipt.totalRefundedMinor, 2 * amount);
  assert.equal(await access(before), undefined);
  await captureEvent(extraPayment);
  assert.equal((await status(before)).status, 'refunded');
  assert.equal(await access(before), undefined);

  const manual = await delegate('manual');
  await db.query("INSERT INTO ispae_2027.paid_registrations (registration_id,source) VALUES ($1,'manual')", [manual.id]);
  const manualPayment = capture(manual, 'Manual');
  await refundEvent(manualPayment, 'ManualFull', amount);
  assert.equal((await status(manual)).status, 'refunded');
  assert.equal((await access(manual)).source, 'manual');

  // A reconciled registration predates the gateway. Do not create a
  // payment ID or add it to the amount captured through Razorpay.
  const legacyLookup = { ref: 'ISPAE27-' + 'A'.repeat(24), email: 'earlier@example.org' };
  await db.query(`
    INSERT INTO registrations (reference_code,name,email,contact_no,designation,institution,state_city,
      category,dietary,payment_status,manual_payment_confirmed_at)
    VALUES ($1,'Earlier delegate',$2,'1234567890','Doctor','Fixture','Kochi','ISPAE Member','Veg','paid',now())`,
    [legacyLookup.ref, legacyLookup.email]);
  assert.deepEqual((await post('status', legacyLookup)).payment, { status: 'manually_paid', enabled: false, mode: 'live' });
  const { paymentAction } = await app.ssrLoadModule('/server/payments.ts');
  const attempt = await paymentAction('create-order', legacyLookup);
  assert.equal(attempt.payment.status, 'manually_paid');
  assert.equal(attempt.checkout, undefined);

  process.env.PAYMENT_ADMIN_TOKEN = reportKey;
  await apply('db/payments.sql');
  const { rows } = await post('report', {}, { Authorization: 'Bearer ' + reportKey });
  const prior = rows.find(row => row.reference === legacyLookup.ref);
  assert.equal(prior.status, 'manually_paid');
  assert.equal(prior.captured, 0);
  assert.equal(prior.paymentId, null);
  assert.equal(prior.orderId, null);
  const reportExtra = rows.find(row => row.paymentId === extraPayment.id);
  assert.equal(reportExtra.extraCapture, true);
  assert.equal(reportExtra.refunded, amount);
  assert.equal(reportExtra.refundState, 'processed');
  assert.equal(rows.find(row => row.paymentId === unavailablePayment.id).refunded, 1000);

  await apply('database/abstract-emails.sql');
  const recipient = await delegate('receipt');
  const receiptPayment = capture(recipient, 'Receipt');
  await captureEvent(receiptPayment);
  Object.assign(process.env, { RESEND_API_KEY: 'synthetic', PAYMENT_RECEIPTS_FROM: 'demo@example.org' });
  await db.query(`
    WITH synthetic AS (
      INSERT INTO registrations (reference_code,name,email,contact_no,designation,institution,state_city,category,dietary)
      SELECT 'Mail-' || n,'Synthetic delegate',n || '@example.org','1234567890','Doctor','Fixture','Kochi','ISPAE Member','Veg'
      FROM generate_series(1,80) n RETURNING id
    )
    INSERT INTO ispae_2027.email_outbox (kind,registration_id) SELECT 'registration_received',id FROM synthetic`);
  assert.equal(await deliverReceipt(), false);
  assert.equal(mail.length, 0);
  await db.query("UPDATE ispae_2027.email_outbox SET status='sent', sent_at=now() - interval '25 hours' WHERE id=1");
  assert.equal(await deliverReceipt(), false);
  await db.query("UPDATE ispae_2027.email_outbox SET status='sent', sent_at=now() - interval '25 hours' WHERE id<=20");
  assert.equal(await deliverReceipt(), false);
  await db.query("UPDATE ispae_2027.email_outbox SET status='sent', sent_at=now() - interval '25 hours' WHERE id=21");
  assert.equal(await deliverReceipt(), true);
  assert.deepEqual(mail, ['ispae-receipt/' + receiptPayment.id]);
  await db.query("UPDATE payment_transactions SET receipt_retry_at=now() WHERE razorpay_payment_id=$1", [receiptPayment.id]);
  const response = { setHeader() {}, end() {} };
  await cron({ headers: { authorization: 'Bearer ' + cronKey } }, response);
  assert.deepEqual(mail, ['ispae-receipt/' + receiptPayment.id, 'ispae-receipt/' + receiptPayment.id]);
  const { rows: [delivery] } = await db.query(`
    SELECT receipt_attempts, receipt_sent_at FROM payment_transactions WHERE razorpay_payment_id=$1`, [receiptPayment.id]);
  assert.equal(delivery.receipt_attempts, 2);
  assert.ok(delivery.receipt_sent_at);

  // Hold the eligibility row through a full refund so the access update must be deferred.
  // Submission stays open, but the refunded registration must not count as a paid presenter.
  const { submitAbstract } = await app.ssrLoadModule('/server/abstractWorkflow.ts');
  const submit = account => submitAbstract(pool, randomUUID(), account.lookup.ref, account.lookup.email, {
    title: 'Synthetic submission', authors: 'Test Author', institution: 'Fixture', category: 'Test',
    preferredFormat: 'Oral', body: 'Synthetic content', document: null, format: null,
  });
  const { presenterPaid, presenterPaidOnTime } = await app.ssrLoadModule('/server/presenterPayment.ts');
  const eligibility = async account => {
    const submitted = await submit(account);
    return (await pool.query(`SELECT ${presenterPaid} AS paid, ${presenterPaidOnTime} AS timely
      FROM ispae_2027.abstracts a WHERE a.id=$1`, [submitted.id])).rows[0];
  };
  const locked = await delegate('locked');
  const lockedPayment = capture(locked, 'Locked');
  await captureEvent(lockedPayment);
  await db.query('BEGIN');
  try {
    await db.query('SELECT 1 FROM ispae_2027.paid_registrations WHERE registration_id=$1 FOR UPDATE', [locked.id]);
    await refundEvent(lockedPayment, 'Locked', amount);
    assert.equal((await access(locked)).source, 'razorpay');
    assert.equal((await db.query('SELECT payment_status FROM registrations WHERE id=$1', [locked.id])).rows[0].payment_status, 'refunded');
    assert.equal((await db.query('SELECT 1 FROM payment_access_sync WHERE registration_id=$1', [locked.id])).rowCount, 1);
    assert.deepEqual(await eligibility(locked), { paid: false, timely: false });
  } finally {
    await db.query('ROLLBACK');
  }
  await db.query('UPDATE payment_access_sync SET retry_at=now() WHERE registration_id=$1', [locked.id]);
  await retryPaymentAccess();
  assert.equal(await access(locked), undefined);
  assert.equal((await eligibility(manual)).paid, true);
  assert.equal((await eligibility(after)).paid, true);

  // Exercise the actual form API, order and signed capture with no external calls.
  const { register } = await app.ssrLoadModule('/server/registerHandler.ts');
  const { LIVE_TEST: category } = await app.ssrLoadModule('/src/config/registration.ts');
  const testCode = randomUUID().replaceAll('-', '');
  process.env.PAYMENT_ORDERS_PAUSED = 'false';
  await post('quote', { category, testCode }, {}, 403);
  process.env.PAYMENT_LIVE_TEST_CODE = testCode;
  assert.equal((await post('config', {})).liveTest, true);
  await post('quote', { category }, {}, 403);
  const quote = await post('quote', { category, testCode });
  assert.equal(quote.amountPaise, 1000);
  assert.equal(quote.currency, 'INR');
  const details = {
    action: 'register', requestId: randomUUID(), email: 'organiser@example.org', name: 'Organiser',
    contactNo: '1234567890', designation: 'Tester', institution: 'Fixture', stateCity: 'Kochi', dietary: 'Veg',
    category, testCode, period: quote.period, amountPaise: quote.amountPaise,
  };
  async function submitTest(overrides) {
    const res = { setHeader() {}, end(value) { this.data = JSON.parse(value); } };
    await register({ method: 'POST', headers: { 'content-type': 'application/json' }, body: { ...details, ...overrides } }, res);
    return res;
  }
  async function saveTest(overrides, expected) {
    const res = await submitTest(overrides);
    assert.equal(res.statusCode, expected, JSON.stringify(res.data));
    return res.data.registration;
  }
  await saveTest({ testCode: 'wrong' }, 400);
  await saveTest({ amountPaise: 1 }, 409);
  await saveTest({ category: 'Non ISPAE Member' }, 409);
  const attempts = await Promise.all([submitTest({}), submitTest({ email: 'second@example.org' })]);
  assert.deepEqual(attempts.map(res => res.statusCode).sort(), [201, 400]);
  const saved = attempts.find(res => res.statusCode === 201).data.registration;
  assert.match(saved.referenceCode, /^ISPAE27-TEST-[A-F0-9]{24}$/);
  assert.equal(saved.emailing, false);
  assert.equal((await saveTest({ email: saved.email }, 201)).referenceCode, saved.referenceCode);
  await saveTest({ email: 'third@example.org' }, 400);
  assert.equal((await post('config', {})).liveTest, undefined);
  const lookup = { ref: saved.referenceCode, email: saved.email };
  const params = { ...lookup, amountPaise: 1000, period: quote.period };
  await post('create-order', { ...params, amountPaise: 1 }, {}, 409);
  const { checkout } = await post('create-order', params);
  assert.equal(checkout.amount, 1000);
  assert.equal((await post('create-order', params)).checkout.orderId, checkout.orderId);
  delete process.env.PAYMENT_LIVE_TEST_CODE;
  await post('create-order', params, {}, 409);
  const paidTest = capture(checkout, 'LiveTest10');
  paidTest.amount = 1000;
  await captureEvent(paidTest);
  const { rows: [{ id }] } = await db.query('SELECT id FROM registrations WHERE category=$1', [category]);
  const result = await status({ lookup });
  assert.equal(result.status, 'paid');
  assert.equal(result.receipt.amountMinor, 1000);
  const report = await post('report', {}, { Authorization: 'Bearer ' + reportKey });
  const testRow = report.rows.find(row => row.reference === saved.referenceCode);
  assert.equal(testRow.captured, 1000);
  assert.equal(testRow.receiptStatus, null);
  assert.equal(await access({ id }), undefined);
  assert.equal((await db.query('SELECT 1 FROM ispae_2027.email_outbox WHERE registration_id=$1', [id])).rowCount, 0);
  await assert.rejects(submit({ lookup }), /No registration matches/);
});
