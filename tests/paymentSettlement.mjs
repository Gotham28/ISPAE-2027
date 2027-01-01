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
  // This database has no table for passes, all through this test: payments, lookups and receipts go on without it.
  assert.deepEqual([verified.payment.registered, verified.payment.pass], [true, undefined]);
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
  assert.deepEqual((await post('status', legacyLookup)).payment, { status: 'manually_paid', enabled: false, mode: 'live', registered: true });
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
  // Everyone before this person had a receipt earlier.
  await db.query("UPDATE payment_transactions SET receipt_sent_at=now() - interval '25 hours' WHERE razorpay_payment_id <> $1", [receiptPayment.id]);
  // The same 80 emails: sent today they fill the day. Only waiting, they never hold up a receipt.
  await db.query("UPDATE ispae_2027.email_outbox SET status='sent', sent_at=now()");
  assert.equal(await deliverReceipt(), false);
  assert.equal(mail.length, 0);
  await db.query("UPDATE ispae_2027.email_outbox SET status='sent', sent_at=now() - interval '25 hours' WHERE id=1");
  assert.equal(await deliverReceipt(), false);
  await db.query("UPDATE ispae_2027.email_outbox SET status='sent', sent_at=now() - interval '25 hours' WHERE id<=20");
  assert.equal(await deliverReceipt(), false);
  await db.query("UPDATE ispae_2027.email_outbox SET status='queued', sent_at=NULL WHERE id=21");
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
  // Paid back in full. The organisers' own row in the payment list is still there, but alone it registers nobody.
  assert.equal((await eligibility(manual)).paid, false);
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

