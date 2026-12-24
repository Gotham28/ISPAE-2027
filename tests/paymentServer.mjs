// Exercise the built Node entry point using a temporary, local Postgres schema.
// Use only synthetic payment events. Never load the project's .env in the child.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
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
    for (const file of ['db/schema.sql', 'db/payments.sql', 'db/payments.sql', 'database/emails.sql']) {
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
    assert.equal(payment.status, 'paid');
    assert.equal(payment.receipt.amountMinor, 1050000);
    await post('payments/report', {}, {}, 401);
    const report = await post('payments/report', {}, { Authorization: 'Bearer ' + env.PAYMENT_ADMIN_TOKEN });
    assert.equal(report.rows.length, 1);
    assert.equal(report.rows[0].captured, 1050000);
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
