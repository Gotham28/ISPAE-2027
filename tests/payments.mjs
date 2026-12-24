// Run with ISPAE_TEST_DATABASE_URL pointing to a local PostgreSQL database.
// A new, discarded schema isolates these HTTP tests from existing tables.
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Client } from 'pg';
import { createServer } from 'vite';
import { requireIspaePaymentTestDatabase } from './paymentTestDatabase.mjs';

const keySecret = randomUUID();
const webhookSecret = randomUUID();
const sign = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');

const testDatabaseUrl = requireIspaePaymentTestDatabase();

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
  for (const file of ['db/schema.sql', 'db/payments.sql', 'database/emails.sql']) {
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
  assert.equal(registrationQuote('ISPAE Member', new Date('2027-03-31T18:30:00Z')).reason, 'tax_policy_pending');
  assert.equal(registrationQuote('ISPAE Member', new Date('2027-09-30T18:30:00Z')).reason, 'registration_closed');
  assert.equal(registrationQuote('International Delegates').reason, 'currency_pending');
  assert.equal(registrationQuote('Allied HCPs').reason, 'fee_pending');
  assert.equal(registrationQuote('Pediatricians and Physicians (1-day)').reason, 'tax_policy_pending');
  assert.equal(registrationQuote('Non ISPAE Member').amountPaise, 1050000);
  assert.equal(registrationQuote('Trainees / PGs').amountPaise, 750000);
  await post('register', { ...delegate, membershipNo: '' }, 400);
  const [one,two] = await Promise.all([post('register', delegate, 201), post('register', delegate, 201)]);
  const credentials = { ref: one.registration.referenceCode, email: delegate.email };
  assert.equal(credentials.ref, two.registration.referenceCode);
  const conflict = await post('register', { ...delegate, requestId: randomUUID() }, 409);
  assert.ok(!JSON.stringify(conflict).includes(credentials.ref));
  await post('register', { action: 'lookup', ...credentials, email: 'wrong@example.org' }, 404);
  await post('register', { action: 'lookup', ...credentials });
  const fields = { ...credentials, period: quote.period, amountPaise: quote.amountPaise };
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
  assert.equal(partial.receipt.refundedMinor, 10000);
  attempts.set(payment.id, { ...captured, status: 'refunded', amount_refunded: 950000 });
  await event('evt_final', 'refund.processed', captured, { ...refund, id: 'rfnd_B', amount: 940000 });
  await event('evt_late', 'payment.captured', captured);
  assert.equal((await post('payments/status', credentials)).payment.status, 'refunded');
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
  const report = await post('payments/report', {}, 200, { Authorization: 'Bearer ' + adminKey });
  assert.equal(report.rows.length, 3);
  assert.equal(report.rows.reduce((sum, row) => sum + row.refunded, 0), 950000);
  assert.equal(report.rows.reduce((sum, row) => sum + row.captured, 0), 1900000);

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
  assert.equal((await pay(browser.registration, quote)).status, 'pending');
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
  assert.ok(mail[0].body.text.includes('INR 9500.00'));
  assert.ok(mail[0].body.text.includes('https://conference.example.org/register#registration-form'));
});