// With the first version of the email table, as in production: database/abstract-emails.sql is not applied. With passes.
test('a person is registered only once their payment is confirmed', async context => {
  const url = new URL(testDatabaseUrl.href);
  const admin = new Client({ connectionString: url.href });
  await admin.connect();
  const dbName = 'registered_' + randomUUID().replaceAll('-', '');
  await admin.query('CREATE DATABASE ' + dbName);
  url.pathname = '/' + dbName;
  const db = new Client({ connectionString: url.href });
  await db.connect();
  let app;
  let pool;
  context.after(async () => {
    await pool?.end();
    await app?.close();
    await db.end();
    await admin.query(`DROP DATABASE ${dbName} WITH (FORCE)`);
    await admin.end();
  });
  for (const path of ['db/schema.sql', 'db/payments.sql', 'database/emails.sql', 'database/abstracts.sql', 'database/reviewers.sql', 'database/abstract-workflow.sql', 'database/passes.sql']) {
    await db.query(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
  }
  const secret = randomUUID(), webhookKey = randomUUID(), reportKey = randomUUID(), cronKey = randomUUID();
  Object.assign(process.env, {
    DATABASE_URL: url.href, PAYMENT_MODE: 'live', VERCEL_ENV: 'production', PAYMENT_TEST_PREVIEW: 'false', PAYMENT_ORDERS_PAUSED: 'false',
    ISPAE_ORIGIN: 'https://conference.example.org', RAZORPAY_KEY_ID: 'rzp_live_synthetic', RAZORPAY_KEY_SECRET: secret,
    RAZORPAY_WEBHOOK_SECRET: webhookKey, PAYMENT_ADMIN_TOKEN: reportKey, CRON_SECRET: cronKey, PAYMENT_EMAILS_ENABLED: 'true',
    PAYMENT_RECEIPTS_FROM: 'demo@example.org', RESEND_API_KEY: 'synthetic', EMAIL_FROM: 'demo@example.org',
    PASS_EMAILS_FROM: new Date(Date.now() - 60000).toISOString().replace(/\.\d+/, ''),
  });
  const passMail = [];
  const payments = new Map();
  let mail = [];
  let down = false;
  let orders = 0;
  context.mock.method(globalThis, 'fetch', async (input, options) => {
    const target = new URL(input);
    if (target.href === 'https://api.resend.com/emails') {
      const body = JSON.parse(options.body);
      if (options.headers['Idempotency-Key'].startsWith('ispae-2027-pass-')) {
        passMail.push([body.to[0], 'data:image/png;base64,' + body.attachments[0].content]);
        return Response.json({ id: 'synthetic_pass' });
      }
      mail.push([body.to[0], options.headers['Idempotency-Key'].startsWith('ispae-receipt/') ? 'receipt' : 'finish', body]);
      return Response.json({ id: 'synthetic_mail' });
    }
    assert.equal(target.origin, 'https://api.razorpay.com');
    if (down) return new Response(null, { status: 503 });
    const [, , resource, id, child] = target.pathname.split('/');
    if (resource === 'payments') return Response.json(payments.get(id));
    if (child) return Response.json({ items: [...payments.values()].filter(payment => payment.order_id === id) });
    return Response.json({ ...JSON.parse(options.body), id: 'order_Person' + ++orders });
  });
  const logged = [];
  context.mock.method(console, 'error', (...words) => { logged.push(words.join(' ')); });

  app = await createServer({ configFile: false, envFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false } });
  const { register } = await app.ssrLoadModule('/server/registerHandler.ts');
  const { handlePayment } = await app.ssrLoadModule('/server/paymentHandler.ts');
  const { database } = await app.ssrLoadModule('/server/payments.ts');
  const { deliverReceipt } = await app.ssrLoadModule('/server/paymentJobs.ts');
  const { backgroundEmails } = await app.ssrLoadModule('/server/email.ts');
  const { confirmPresenter, submitAbstract, abstractByCode } = await app.ssrLoadModule('/server/abstractWorkflow.ts');
  const { default: cron } = await app.ssrLoadModule('/api/cron/emails.ts');
  pool = database();

  let address = 0;
  async function form(body, expected) {
    const res = { setHeader() {}, end(value) { this.data = JSON.parse(value); } };
    await register({ method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '192.0.2.' + ++address }, body }, res);
    assert.equal(res.statusCode, expected, JSON.stringify(res.data));
    await backgroundEmails();
    return res.data;
  }
  async function api(action, fields, headers = {}) {
    const response = await handlePayment(new Request('http://127.0.0.1/api/payments/' + action, {
      method: 'POST', body: JSON.stringify(fields), headers: { 'Content-Type': 'application/json', ...headers },
    }));
    const result = await response.json();
    assert.equal(response.status, 200, action + ' ' + JSON.stringify(result));
    await backgroundEmails();
    return result;
  }
  const fee = { period: 'early', amountPaise: amount };
  const details = email => ({
    action: 'register', requestId: randomUUID(), email, name: 'Synthetic Delegate', contactNo: '1234567890', designation: 'Doctor',
    institution: 'Fixture', stateCity: 'Kochi', dietary: 'Veg', category: 'ISPAE Member', membershipNo: 'SAMPLE', ...fee,
  });
  /** Saves the details and opens checkout, then leaves. */
  async function start(name) {
    const email = name + '@example.org';
    const { registration } = await form(details(email), 201);
    assert.deepEqual([registration.registered, registration.emailing], [false, true]);
    const lookup = { ref: registration.referenceCode, email };
    const { checkout } = await api('create-order', { ...lookup, ...fee });
    return { lookup, email, orderId: checkout.orderId };
  }
  const pay = (person, status = 'captured') => {
    const payment = { id: 'pay_' + person.orderId.slice(6), order_id: person.orderId, amount, currency: 'INR', captured: status === 'captured',
      status, amount_refunded: 0, method: 'upi' };
    payments.set(payment.id, payment);
    return payment;
  };
  const event = (event, payload) => {
    const fields = { event, payload };
    return api('webhook', fields, { 'x-razorpay-event-id': randomUUID(), 'x-razorpay-signature': sign(webhookKey, JSON.stringify(fields)) });
  };
  const captured = payment => event('payment.captured', { payment: { entity: payment } });
  /** Makes everything that waits due, and runs the daily run. */
  async function daily() {
    await db.query("UPDATE ispae_2027.email_outbox SET next_attempt_at=now() WHERE status='queued'");
    await db.query('UPDATE payment_orders SET reconcile_after=now()');
    await cron({ headers: { authorization: 'Bearer ' + cronKey } }, { setHeader() {}, end() {} });
  }
  const mails = email => mail.filter(([to]) => to === email).map(([, kind]) => kind);
  const waiting = async email => (await db.query(`
    SELECT o.status FROM ispae_2027.email_outbox o JOIN registrations r ON r.id=o.registration_id WHERE r.email=$1`, [email])).rows.map(row => row.status);
  const passes = [];
  const code = async ref => (await db.query(
    'SELECT p.code FROM ispae_2027.delegate_passes p JOIN registrations r ON r.id=p.registration_id WHERE r.reference_code=$1', [ref])).rows[0]?.code;
  async function registered(person) {
    const report = (await api('report', {}, { Authorization: 'Bearer ' + reportKey })).rows.filter(row => row.reference === person.lookup.ref);
    assert.ok(report.length, 'The report has this person');
    const { payment } = await api('status', person.lookup);
    const answers = [
      (await form({ action: 'lookup', ...person.lookup }, 200)).registration.registered,
      payment.registered, ...report.map(row => row.registered),
    ];
    assert.equal(new Set(answers).size, 1, 'The screens and the report agree');
    assert.equal(Boolean(payment.pass), payment.registered, 'A pass for everyone who is registered, and for nobody else');
    passes.push([person.lookup.ref, payment.pass?.qr]);
    assert.ok(!JSON.stringify(report).includes(await code(person.lookup.ref) ?? 'none'), 'The report has no pass codes');
    return answers[0];
  }
  /** An accepted abstract, and whether this person may be its presenter. */
  async function presenter(person) {
    const code = randomUUID();
    const { id } = await submitAbstract(pool, code, '', person.email, {
      title: 'T', authors: 'A', institution: 'I', category: 'C', preferredFormat: 'Oral', body: 'B', document: null, format: null });
    const { rows: [{ id: faculty }] } = await db.query(`INSERT INTO ispae_2027.reviewers (origin, email, name, credential_id, public_key)
      VALUES ('https://conference.example.org', $1, 'F', $1, '\\x00') RETURNING id`, [code]);
    await db.query("UPDATE ispae_2027.abstracts SET status='Accepted (oral)', assignee_id=$2 WHERE id=$1", [id, faculty]);
    const confirm = version => confirmPresenter(pool, code, version, person.lookup.ref, person.email).then(() => true, error => {
      assert.match(error.message, /not paid, so the presenter is not registered yet/);
      return false;
    });
    return { confirmed: await confirm(1), confirm, status: async () => (await abstractByCode(pool, code)).presenter_status };
  }

  // Added by the organisers before online payment: registered, unchanged and never emailed, whatever runs.
  for (let n = 1; n <= 15; n++) {
    await db.query(`
      WITH saved AS (INSERT INTO registrations (reference_code,name,email,contact_no,designation,institution,state_city,category,dietary,payment_status,manual_payment_confirmed_at)
        VALUES ($1,'Earlier Delegate',$2,'1','Doctor','Fixture','Kochi','ISPAE Member','Veg','paid',now()) RETURNING id, manual_payment_confirmed_at)
      INSERT INTO ispae_2027.paid_registrations (registration_id, paid_at, source) SELECT id, manual_payment_confirmed_at, 'manual' FROM saved`,
    ['ISPAE27-' + String(n).padStart(24, '0'), `earlier${n}@example.org`]);
  }
  const earlier = async () => (await db.query(`SELECT to_jsonb(r) AS row, to_jsonb(p) AS paid FROM registrations r
    JOIN ispae_2027.paid_registrations p ON p.registration_id=r.id WHERE r.email LIKE 'earlier%' ORDER BY r.id`)).rows;
  const originals = await earlier();
  assert.equal(originals.length, 15);
  // Saved unpaid by the earlier version, which sent its "received" email.
  const old = await start('december');
  await db.query("UPDATE ispae_2027.email_outbox SET status='sent', attempts=1, first_attempt_at=now() - interval '2 days', sent_at=now() - interval '2 days'");

  // Confirmed by the webhook alone, after the browser closed.
  const hooked = await start('hooked');
  assert.deepEqual(await waiting(hooked.email), ['queued']);
  assert.equal(await registered(hooked), false);
  assert.equal(await code(hooked.lookup.ref), undefined);
  await captured(pay(hooked));
  assert.match(await code(hooked.lookup.ref), /^[0-9A-F]{32}$/, 'The webhook alone makes the pass');
  assert.deepEqual(passMail.map(([to]) => to), [hooked.email], 'And emails it at once');
  assert.deepEqual(await waiting(hooked.email), []);
  assert.equal(await registered(hooked), true);
  await deliverReceipt();

  // Found by the daily run alone. Nobody tells this person that they have not paid.
  const found = await start('found');
  pay(found);
  await daily();
  assert.ok(await code(found.lookup.ref), 'The daily run alone makes the pass');
  assert.equal(await registered(found), true);
  assert.deepEqual(mails(found.email), ['receipt']);
  assert.deepEqual(await waiting(found.email), []);
  await daily();
  assert.deepEqual([mails(hooked.email), mails(found.email)], [['receipt'], ['receipt']]);
  const receipt = mail.find(([to]) => to === found.email)[2];
  assert.match(receipt.subject, /^You are registered/);

  // Checkout closed without paying.
  const left = await start('left');
  assert.equal(await registered(left), false);
  assert.equal((await presenter(left)).confirmed, false);
  await cron({ headers: { authorization: 'Bearer ' + cronKey } }, { setHeader() {}, end() {} });
  assert.deepEqual(mails(left.email), [], 'Not before 30 minutes are over');
  // While Razorpay cannot be asked, or the bank still holds the money, nobody is told that they have not paid.
  down = true;
  await daily();
  down = false;
  assert.deepEqual([mails(left.email), await waiting(left.email)], [[], ['queued']]);
  payments.set('pay_Held', { ...pay(left, 'authorized'), id: 'pay_Held' });
  payments.delete('pay_' + left.orderId.slice(6));
  await daily();
  assert.deepEqual([mails(left.email), await waiting(left.email)], [[], ['queued']]);
  payments.set('pay_Held', { ...payments.get('pay_Held'), status: 'failed' });
  await daily();
  await daily();
  const again = await form(details(left.email), 409);
  assert.match(again.error, /it is not paid, so you are not registered yet/);
  for (const saved of [left.lookup.ref, 'Synthetic Delegate', 'ISPAE Member']) assert.ok(!JSON.stringify(again).includes(saved));
  await daily();
  assert.deepEqual(mails(left.email), ['finish']);
  assert.ok(mail.find(([to]) => to === left.email)[2].text.includes(left.lookup.ref));

  // The same email tries again at once: the email goes now, and only once.
  const eager = await start('eager');
  await form(details(eager.email), 409);
  assert.deepEqual(mails(eager.email), ['finish']);
  await daily();
  await form(details(eager.email), 409);
  assert.deepEqual(mails(eager.email), ['finish']);

  // They come back with the same reference and pay, also while the email table cannot be used.
  await db.query('ALTER TABLE ispae_2027.email_outbox RENAME TO away');
  const { checkout } = await api('create-order', { ...left.lookup, ...fee });
  assert.equal(checkout.orderId, left.orderId);
  const paid = pay(left);
  await captured(paid);
  await db.query('ALTER TABLE ispae_2027.away RENAME TO email_outbox');
  assert.equal(await registered(left), true);
  const speaker = await presenter(left);
  assert.equal(speaker.confirmed, true);
  assert.equal(await speaker.status(), 'Paid');
  await daily();
  assert.deepEqual(mails(left.email), ['finish', 'receipt']);

  // Paid back in full: not registered, and no longer a presenter.
  payments.set(paid.id, { ...paid, status: 'refunded', amount_refunded: amount });
  await event('refund.processed', { refund: { entity: { id: 'rfnd_Left', payment_id: paid.id, currency: 'INR', status: 'processed', amount } } });
  assert.equal(await registered(left), false);
  assert.equal(await speaker.status(), 'Not registered');
  assert.equal(await speaker.confirm(2), false);
  await daily();
  assert.deepEqual(mails(left.email), ['finish', 'receipt']);

  // Nobody is told to pay who has paid, was paid back, or would find no Pay button. The webhooks are all missed here.
  await db.query('DELETE FROM ispae_2027.form_use');
  const missed = await start('missed');
  pay(missed);
  await form(details(missed.email), 409);
  assert.equal(await registered(missed), true);
  assert.deepEqual([mails(missed.email), await waiting(missed.email)], [['receipt'], []], 'The receipt goes at once');

  // Partly paid back before the receipt went out: still registered, and told so.
  const partly = await start('partly');
  pay(partly).amount_refunded = 1000;
  await form(details(partly.email), 409);
  assert.deepEqual([mails(partly.email), await registered(partly)], [['receipt'], true]);

  const returned = await start('returned');
  const sentBack = pay(returned);
  payments.set(sentBack.id, { ...sentBack, status: 'refunded', amount_refunded: amount });
  await form(details(returned.email), 409);
  assert.deepEqual([mails(returned.email), await waiting(returned.email), await registered(returned)], [[], [], false]);

  const older = await start('older');
  await db.query("UPDATE payment_orders SET tariff_period='earlier' WHERE razorpay_order_id=$1", [older.orderId]);
  const unpriced = await start('unpriced');
  await db.query("UPDATE payment_orders SET status='closed' WHERE razorpay_order_id=$1", [unpriced.orderId]);
  await db.query("UPDATE registrations SET category='International Delegates' WHERE email=$1", [unpriced.email]);
  for (const person of [older, unpriced]) assert.match((await form(details(person.email), 409)).error, /cannot be paid online right now\. Please call/);
  await daily();
  for (const person of [older, unpriced]) assert.deepEqual([mails(person.email), await waiting(person.email)], [[], []]);

  // While payments are paused the email waits. One payment that the bank still holds stops nobody else's email.
  const held = await start('held');
  pay(held, 'authorized');
  const free = await start('free');
  process.env.PAYMENT_ORDERS_PAUSED = 'true';
  await daily();
  delete process.env.PAYMENT_ORDERS_PAUSED;
  assert.deepEqual([mails(free.email), await waiting(free.email)], [[], ['queued']]);
  await daily();
  assert.deepEqual([mails(held.email), await waiting(held.email), mails(free.email)], [[], ['queued'], ['finish']]);

  // Paid the organisers by hand, then paid online as well by mistake, and got that second payment back.
  const twice = await start('twice');
  await db.query("UPDATE registrations SET payment_status='paid', manual_payment_confirmed_at='2027-01-01T00:00:00Z' WHERE email=$1", [twice.email]);
  const talk = await presenter(twice);
  const second = pay(twice);
  await captured(second);
  assert.deepEqual([await registered(twice), await talk.status()], [true, 'Paid']);
  payments.set(second.id, { ...second, status: 'refunded', amount_refunded: amount });
  await event('refund.processed', { refund: { entity: { id: 'rfnd_Twice', payment_id: second.id, currency: 'INR', status: 'processed', amount } } });
  for (let run = 0; run < 2; run++) {
    const { payment } = await api('status', twice.lookup);
    assert.deepEqual([payment.status, payment.registered, payment.receipt.refundedMinor], ['manually_paid', true, amount]);
    assert.deepEqual([await registered(twice), await talk.status()], [true, 'Paid']);
    await daily(); // Razorpay is asked about the order again. Nothing changes.
  }
  assert.equal((await db.query('SELECT 1 FROM payment_access_sync q JOIN registrations r ON r.id=q.registration_id WHERE r.email=$1', [twice.email])).rowCount, 0);
  // Once the organisers give their own payment back too, they say so, and that stays.
  await db.query("UPDATE registrations SET payment_status='refunded' WHERE email=$1", [twice.email]);
  await daily();
  assert.deepEqual([await registered(twice), await talk.status()], [false, 'Not registered']);

  // The other way round: the organisers give theirs back first, while the payment online is still held.
  const both = await start('both');
  await db.query("UPDATE registrations SET payment_status='paid', manual_payment_confirmed_at='2027-01-01T00:00:00Z' WHERE email=$1", [both.email]);
  const place = await presenter(both);
  const kept = pay(both);
  await captured(kept);
  await db.query("UPDATE registrations SET payment_status='refunded' WHERE email=$1", [both.email]);
  await daily();
  assert.equal(await registered(both), true, 'The payment online still counts');
  payments.set(kept.id, { ...kept, status: 'refunded', amount_refunded: amount });
  await daily();
  assert.deepEqual([await registered(both), await place.status()], [false, 'Not registered'], 'Everything was paid back');

  // Saved on 31 March, due on 1 April, when no fee is set: nobody is told to pay.
  const late = await start('late');
  context.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-04-01T09:00:00+05:30') });
  await daily();
  context.mock.timers.reset();
  assert.deepEqual([mails(late.email), await waiting(late.email)], [[], []]);

  assert.deepEqual(mails(old.email), []);
  await form(details(old.email), 409);
  assert.deepEqual([mails(old.email), await waiting(old.email), await registered(old)], [[], ['sent'], false]);
  for (const { row } of originals) {
    assert.equal(await registered({ lookup: { ref: row.reference_code, email: row.email } }), true);
    assert.deepEqual(mails(row.email), []);
  }
  assert.match((await form(details('earlier1@example.org'), 409)).error, /already registered/);
  assert.deepEqual(await earlier(), originals);
  // Everyone saw the same QR each time, and no two people the same one.
  const seen = new Map();
  for (const [ref, qr] of passes) if (qr) seen.set(ref, (seen.get(ref) ?? new Set()).add(qr));
  assert.ok(seen.size > 15 && [...seen.values()].every(pictures => pictures.size === 1));
  assert.equal(new Set([...seen.values()].map(([qr]) => qr)).size, seen.size);
  // One pass email for everyone who paid online, with the QR of the website. None for the unpaid, those paid back before it
  // went out, or those the organisers added: "both" counts only since they gave their own payment back.
  assert.deepEqual(passMail.map(([to]) => to).sort(), [hooked, found, missed, partly, left, both].map(person => person.email).sort());
  for (const [to, qr] of passMail) assert.ok([...seen].some(([ref, pictures]) => pictures.has(qr) && [hooked, found, missed, partly, left, both].some(person => person.email === to && person.lookup.ref === ref)));
  assert.ok(!/@|ISPAE27-|Synthetic|Earlier|[0-9A-F]{32}/.test(logged.join('\n')), 'Nothing personal in the logs');
});
