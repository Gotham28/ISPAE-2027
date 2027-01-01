// npm run email -- preview                 write every email, with sample details, to a temporary folder
// npm run email -- test you@example.org    send the sample to one address
// npm run email -- test all you@example.org  send every finished email to one address, with made-up details
// npm run email -- status                  count the queue and list what needs attention
// npm run email -- retry 12                send email 12 again; if it did arrive earlier, this is a second copy
// npm run email -- retry failed            send every refused email again, after fixing the cause
// npm run email -- catch-up                count the registered people who have had no pass email. Changes nothing
// npm run email -- catch-up confirm 17     ask for the email of those 17. The live server sends them, once each
// npm run --silent email -- pass a@b.org REF ...  show who would get it. Changes nothing
// npm run --silent email -- pass confirm a@b.org  ask for the email of these people only
// npm run --silent email -- pass again a@b.org    the same, also after another pass email. Same QR
// Without --silent, npm itself prints the addresses and references that were typed.
// status, retry, catch-up and pass use the database in DATABASE_URL, also when it comes from .env. That can be the live one.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { emailSettings, send } from '../server/email';
import { abstractEmail, passEmail, paymentReceipt, registeredEmail, registrationReceived, type AbstractNews, type EmailMessage } from '../server/emailTemplates';
import { catchUpGroups, findPassRequest, passDates, qrPicture, requestCatchUp, requestPassEmail } from '../server/pass';

const [action, value, ...more] = process.argv.slice(2);
const site = (process.env.SITE_URL || 'https://ispae-2027.vercel.app').replace(/\/+$/, '');
const sample = {
  name: 'Sample Delegate', email: 'sample@example.org', category: 'ISPAE Member',
  referenceCode: 'ISPAE27-SAMPLE-NOT-A-REAL-REFERENCE', createdAt: new Date().toISOString(),
};

/** Every finished email to delegates, with made-up details. The QR holds a code that is nobody's. */
async function finished(canReply: boolean): Promise<Record<string, EmailMessage>> {
  const qr = await qrPicture('0123456789ABCDEF0123456789ABCDEF');
  const pass = (category: string) => ({ qr, category, dates: passDates(category) });
  const { referenceCode } = sample;
  return {
    'registration-received': registrationReceived(sample, site, canReply),
    'payment-receipt': paymentReceipt({ referenceCode, category: sample.category, paymentId: 'pay_SampleNotReal', currency: 'INR', amountMinor: 950000, capturedAt: new Date('2027-01-10T04:30:00Z') }, site),
    'pass': passEmail(pass('ISPAE Member'), site, canReply),
    'pass-one-day': passEmail(pass('Pediatricians and Physicians (1-day)'), site, canReply),
    'registered-added': registeredEmail({ ...pass('International Delegates'), referenceCode, added: true }, site, canReply),
    'registered-online': registeredEmail({ ...pass('ISPAE Member'), referenceCode, added: false }, site, canReply),
  };
}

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

/** Names nobody in its own output, which may be kept. npm prints the typed words too, unless it runs with --silent. */
async function passes(pool: Pool, step: 'show' | 'confirm' | 'again', people: string[]) {
  for (const [index, who] of people.entries()) {
    const found = await findPassRequest(pool, who);
    const [person] = found;
    const say = (text: string) => console.log(`${index + 1}. ${person ? `registration ${person.id}, ${person.category}: ` : ''}${text}`);
    if (!person) say('nobody has this email address or reference.');
    else if (found.length > 1) console.log(`${index + 1}. ${found.length} registrations have this email address. Use the reference.`);
    else if (!person.registered) say('not registered, so no pass.');
    else if (!person.opens) say('registered, but the reference cannot be looked up. Replace it first.');
    else if (person.email === 'sending') say('being sent now, or the answer was unclear. Look again later.');
    else if (['sent', 'check'].includes(person.email ?? '') && step !== 'again') say(person.email === 'sent' ? 'already sent.' : 'may have been sent. Look it up in Resend.');
    else if (step === 'show') say(`would get the pass email (${person.added ? 'added by the organisers' : 'paid online'}${person.asked ? ', already asked for' : ''}).`);
    else say(await requestPassEmail(pool, person.id, step === 'again') ? 'asked for.' : 'nothing was changed.');
  }
  console.log(step === 'show' ? 'Nothing was changed or sent.' : WHEN);
}

