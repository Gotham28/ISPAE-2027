// Exercise the built Node entry point using a temporary, local Postgres schema.
// Use only synthetic payment events. Never load the project's .env in the child.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { Client } from 'pg';
import { requireIspaePaymentTestDatabase } from './paymentTestDatabase.mjs';

const testDatabaseUrl = requireIspaePaymentTestDatabase();

test('hosted configuration and recovery from a signed webhook alone', async () => {
  const url = new URL(testDatabaseUrl.href);
  const databaseName = 'ispae_payment_hosted_' + randomUUID().replaceAll('-', '');
  const admin = new Client({ connectionString: url.href });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${databaseName}`);
  await admin.end();
  url.pathname = '/' + databaseName;
  const db = new Client({ connectionString: url.href });
  await db.connect();
  let server;
  try {
    for (const file of ['db/schema.sql', 'db/payments.sql', 'db/payments.sql', 'database/emails.sql', 'database/passes.sql']) {
      const sql = await readFile(new URL('../' + file, import.meta.url), 'utf8');
      await db.query(sql);
    }
    const env = {
      PORT: '0', HOST: '127.0.0.1', ISPAE_ORIGIN: 'https://conference.example.org',
      DATABASE_URL: url.href, PAYMENT_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_mock',
      RAZORPAY_KEY_SECRET: randomUUID(), RAZORPAY_WEBHOOK_SECRET: randomUUID(),
      PAYMENT_ADMIN_TOKEN: randomUUID(), PAYMENT_EMAILS_ENABLED: 'false',
    };
    const entry = 'dist-server/index.js';
    const check = (overrides = {}, args = ['--check-payments', '--hosted']) =>
      spawnSync(process.execPath, [entry, ...args], {
        env: { ...env, ...overrides }, encoding: 'utf8', timeout: 12000,
      });
    const result = check();
    assert.equal(result.status, 0, 'Build the server before running the hosted tests');
    assert.match(result.stdout, /Registration and payment tables accessible/);
    for (const name of ['RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET', 'PAYMENT_ADMIN_TOKEN', 'DATABASE_URL']) {
      assert.ok(!result.stdout.includes(env[name]));
    }
    assert.equal(check({ ISPAE_ORIGIN: 'http://localhost:4187' }).status, 1);
    assert.equal(check({ RAZORPAY_WEBHOOK_SECRET: env.RAZORPAY_KEY_SECRET }).status, 1);
    assert.equal(check({ PAYMENT_MODE: 'live' }).status, 1);

    server = spawn(process.execPath, [entry], { env: { ...env, PAYMENT_TEST_PREVIEW: 'true', ISPAE_ORIGIN: 'http://127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    const [message] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(12000) });
    const port = Number(String(message).match(/port (\d+)/)[1]);
    const request = (path, options = {}) => fetch('http://127.0.0.1:' + port + path, {
      ...options, signal: AbortSignal.timeout(6000),
    });
    async function post(path, data, headers = {}, status = 200) {
      const res = await request('/api/' + path, {
        method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json', ...headers },
      });
      assert.equal(res.status, status, path);
      return res.json();
    }
    for (const path of ['/register', '/payments-admin', '/api/health/db']) assert.equal((await request(path)).status, 200);
    for (const path of ['/.env', '/server/payments.ts']) assert.equal((await request(path)).status, 404);
    const sample = {
      action: 'register', category: 'Non ISPAE Member', email: 'demo@example.org', name: 'Offline Test', designation: 'Demo',
      institution: 'Demo', stateCity: 'Demo', contactNo: '9000090000', isMember: 'No', dietary: 'Veg',
    };
    await post('register', { ...sample, isMember: 'Yes' }, {}, 400);
    assert.deepEqual(await post('payments/config', {}), { state: 'enabled', preview: true, mode: 'test' });
    assert.equal((await post('register', sample, {}, 409)).reviewFee, true);
    const { period, amountPaise } = await post('payments/quote', { category: sample.category });
    Object.assign(sample, { period, amountPaise });
    const reg = (await post('register', sample, {}, 201)).registration;
    const order = 'order_Test10';
    // Seed an already-issued order without calling the external gateway. Keep it
    // outside the background job's time window so only the webhook can settle it.
    await db.query(`
      INSERT INTO payment_orders (registration_id, mode, razorpay_order_id, category, tariff_period,
        currency, amount_minor, status, created_at)
      VALUES ($1,'test',$2,$3,'early','INR',1050000,'open',now()-interval '4 days')`,
      [(await db.query('SELECT id FROM registrations WHERE reference_code=$1', [reg.referenceCode])).rows[0].id, order, sample.category]);
    const data = {
      event: 'order.paid',
      payload: {
        order: { entity: { id: order } },
        payment: { entity: {
          id: 'pay_One', order_id: order, amount: 1050000, currency: 'INR',
          status: 'captured', captured: true, amount_refunded: 0, method: 'netbanking',
        } },
      },
    };
    const headers = {
      'x-razorpay-signature': createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET).update(JSON.stringify(data)).digest('hex'),
      'x-razorpay-event-id': 'test_event_one',
    };
    await post('payments/webhook', { ...data, event: 'payment.authorized' }, headers, 401);
    await Promise.all([post('payments/webhook', data, headers), post('payments/webhook', data, headers)]);
    const { payment } = await post('payments/status', { ref: reg.referenceCode, email: sample.email });
    assert.deepEqual([payment.status, payment.pass], ['paid', undefined]); // No pass in test mode.
    assert.equal(payment.receipt.amountMinor, 1050000);
    await post('payments/report', {}, {}, 401);
    const report = await post('payments/report', {}, { Authorization: 'Bearer ' + env.PAYMENT_ADMIN_TOKEN });
    assert.equal(report.rows.length, 1);
    assert.equal(report.rows[0].captured, 1050000);
    assert.equal(report.rows[0].reference, reg.referenceCode);
    for (const personal of [sample.name, sample.email, sample.contactNo]) assert.ok(!JSON.stringify(report).includes(personal));
    assert.equal((await db.query('SELECT 1 FROM payment_webhook_events')).rowCount, 1);
    const live = check({ PAYMENT_MODE: 'live', RAZORPAY_KEY_ID: 'rzp_live_fixture' }, []);
    assert.equal(live.status, 1);
    assert.match(live.stdout, /other mode/);
  } finally {
    if (server && server.exitCode === null) {
      const stopped = once(server, 'exit');
      if (server.kill()) await stopped;
    }
    await db.end();
    const cleanup = new Client({ connectionString: testDatabaseUrl.href });
    await cleanup.connect();
    await cleanup.query(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
    await cleanup.end();
  }
});

// Loaded before the built server: sends every email to a fake provider, and passes on a signal, which Windows cannot send.
const preload = 'data:text/javascript,' + encodeURIComponent(`
  const real = fetch;
  globalThis.fetch = (url, init) => {
    if (String(url) !== 'https://api.resend.com/emails') throw new Error('Unexpected request');
    return real(process.env.FAKE_PROVIDER, init);
  };
  process.on('message', signal => process.emit(signal));`);

test('standalone server sends waiting emails, and finishes them before it stops', async () => {
  const url = new URL(testDatabaseUrl.href);
  const databaseName = 'ispae_payment_hosted_' + randomUUID().replaceAll('-', '');
  const admin = new Client({ connectionString: url.href });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${databaseName}`);
  url.pathname = '/' + databaseName;
  const db = new Client({ connectionString: url.href });
  await db.connect();
  const keys = [];
  let firstCall;
  let release;
  const arrived = new Promise(done => { firstCall = done; });
  const held = new Promise(done => { release = done; });
  const provider = createServer(async (req, res) => {
    keys.push(req.headers['idempotency-key']);
    firstCall();
    await held;
    res.end(JSON.stringify({ id: 'fake_' + keys.length }));
  });
  await new Promise(done => provider.listen(0, '127.0.0.1', done));
  let server;
  try {
    for (const file of ['db/schema.sql', 'database/emails.sql']) {
      await db.query(await readFile(new URL('../' + file, import.meta.url), 'utf8'));
    }
    for (const number of [1, 2]) {
      await db.query(`
        WITH saved AS (
          INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, is_member, dietary)
          VALUES ($1, 'Offline Test', $2, '9000090000', 'Demo', 'Demo', 'Demo', 'ISPAE Member', true, 'Veg') RETURNING id)
        INSERT INTO ispae_2027.email_outbox (kind, registration_id) SELECT 'registration_received', id FROM saved`,
      ['ISPAE27-' + String(number).repeat(24), `demo${number}@example.org`]);
    }
    server = spawn(process.execPath, ['--import', preload, 'dist-server/index.js'], {
      env: {
        PORT: '0', HOST: '127.0.0.1', ISPAE_ORIGIN: 'https://conference.example.org', DATABASE_URL: url.href,
        RESEND_API_KEY: 'fake', EMAIL_FROM: 'office@example.org', FAKE_PROVIDER: 'http://127.0.0.1:' + provider.address().port,
      },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    let output = '';
    server.stderr.on('data', data => { output += data; });
    const exited = once(server, 'exit');
    const [message] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(12000) });
    const port = Number(String(message).match(/port (\d+)/)[1]);
    const late = sleep(8000, 'none', { ref: false });
    assert.notEqual(await Promise.race([arrived, late]), 'none', 'The server sends what is waiting when it starts');

    server.send('SIGTERM');
    await sleep(300);
    await assert.rejects(fetch('http://127.0.0.1:' + port + '/register'), 'It takes no new requests');
    assert.equal(server.exitCode, null, 'It waits for the email on its way');
    release();
    const ended = await Promise.race([exited, sleep(10000, 'none', { ref: false })]);
    assert.notEqual(ended, 'none', 'It stops by itself');
    assert.equal(ended[0], 0, output);
    assert.equal(output, '');
    const { rows } = await db.query('SELECT status FROM ispae_2027.email_outbox');
    assert.deepEqual(rows.map(row => row.status), ['sent', 'sent']);
    assert.equal(new Set(keys).size, 2);
    assert.equal(keys.length, 2);
  } finally {
    release();
    if (server && server.exitCode === null) {
      const stopped = once(server, 'exit');
      if (server.kill()) await stopped;
    }
    provider.close();
    await db.end();
    await admin.query(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
    await admin.end();
  }
});
