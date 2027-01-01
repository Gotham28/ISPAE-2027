// Run with ISPAE_TEST_DATABASE_URL pointing to a local PostgreSQL database.
// A new, discarded schema isolates these HTTP tests from existing tables.
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { test } from 'node:test';
import { Client } from 'pg';
import { createServer } from 'vite';
import { requireIspaePaymentTestDatabase } from './paymentTestDatabase.mjs';

const keySecret = randomUUID();
const webhookSecret = randomUUID();
const sign = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');

const testDatabaseUrl = requireIspaePaymentTestDatabase();
// Everything the payment report may answer (AGENTS.md section 5.6). A name or an email here is a leak.
const reportKeys = ['attempt', 'captured', 'capturedAt', 'category', 'currency', 'errorCode', 'extraCapture', 'method', 'orderAmount',
  'orderId', 'paymentId', 'receiptStatus', 'reference', 'refundState', 'refunded', 'registered', 'registeredAt', 'status'];

test('delegate checkout, recovery, signed events and receipts', async context => {
  context.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-19T12:00:00Z') });
  const url = new URL(testDatabaseUrl.href);
  const databaseName = 'ispae_payments_test_' + randomUUID().replaceAll('-', '');
  const admin = new Client({ connectionString: url.href });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${databaseName}`);
  await admin.end();
  url.pathname = '/' + databaseName;
  const db = new Client({ connectionString: url.href });
  await db.connect();
  context.after(async () => {
    await db.end();
    const cleanup = new Client({ connectionString: testDatabaseUrl.href });
    await cleanup.connect();
    await cleanup.query(`DROP DATABASE ${databaseName} WITH (FORCE)`);
    await cleanup.end();
  });
  for (const file of ['db/schema.sql', 'db/payments.sql', 'database/emails.sql', 'database/passes.sql']) {
    const sql = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    await db.query(sql);
  }
  const adminKey = randomUUID();
  Object.assign(process.env, {
    PAYMENT_TEST_PREVIEW: 'true', ISPAE_ORIGIN: 'http://localhost:4187',
    PAYMENT_ADMIN_TOKEN: adminKey,
    DATABASE_URL: url.href, PAYMENT_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_fixture',
    RAZORPAY_KEY_SECRET: keySecret, RAZORPAY_WEBHOOK_SECRET: webhookSecret,
  });

  const attempts = new Map();
  let orderCount = 0;
  const mail = [];
  let origin;
  const originalFetch = globalThis.fetch;
  context.mock.method(globalThis, 'fetch', async (input, options) => {
    const target = new URL(input, origin);
    if (target.hostname === '127.0.0.1') return originalFetch(target, options);
    if (target.href === 'https://api.resend.com/emails') {
      mail.push({ key: options.headers['Idempotency-Key'], body: JSON.parse(options.body) });
      if (mail.length === 1) return new Response(null, { status: 503 });
      return Response.json({ id: 'mock_mail' });
    }
    assert.equal(target.origin, 'https://api.razorpay.com');
    if (target.pathname === '/v1/orders') {
      const request = JSON.parse(options.body);
      assert.equal(request.amount, 950000);
      assert.equal(request.currency, 'INR');
      orderCount++;
      return Response.json({ ...request, id: 'order_' + orderCount });
    }
    const payments = [...attempts.values()];
    if (target.pathname.endsWith('/payments')) {
      const order = target.pathname.split('/')[3];
      return Response.json({ items: payments.filter(p => p.order_id === order) });
    }
    const payment = attempts.get(target.pathname.split('/').pop());
    return payment ? Response.json(payment) : new Response(null, { status: 404 });
  });
  const app = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
  });
  await app.listen();
  context.after(() => app.close());
  origin = 'http://127.0.0.1:' + app.httpServer.address().port;
  async function post(path, data, expected = 200, headers = {}) {
    const res = await fetch(origin + '/api/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    assert.equal(res.status, expected, path + ' ' + JSON.stringify(result));
    return result;
  }

  const delegate = {
    action: 'register', requestId: randomUUID(), name: 'Sample Delegate', email: 'sample@example.org',
    contactNo: '1234567890', designation: 'Doctor', institution: 'Test', stateCity: 'Kochi',
    category: 'ISPAE Member', isMember: true, membershipNo: 'EXAMPLE', dietary: 'Veg',
  };
  const quote = await post('payments/quote', { category: delegate.category, amountPaise: 1 });
  assert.equal(quote.amountPaise, 950000);
  const { checkPayments } = await app.ssrLoadModule('/server/paymentCheck.ts');
  const { registrationQuote } = await app.ssrLoadModule('/server/registrationQuote.ts');
  const { publicOrigin, checkoutEnabled } = await app.ssrLoadModule('/server/razorpay.ts');
  assert.equal(await checkPayments(false, false), true);
  assert.equal(registrationQuote('ISPAE Member', new Date('2027-03-31T18:29:59Z')).amountPaise, 950000);
  assert.equal(registrationQuote('ISPAE Member', new Date('2027-03-31T18:30:00Z')).reason, 'fee_pending');
  assert.equal(registrationQuote('International Delegates').reason, 'currency_pending');
  assert.equal(registrationQuote('Allied HCPs').reason, 'unknown_category');
  assert.equal(registrationQuote('Pediatricians and Physicians (1-day)').amountPaise, 300000);
  assert.equal(registrationQuote('Accompanying Person').amountPaise, 750000);
  assert.equal(registrationQuote('Non ISPAE Member').amountPaise, 1050000);
  assert.equal(registrationQuote('Trainees / PGs').amountPaise, 750000);
  await post('register', { ...delegate, membershipNo: '' }, 400);
  // The register request carries the fee that the delegate reviewed. Without it, or with an old one, nothing is saved.
  const reviewed = { period: quote.period, amountPaise: quote.amountPaise };
  for (const fee of [{}, { period: quote.period }, { ...reviewed, amountPaise: 900000 }, { ...reviewed, amountPaise: '950000' }, { ...reviewed, period: 'regular' }]) {
    const refused = await post('register', { ...delegate, ...fee }, 409);
    assert.equal(refused.reviewFee, true);
    assert.match(refused.error, /review the fee again/);
    assert.match(refused.error, /refresh this page/, 'A page from before this rule never sends the fee');
  }
  // A category that cannot be paid online is refused by the server itself, with the contact, whatever fee is sent.
  const { categories } = await app.ssrLoadModule('/src/config/registration.ts');
  async function refusedUnsaved(category, reason) {
    for (const fee of [{}, reviewed]) {
      const refused = await post('register', { ...delegate, ...fee, category, isMember: false, email: 'unpriced@example.org', accompanying: 'Sample',
        certificate: Buffer.from('%PDF-1.7 sample').toString('base64') }, 409);
      assert.match(refused.error, reason);
      assert.match(refused.error, /Nothing was saved\. Please contact \+91/);
      assert.equal(refused.reviewFee, undefined);
    }
    assert.equal((await db.query('SELECT 1 FROM registrations')).rowCount, 0);
    assert.equal((await db.query('SELECT 1 FROM ispae_2027.email_outbox')).rowCount, 0);
  }
  await refusedUnsaved('International Delegates', /US dollars is not open yet/);
  const before = Date.now();
  context.mock.timers.setTime(Date.parse('2027-04-01T00:00:00+05:30'));
  for (const category of categories) await refusedUnsaved(category, /fee for this category has not been announced/);
  context.mock.timers.setTime(before);
  // A guest says whom they come with instead of a designation and an institution.
  const guest = { ...delegate, email: 'guest@example.org', category: 'Accompanying Person', designation: '', institution: '', period: quote.period, amountPaise: 750000 };
  await post('register', guest, 400);
  await post('register', { ...guest, accompanying: 'Sample Delegate' }, 201);
  assert.deepEqual((await db.query("SELECT designation, institution FROM registrations WHERE email='guest@example.org'")).rows,
    [{ designation: 'Accompanying person', institution: 'With Sample Delegate' }]);
  // A trainee's certificate is saved with the registration. Only the organiser key opens it.
  const trainee = { ...delegate, email: 'trainee@example.org', category: 'Trainees / PGs', period: quote.period, amountPaise: 750000 };
  await post('register', trainee, 400);
  await post('register', { ...trainee, certificate: Buffer.from('GIF89a').toString('base64') }, 400);
  const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(2 * 1024 * 1024 - 9, 1)]);
  const { registration: { referenceCode: ref } } = await post('register', { ...trainee, certificate: pdf.toString('base64') }, 201);
  await post('payments/certificate', { ref }, 401);
  const file = await fetch(origin + '/api/payments/certificate', {
    method: 'POST', headers: { Authorization: 'Bearer ' + adminKey }, body: JSON.stringify({ ref }),
  });
  assert.equal(file.headers.get('content-type'), 'application/pdf');
  assert.ok(pdf.equals(Buffer.from(await file.arrayBuffer())));
  // Without the table nothing of the registration stays.
  await db.query('ALTER TABLE registration_certificates RENAME TO held_certificates');
  await post('register', { ...trainee, email: 'later@example.org', certificate: pdf.toString('base64') }, 503);
  assert.equal((await db.query("SELECT 1 FROM registrations WHERE email='later@example.org'")).rowCount, 0);
  await db.query('ALTER TABLE held_certificates RENAME TO registration_certificates');
  await db.query('DELETE FROM registrations');
  assert.equal((await db.query('SELECT 1 FROM registration_certificates')).rowCount, 0);
  Object.assign(delegate, reviewed);
  const [one,two] = await Promise.all([post('register', delegate, 201), post('register', delegate, 201)]);
  const credentials = { ref: one.registration.referenceCode, email: delegate.email };
  assert.equal(credentials.ref, two.registration.referenceCode);
  const conflict = await post('register', { ...delegate, requestId: randomUUID() }, 409);
  assert.match(conflict.error, /started with this email but it is not paid, so you are not registered yet/);
  for (const saved of [credentials.ref, delegate.name, delegate.category]) assert.ok(!JSON.stringify(conflict).includes(saved));
  await post('register', { action: 'lookup', ...credentials, email: 'wrong@example.org' }, 404);
  assert.equal((await post('register', { action: 'lookup', ...credentials })).registration.registered, false);
  assert.equal((await post('payments/status', credentials)).payment.registered, false);
  const fields = { ...credentials, period: quote.period, amountPaise: quote.amountPaise };

  // The same state decides for the settings answer and for a new registration, on this local site too.
  const { EVENT_GATES } = await app.ssrLoadModule('/src/config/event.ts');
  EVENT_GATES.registrationOpen = true;
  // The site's own routes hold a separate copy of the switches, so these requests go to a second server.
  const { handleRegistrationRequest } = await app.ssrLoadModule('/server/registerHandler.ts');
  const copy = createHttpServer((req, res) => handleRegistrationRequest(req, res, () => res.end()));
  await new Promise(done => copy.listen(0, '127.0.0.1', done));
  const site = origin;
  origin = 'http://127.0.0.1:' + copy.address().port;
  const stranger = { ...delegate, requestId: randomUUID() };
  for (const [state, setting] of [
    ['unavailable', { PAYMENT_MODE: 'sandbox' }], ['unavailable', { PAYMENT_ORDERS_PAUSED: 'true' }],
    ['unavailable', { RAZORPAY_KEY_SECRET: '' }], ['disabled', { PAYMENT_MODE: '' }], ['enabled', {}],
  ]) {
    const before = Object.fromEntries(Object.keys(setting).map(name => [name, process.env[name]]));
    Object.assign(process.env, setting);
    const person = { ...stranger, email: randomUUID() + '@example.org' };
    assert.equal((await post('payments/config', {})).state, state);
    const { payments, error } = await post('register', person, state === 'unavailable' ? 503 : 201);
    assert.equal(payments, state === 'unavailable' ? undefined : state === 'enabled');
    if (error) assert.match(error, /temporarily unavailable/);
    const saved = await db.query('SELECT payment_status FROM registrations WHERE email=$1', [person.email]);
    assert.deepEqual(saved.rows.map(row => row.payment_status), { unavailable: [], disabled: ['unverified'], enabled: ['pending'] }[state]);
    // Finding an earlier registration never depends on payments.
    assert.equal((await post('register', { action: 'lookup', ...credentials })).registration.referenceCode, credentials.ref);
    await db.query('DELETE FROM registrations WHERE email=$1', [person.email]);
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
  EVENT_GATES.registrationOpen = false;
  origin = site;
  await new Promise(done => copy.close(done));
  await post('payments/create-order', { ...fields, amountPaise: 1 }, 409);
  const orders = await Promise.all([post('payments/create-order', fields), post('payments/create-order', fields)]);
  assert.equal(orderCount, 1);
  assert.equal(orders[0].checkout.orderId, orders[1].checkout.orderId);

  const payment = {
    id: 'pay_test', order_id: 'order_1', amount: 950000, currency: 'INR', amount_refunded: 0,
    captured: false, status: 'authorized', method: 'upi',
  };
  const verify = {
    ...credentials, razorpay_order_id: payment.order_id, razorpay_payment_id: payment.id,
    razorpay_signature: sign(keySecret, payment.order_id + '|' + payment.id),
  };
  await post('payments/verify', { ...verify, razorpay_signature: '0'.repeat(64) }, 401);
  attempts.set(payment.id, { ...payment, amount: 1 });
  await post('payments/verify', verify, 409);
  attempts.set(payment.id, { ...payment, order_id: 'order_other' });
  await post('payments/verify', verify, 409);
  attempts.set(payment.id, payment);
  assert.equal((await post('payments/verify', verify)).payment.status, 'pending');
  assert.equal((await post('payments/create-order', fields)).checkout, undefined);

  async function event(id, name, entity, refund, expected = 200) {
    const data = { event: name, payload: { payment: { entity }, refund: { entity: refund } } };
    return post('payments/webhook', data, expected, {
      'x-razorpay-event-id': id,
      'x-razorpay-signature': sign(expected === 401 ? keySecret : webhookSecret, JSON.stringify(data)),
    });
  }
  const captured = { ...payment, captured: true, status: 'captured' };
  await event('evt_bad', 'payment.captured', captured, undefined, 401);
  await event('evt_conflict', 'payment.captured', payment, undefined, 409);
  await event('evt_one', 'payment.captured', { ...captured, currency: 'USD' }, undefined, 409);
  assert.equal((await db.query('SELECT * FROM payment_webhook_events')).rowCount, 0);
  attempts.set(payment.id, captured);
  await Promise.all([
    event('evt_one', 'payment.captured', captured),
    event('evt_one', 'payment.captured', captured),
    post('payments/verify', verify),
  ]);
  await event('evt_old', 'payment.authorized', payment);
  assert.equal((await db.query('SELECT * FROM payment_webhook_events')).rowCount, 2);
  await event('evt_order', 'order.paid', captured);
  const paid = (await post('payments/status', credentials)).payment;
  assert.equal(paid.status, 'paid');
  assert.equal(paid.registered, true);
  assert.equal(paid.pass, undefined, 'No pass in test mode');
  assert.match((await post('register', { ...delegate, requestId: randomUUID() }, 409)).error, /already registered/);
  assert.equal(paid.receipt.amountMinor, 950000);
  assert.equal((await post('payments/create-order', fields)).checkout, undefined);

  const refund = { id: 'rfnd_A', payment_id: payment.id, status: 'processed', amount: 10000 };
  await event('evt_wrong_currency', 'refund.processed', captured, { ...refund, currency: 'USD' }, 409);
  await event('evt_pending', 'refund.created', undefined, { ...refund, status: 'pending' });
  assert.equal((await post('payments/status', credentials)).payment.status, 'paid');
  await event('evt_refund', 'refund.processed', captured, refund);
  await event('evt_late_pending', 'refund.created', undefined, { ...refund, status: 'pending' });
  await event('evt_excess', 'refund.processed', captured, { ...refund, id: 'rfnd_excess', amount: 950000 }, 409);
  const partial = (await post('payments/status', credentials)).payment;
  assert.equal(partial.status, 'partially_refunded');
  assert.equal(partial.registered, true);
  assert.equal(partial.receipt.refundedMinor, 10000);
  attempts.set(payment.id, { ...captured, status: 'refunded', amount_refunded: 950000 });
  await event('evt_final', 'refund.processed', captured, { ...refund, id: 'rfnd_B', amount: 940000 });
  await event('evt_late', 'payment.captured', captured);
  assert.equal((await post('payments/status', credentials)).payment.status, 'refunded');
  assert.equal((await post('payments/status', credentials)).payment.registered, false);
  assert.match((await post('register', { ...delegate, requestId: randomUUID() }, 409)).error, /used before/);
  assert.equal((await post('payments/status', credentials)).payment.receipt.refundedMinor, 950000);

  const other = { ...delegate, email: 'other@example.org', requestId: randomUUID() };
  const second = (await post('register', other, 201)).registration;
  const retry = { ...fields, ref: second.referenceCode, email: second.email };
  const order = (await post('payments/create-order', retry)).checkout;
  attempts.set('pay_fail', { ...payment, id: 'pay_fail', status: 'failed', order_id: order.orderId });
  assert.equal((await post('payments/create-order', retry)).checkout.orderId, order.orderId);
  attempts.set('pay_retry', { ...captured, id: 'pay_retry', order_id: order.orderId });
  assert.equal((await post('payments/status', retry)).payment.status, 'paid');
  assert.equal(orderCount, 2);
  await post('payments/report', {}, 401);
  await post('payments/report', {}, 401, { Authorization: 'Bearer ' + randomUUID() });
  const report = await post('payments/report', {}, 200, { Authorization: 'Bearer ' + adminKey });
  assert.equal(report.rows.length, 3);
  assert.equal(report.rows.reduce((sum, row) => sum + row.refunded, 0), 950000);
  assert.equal(report.rows.reduce((sum, row) => sum + row.captured, 0), 1900000);
  assert.equal(new Set(report.rows.map(row => row.reference)).size, 2);
  assert.deepEqual(Object.keys(report).sort(), ['emailEnabled', 'mode', 'rows']);
  for (const row of report.rows) assert.deepEqual(Object.keys(row).sort(), reportKeys);
  for (const personal of [delegate.name, delegate.email, other.email, delegate.contactNo, delegate.institution, delegate.membershipNo]) {
    assert.ok(!JSON.stringify(report).includes(personal), 'The report must not name a person');
  }

  const { pay } = await app.ssrLoadModule('/src/paymentClient.ts');
  const { reconcileOpenOrders, deliverReceipt } = await app.ssrLoadModule('/server/paymentJobs.ts');
  const browser = await post('register', { ...delegate, email: 'browser@example.org', requestId: randomUUID() }, 201);
  const account = { email: browser.registration.email, ref: browser.registration.referenceCode };
  let cancel = true;
  globalThis.window = {
    Razorpay: class {
      constructor(options) { this.options = options; }
      open() {
        const opts = this.options;
        assert.equal(opts.amount, 950000);
        assert.equal(opts.prefill.email, account.email);
        if (cancel) return opts.modal.ondismiss();
        attempts.set('pay_browser', { ...captured, order_id: opts.order_id, id: 'pay_browser' });
        opts.handler({
          razorpay_order_id: opts.order_id, razorpay_payment_id: 'pay_browser',
          razorpay_signature: sign(keySecret, opts.order_id + '|pay_browser'),
        });
      }
    },
  };
  context.after(() => { delete globalThis.window; });
  const closed = await pay(browser.registration, quote);
  assert.deepEqual([closed.status, closed.registered], ['pending', false]);
  cancel = false;
  assert.equal((await pay(browser.registration, quote)).receipt.id, 'pay_browser');

  const delayed = (await post('register', { ...delegate, email: 'delayed@example.org' }, 201)).registration;
  const pending = { ...fields, email: delayed.email, ref: delayed.referenceCode };
  const delayedOrder = (await post('payments/create-order', pending)).checkout;
  attempts.set('pay_later', { ...captured, order_id: delayedOrder.orderId, id: 'pay_later' });
  await reconcileOpenOrders();
  assert.equal((await db.query('SELECT payment_status FROM registrations WHERE email=$1', [delayed.email])).rows[0].payment_status, 'paid');
  assert.equal(await deliverReceipt(), false);
  assert.equal(mail.length, 0);
  // Isolate the opt-in email path with a synthetic live row. Every non-local fetch is mocked.
  await db.query("UPDATE payment_orders SET mode='live' WHERE razorpay_order_id=$1", [delayedOrder.orderId]);
  Object.assign(process.env, {
    PAYMENT_MODE: 'live', PAYMENT_TEST_PREVIEW: 'false', PAYMENT_EMAILS_ENABLED: 'true',
    PAYMENT_RECEIPTS_FROM: 'demo@example.org', RESEND_API_KEY: 'fixture', ISPAE_ORIGIN: 'https://localhost',
  });
  assert.equal(publicOrigin(), false);
  assert.equal(checkoutEnabled(), false);
  process.env.ISPAE_ORIGIN = 'https://conference.example.org';
  assert.equal(publicOrigin(), true);
  process.env.RAZORPAY_KEY_ID = 'rzp_live_fixture';
  assert.equal(checkoutEnabled(), true);
  assert.equal(await checkPayments(true, false), false, 'Mixed mode database must fail preflight');
  const liveReceiptStatus = async () => (await post('payments/report', {}, 200, {
    Authorization: 'Bearer ' + adminKey,
  })).rows.find(row => row.paymentId === 'pay_later').receiptStatus;
  assert.equal(await liveReceiptStatus(), 'queued');
  assert.equal(await deliverReceipt(), true);
  assert.equal(await liveReceiptStatus(), 'retry pending');
  assert.equal(await deliverReceipt(), false);
  await db.query("UPDATE payment_transactions SET receipt_retry_at=now() WHERE razorpay_payment_id='pay_later'");
  assert.equal((await Promise.all([deliverReceipt(), deliverReceipt()])).filter(Boolean).length, 1);
  assert.equal(await liveReceiptStatus(), 'accepted');
  assert.equal(await deliverReceipt(), false);
  assert.equal(mail.length, 2);
  assert.deepEqual(mail[0], mail[1]);
  assert.equal(mail[0].key, 'ispae-receipt/pay_later');
  assert.deepEqual(mail[0].body.to, [delayed.email]);
  assert.ok(mail[0].body.text.includes(delayed.referenceCode));
  assert.match(mail[0].body.subject, /^You are registered for ISPAE 2027/);
  assert.ok(mail[0].body.text.includes('You are registered for the 10th ISPAE Biennial Meeting 2027.'));
  assert.ok(mail[0].body.text.includes('INR 9500.00'));
  for (const fact of ['INR 9500.00', delayed.referenceCode, 'pay_later', 'https://conference.example.org/register#registration-form']) assert.ok(mail[0].body.html.includes(fact), fact);
  assert.ok(mail[0].body.text.includes('https://conference.example.org/register#registration-form'));
});