async function catchUp(pool: Pool, confirmed: number | null) {
  const groups = await catchUpGroups(pool);
  const people = groups.filter(group => group.gets).reduce((sum, group) => sum + group.count, 0);
  const show = (gets: boolean) => groups.filter(group => group.gets === gets).forEach(group => console.log(`  ${group.people}: ${group.count}`));
  console.log(`Registered, and no pass email yet: ${people}`);
  show(true);
  console.log('Left out:');
  show(false);
  if (confirmed === null) {
    console.log(`Nothing was changed or sent.${people ? ` To ask for these emails: npm run email -- catch-up confirm ${people}` : ''}`);
    return;
  }
  const asked = await requestCatchUp(pool, confirmed);
  if (asked === null) throw new Error(`The number is not ${confirmed}. Nothing was changed. Look again first.`);
  console.log(`${asked} asked for. ${WHEN}`);
}

const WHEN = 'They go out with the next runs of the live server, at most 20 passes a day. While the delegate page is open, a day full of other emails may send none, and they wait. None go out unless PASS_EMAILS_FROM is set there.';

async function main() {
  if (action === 'preview') {
    const folder = mkdtempSync(join(tmpdir(), 'ispae-email-'));
    const messages: Record<string, EmailMessage> = {
      ...await finished(true),
      ...Object.fromEntries(Object.entries(abstractSamples).map(([name, news]) => [name, abstractEmail({ ...news, number: news.kind.startsWith('account') ? null : 12 }, site, site, true)])),
    };
    for (const [name, message] of Object.entries(messages)) {
      // A browser cannot show an attachment by its cid, so the preview has the picture itself.
      const html = (message.attachments ?? []).reduce((page, file) => file.content_id
        ? page.replace('cid:' + file.content_id, `data:${file.content_type};base64,${file.content}`) : page, message.html);
      writeFileSync(join(folder, name + '.html'), html);
      writeFileSync(join(folder, name + '.txt'), message.subject + '\n\n' + message.text);
    }
    console.log(folder);
  } else if (action === 'test' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || '')) {
    const settings = emailSettings();
    if (!settings) throw new Error('Set RESEND_API_KEY and EMAIL_FROM first.');
    const outcome = await send(settings, value, registrationReceived(sample, site, Boolean(settings.replyTo)), 'ispae-2027-test-' + randomUUID());
    console.log(outcome);
    if (outcome.result !== 'sent') process.exitCode = 1;
  } else if (action === 'test' && value === 'all' && more.length === 1 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(more[0])) {
    const settings = emailSettings();
    if (!settings) throw new Error('Set RESEND_API_KEY and EMAIL_FROM first.');
    for (const [name, message] of Object.entries(await finished(Boolean(settings.replyTo)))) {
      const outcome = await send(settings, more[0], { ...message, subject: 'Test: ' + message.subject }, 'ispae-2027-test-' + randomUUID());
      console.log(name + ': ' + outcome.result + ('reason' in outcome ? ' ' + outcome.reason : ''));
      if (outcome.result !== 'sent') process.exitCode = 1;
    }
  } else if (action === 'status') {
    await queue(async pool => {
      console.table((await pool.query('SELECT status, count(*)::int FROM ispae_2027.email_outbox GROUP BY status ORDER BY status')).rows);
      console.table((await pool.query(`
        SELECT id, kind, registration_id, status, attempts, last_error FROM ispae_2027.email_outbox
        WHERE status NOT IN ('sent', 'dropped') ORDER BY id LIMIT 100`)).rows);
      const { rows: [table] } = await pool.query("SELECT to_regclass('ispae_2027.delegate_passes') IS NOT NULL AS present");
      if (!table.present) return console.log('No passes in this database yet.');
      // "waiting" without "asked" includes everyone who is not emailed by itself, such as people the organisers added.
      console.table((await pool.query(`
        SELECT email_status AS "pass email", email_requested_at IS NOT NULL AS asked, count(*)::int
        FROM ispae_2027.delegate_passes GROUP BY 1, 2 ORDER BY 1, 2`)).rows);
      console.table((await pool.query(`
        SELECT registration_id, email_status, email_attempts, email_error FROM ispae_2027.delegate_passes
        WHERE email_status IN ('sending', 'failed', 'check') OR email_error IS NOT NULL ORDER BY registration_id LIMIT 100`)).rows);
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
  } else if (action === 'catch-up' && (!value && !more.length || value === 'confirm' && more.length === 1 && /^[1-9]\d*$/.test(more[0]))) {
    await queue(pool => catchUp(pool, value ? Number(more[0]) : null));
  } else if (action === 'pass' && value) {
    const step = value === 'confirm' || value === 'again' ? value : 'show';
    const people = step === 'show' ? [value, ...more] : more;
    if (!people.length) throw new Error('Name each person by email address or reference.');
    await queue(pool => passes(pool, step, people));
  } else {
    throw new Error('Usage: npm run email -- preview | test [all] you@example.org | status | retry <number> | retry failed | catch-up [confirm <number>] | pass [confirm | again] <email or reference> ... (pass: npm run --silent email -- ..., or npm prints what you typed)');
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'The command failed.');
  process.exitCode = 1;
});
