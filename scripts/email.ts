// npm run email -- preview                 write the email, with sample details, to a temporary folder
// npm run email -- test you@example.org    send the sample to one address
// npm run email -- status                  count the queue and list what needs attention
// npm run email -- retry 12                send email 12 again; if it did arrive earlier, this is a second copy
// npm run email -- retry failed            send every refused email again, after fixing the cause
// status and retry use the database in DATABASE_URL, also when it comes from .env. That can be the live one.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { emailSettings, send } from '../server/email';
import { registrationReceived } from '../server/emailTemplates';

const [action, value] = process.argv.slice(2);
const site = (process.env.SITE_URL || 'https://ispae-2027.vercel.app').replace(/\/+$/, '');
const sample = {
  name: 'Sample Delegate', email: 'sample@example.org', category: 'ISPAE Member',
  referenceCode: 'ISPAE27-SAMPLE-NOT-A-REAL-REFERENCE', createdAt: new Date().toISOString(),
};

async function queue(run: (pool: Pool) => Promise<void>) {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL first.');
  console.log('Database: ' + new URL(process.env.DATABASE_URL).hostname);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 10000 });
  try {
    await run(pool);
  } finally {
    await pool.end();
  }
}

async function main() {
  if (action === 'preview') {
    const message = registrationReceived(sample, site, true);
    const folder = mkdtempSync(join(tmpdir(), 'ispae-email-'));
    writeFileSync(join(folder, 'registration-received.html'), message.html);
    writeFileSync(join(folder, 'registration-received.txt'), message.subject + '\n\n' + message.text);
    console.log(folder);
  } else if (action === 'test' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || '')) {
    const settings = emailSettings();
    if (!settings) throw new Error('Set RESEND_API_KEY and EMAIL_FROM first.');
    const outcome = await send(settings, value, registrationReceived(sample, site, Boolean(settings.replyTo)), 'ispae-2027-test-' + randomUUID());
    console.log(outcome);
    if (outcome.result !== 'sent') process.exitCode = 1;
  } else if (action === 'status') {
    await queue(async pool => {
      console.table((await pool.query('SELECT status, count(*)::int FROM ispae_2027.email_outbox GROUP BY status ORDER BY status')).rows);
      console.table((await pool.query(`
        SELECT id, kind, registration_id, status, attempts, last_error FROM ispae_2027.email_outbox
        WHERE status <> 'sent' ORDER BY id LIMIT 100`)).rows);
    });
  } else if (action === 'retry' && /^(\d+|failed)$/.test(value || '')) {
    await queue(async pool => {
      const result = await pool.query(`
        UPDATE ispae_2027.email_outbox SET status='queued', attempts=0, first_attempt_at=NULL, next_attempt_at=now()
        WHERE CASE WHEN $1='failed' THEN status='failed' ELSE id::text=$1 AND status IN ('failed', 'check') END`, [value]);
      console.log(`${result.rowCount} queued again, for the next run.`);
    });
  } else {
    throw new Error('Usage: npm run email -- preview | test you@example.org | status | retry <number> | retry failed');
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'The command failed.');
  process.exitCode = 1;
});
