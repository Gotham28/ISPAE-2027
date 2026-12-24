// npm run email -- preview                 write every email, with sample details, to a temporary folder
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
import { abstractEmail, registrationReceived, type AbstractNews } from '../server/emailTemplates';

const [action, value] = process.argv.slice(2);
const site = (process.env.SITE_URL || 'https://ispae-2027.vercel.app').replace(/\/+$/, '');
const sample = {
  name: 'Sample Delegate', email: 'sample@example.org', category: 'ISPAE Member',
  referenceCode: 'ISPAE27-SAMPLE-NOT-A-REAL-REFERENCE', createdAt: new Date().toISOString(),
};

const abstractSamples: Record<string, Omit<AbstractNews, 'number'>> = {
  'author-received': { kind: 'abstract_author', event: 'submitted', status: 'Submitted' },
  'author-revision-received': { kind: 'abstract_author', event: 'resubmitted', status: 'With faculty' },
  'author-accepted-oral': { kind: 'abstract_author', event: 'accepted', status: 'Accepted (oral)' },
  'author-accepted-e-poster': { kind: 'abstract_author', event: 'accepted', status: 'Accepted (e-poster)' },
  'author-accepted-paid': { kind: 'abstract_author', event: 'accepted', status: 'Accepted (oral)', paid: true },
  'author-accepted-later-date': { kind: 'abstract_author', event: 'accepted', status: 'Accepted (oral)', presentBy: '2027-09-25T23:59:59.999+05:30' },
  'author-accepted-unpaid': { kind: 'abstract_author', event: 'accepted', status: 'Accepted (oral)', linked: true },
  'author-accepted-too-late': { kind: 'abstract_author', event: 'accepted', status: 'Accepted (oral)', presentBy: '2026-01-01T00:00:00+05:30' },
  'author-reminder': { kind: 'abstract_reminder', event: null, status: null },
  'author-reminder-unpaid': { kind: 'abstract_reminder', event: null, status: null, linked: true },
  'author-withdrawn': { kind: 'abstract_author', event: 'withdrawn', status: 'Withdrawn' },
  'author-returned': { kind: 'abstract_author', event: 'returned', status: 'Returned' },
  'author-rejected': { kind: 'abstract_author', event: 'rejected', status: 'Rejected' },
  'faculty-assigned': { kind: 'abstract_faculty', event: 'assigned', status: 'With faculty' },
  'faculty-revised': { kind: 'abstract_faculty', event: 'resubmitted', status: 'With faculty' },
  'faculty-reopened': { kind: 'abstract_faculty', event: 'reopened', status: 'With faculty' },
  'faculty-invited': { kind: 'account_invited', event: null, status: null },
  'faculty-enrolled': { kind: 'account_enrolled', event: null, status: null },
  'coordinator-new': { kind: 'abstract_coordinator', event: 'submitted', status: 'Submitted' },
  'coordinator-restored': { kind: 'abstract_coordinator', event: 'restored', status: 'Submitted' },
  'coordinator-handed-back': { kind: 'abstract_coordinator', event: 'handed back', status: 'Submitted' },
  'coordinator-revision-without-reviewer': { kind: 'abstract_coordinator', event: 'resubmitted', status: 'Submitted' },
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
    const folder = mkdtempSync(join(tmpdir(), 'ispae-email-'));
    const messages = {
      'registration-received': registrationReceived(sample, site, true),
      ...Object.fromEntries(Object.entries(abstractSamples).map(([name, news]) => [name, abstractEmail({ ...news, number: news.kind.startsWith('account') ? null : 12 }, site, site, true)])),
    };
    for (const [name, message] of Object.entries(messages)) {
      writeFileSync(join(folder, name + '.html'), message.html);
      writeFileSync(join(folder, name + '.txt'), message.subject + '\n\n' + message.text);
    }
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
        WHERE status NOT IN ('sent', 'dropped') ORDER BY id LIMIT 100`)).rows);
    });
  } else if (action === 'retry' && /^(\d+|failed)$/.test(value || '')) {
    await queue(async pool => {
      const result = await pool.query(`
        UPDATE ispae_2027.email_outbox SET status='queued', attempts=0, first_attempt_at=NULL, next_attempt_at=now()
        WHERE CASE WHEN $1='failed' THEN status='failed' ELSE id::text=$1 AND status IN ('failed', 'check') END
        RETURNING id, kind`, [value]);
      // An abstract email gets a new key with each resend, or the provider could answer without sending.
      const ids = result.rows.filter(row => row.kind !== 'registration_received').map(row => row.id);
      if (ids.length) await pool.query('UPDATE ispae_2027.email_outbox SET resends=resends+1 WHERE id=ANY($1)', [ids]);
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
