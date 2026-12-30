import { readFile } from 'node:fs/promises';
import { Client } from 'pg';

// Require the endpoint ID from the Neon development branch independently of
// DATABASE_URL so an inherited production connection cannot silently take over.
function developmentConnection() {
  const endpoint = process.argv[2];
  if (process.env.PAYMENT_MODE !== 'test' || !/^ep-[a-z0-9-]+$/.test(endpoint ?? '')) {
    throw new Error('Use PAYMENT_MODE=test and pass the development endpoint ID.');
  }
  const url = new URL(process.env.DATABASE_URL);
  const host = url.hostname.split('.')[0].replace(/-pooler$/, '');
  if (host !== endpoint || !url.hostname.endsWith('.neon.tech') || url.pathname !== '/neondb') {
    throw new Error('The development endpoint or database does not match DATABASE_URL.');
  }
  return {
    host: url.hostname, database: 'neondb', port: 5432,
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    ssl: { rejectUnauthorized: true }, enableChannelBinding: true,
    connectionTimeoutMillis: 15000,
  };
}

async function setup(client) {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  const emails = await readFile(new URL('../database/emails.sql', import.meta.url), 'utf8');
  const migration = await readFile(new URL('./payments.sql', import.meta.url), 'utf8');
  // Keep the SQL file usable on its own in Neon and include the base schema
  // and checks in the same transaction when running from the project.
  const body = migration.match(/^BEGIN;\s*([\s\S]+)\s*COMMIT;\s*$/m);
  const emailBody = emails.match(/^BEGIN;\s*([\s\S]+)\s*COMMIT;\s*$/m);
  if (!body || !emailBody) throw new Error('Unexpected payment migration format.');
  await client.query('BEGIN');
  try {
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query('SET LOCAL search_path = public');
    await client.query(schema);
    await client.query(body[1]);
    await client.query(emailBody[1]);
    await client.query(`
      SELECT id, reference_code, category, email, payment_status, paid_at FROM registrations LIMIT 0;
      SELECT id, registration_id, mode, razorpay_order_id, amount_minor, currency, status FROM payment_orders LIMIT 0;
      SELECT razorpay_payment_id, order_id, amount_minor, status FROM payment_transactions LIMIT 0;
      SELECT mode, event_id, event_type FROM payment_webhook_events LIMIT 0;
      SELECT registration_id, document, format FROM registration_certificates LIMIT 0;
      SELECT razorpay_refund_id, razorpay_payment_id, status FROM payment_refunds LIMIT 0;
    `);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

let client;
try {
  client = new Client(developmentConnection());
  await client.connect();
  await setup(client);
  console.log('Development database ready. Verified registration, form limits, email queue and four payment tables.');
} catch (error) {
  // Never include connection strings or database credentials in terminal output.
  const reason = client ? error.code ?? 'connection or SQL error'
    : error.code === 'ERR_INVALID_URL' ? 'Invalid DATABASE_URL' : error.message;
  console.error('Payment setup failed:', reason);
  process.exitCode = 1;
} finally {
  await client?.end();
}
