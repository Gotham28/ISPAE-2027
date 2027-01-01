import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { Pool, PoolClient } from 'pg';
import { waitUntil } from '@vercel/functions';
import { PRESENTER_REMINDER_DATES } from '../src/config/event.js';
import type { RegistrationSummary } from '../src/config/registration.js';
import { abstractPortalOpen, indianDay, type EmailOverview, type EmailProblem } from '../src/data/abstracts.js';
import { delegateDashboardOpen } from '../src/data/updates.js';
import { abstractEmail, finishRegistration, signInLink, type AbstractNews, type EmailMessage } from './emailTemplates.js';
import { checkUnfinished } from './payments.js';
import { PaymentError } from './razorpay.js';
import { effectivePresenterDeadline, presenterPaid, presenterPaidOnTime } from './presenterPayment.js';
import { unfinishedSql } from './registered.js';

/** Saves everything or nothing. */
export async function transaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => { broken = true; });
    throw error;
  } finally {
    client.release(broken);
  }
}

export interface EmailSettings {
  key: string;
  from: string;
  replyTo?: string;
  site: string;
  endpoint: string;
}

/** Null until the sending account is set up. Emails then wait in the queue. */
export function emailSettings(env: NodeJS.ProcessEnv = process.env): EmailSettings | null {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return null;
  return {
    key: env.RESEND_API_KEY,
    from: env.EMAIL_FROM,
    replyTo: env.EMAIL_REPLY_TO || undefined,
    site: (env.SITE_URL || 'https://ispae-2027.vercel.app').replace(/\/+$/, ''),
    endpoint: 'https://api.resend.com/emails',
  };
}

type Outcome =
  | { result: 'sent'; id: string }
  | { result: 'refused'; reason: string; ours: boolean } // Certainly not sent. `ours`: our account, not this email.
  | { result: 'unclear'; reason: string } // May have been sent.
  | { result: 'mismatch'; reason: string }; // An earlier, different version may have been sent.

/** Hand one email to Resend. The same `idempotencyKey` within 24 hours never sends a second copy. */
export async function send(settings: EmailSettings, to: string, message: EmailMessage, idempotencyKey: string): Promise<Outcome> {
  let status = 0;
  let body: { id?: unknown; name?: unknown } = {};
  try {
    const response = await fetch(settings.endpoint, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + settings.key,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({ from: settings.from, to: [to], reply_to: settings.replyTo, ...message }),
      signal: AbortSignal.timeout(5000),
    });
    status = response.status;
    body = await response.json() as typeof body;
  } catch {
    if (!status || status < 300) return { result: 'unclear', reason: status ? 'unreadable answer' : 'no answer' };
  }
  if (status >= 200 && status < 300) {
    return typeof body?.id === 'string' ? { result: 'sent', id: body.id } : { result: 'unclear', reason: 'unreadable answer' };
  }
  // Only the provider's error name is kept: its message can repeat the address.
  const name = typeof body?.name === 'string' && /^[a-z_]{1,60}$/.test(body.name) ? ' ' + body.name : '';
  const reason = status + name;
  if (status === 409) return { result: name === ' invalid_idempotent_request' ? 'mismatch' : 'unclear', reason };
  if (status >= 500) return { result: 'unclear', reason };
  // A wrong key, an unverified domain or a full quota: every email would be refused.
  return { result: 'refused', reason, ours: [401, 403, 429].includes(status) };
}

// The "Finish your registration" email, for someone who entered their details and did not pay. One at most for each
// person. Its kind is still called 'registration_received': the table in production allows no other name for it, and a
// person who got the earlier "received" email under that name gets nothing more.

/** How long someone has to pay before the email is due. It goes out with the next daily run after that. */
export const FINISH_AFTER_MINUTES = 30;

/** In the transaction that saves the details. Removed again when the payment is confirmed (server/payments.ts). */
export async function queueRegistrationEmail(client: PoolClient, registrationId: string): Promise<boolean> {
  await client.query('SAVEPOINT email');
  try {
    const result = await client.query(`
      INSERT INTO ispae_2027.email_outbox (kind, registration_id, next_attempt_at)
      VALUES ('registration_received', $1, now() + $2 * interval '1 minute') ON CONFLICT DO NOTHING`, [registrationId, FINISH_AFTER_MINUTES]);
    await client.query('RELEASE SAVEPOINT email');
    return Boolean(result.rowCount);
  } catch {
    // Losing an email is better than losing what the person entered.
    await client.query('ROLLBACK TO SAVEPOINT email');
    console.error('Details saved, but the email about them could not be queued.');
    return false;
  }
}

/**
 * The person tries to register again without having paid, so the email is due now, if it was never tried. `id`: call
 * deliver() for it after the commit. Null: it could not be queued.
 */
export async function queueFinishNow(client: PoolClient, registrationId: string) {
  await client.query('SAVEPOINT email');
  try {
    const due = await client.query<{ id: string }>(`
      INSERT INTO ispae_2027.email_outbox AS o (kind, registration_id) VALUES ('registration_received', $1)
      ON CONFLICT (kind, registration_id) DO UPDATE SET next_attempt_at=now() WHERE o.status='queued' AND o.attempts=0
      RETURNING id`, [registrationId]);
    const { rows: [now] } = await client.query<{ status: string }>(
      "SELECT status FROM ispae_2027.email_outbox WHERE kind='registration_received' AND registration_id=$1", [registrationId]);
    await client.query('RELEASE SAVEPOINT email');
    return { id: due.rows[0]?.id ?? null, status: now.status, waiting: ['queued', 'sending'].includes(now.status) };
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT email');
    console.error('An email about an unfinished registration could not be queued.');
    return null;
  }
}

/** Losing an email is better than losing a submission or a decision. Coordinators see that it is missing. */
async function queueSafely(client: PoolClient, statement: string, values: unknown[]) {
  await client.query('SAVEPOINT email');
  try {
    const result = await client.query(statement, values);
    await client.query('RELEASE SAVEPOINT email');
    return Boolean(result.rowCount);
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT email');
    console.error('Abstract step saved, but its emails could not be queued.');
    return false;
  }
}

/**
 * Add the emails for one step of an abstract to the transaction that saves the step. The history row says
 * who needs to know: the author of a receipt, decision or withdrawal, the faculty member who has it, or every
 * coordinator of this site when nobody has it. Without a site address no coordinator can sign in, so none
 * is emailed. True: call sendAbstractEmails() after the commit.
 */
export const queueAbstractEmails = (client: PoolClient, historyId: string) => queueSafely(client, `
  INSERT INTO ispae_2027.email_outbox (kind, history_id, reviewer_id)
  SELECT who.kind, h.id, who.reviewer_id FROM ispae_2027.abstract_history h CROSS JOIN LATERAL (
    SELECT 'abstract_author' AS kind, NULL::integer AS reviewer_id
      WHERE h.event IN (${authorEvents})
    UNION ALL SELECT 'abstract_faculty', h.assignee_id WHERE h.status='With faculty'
    UNION ALL SELECT 'abstract_coordinator', r.id FROM ispae_2027.reviewers r
      WHERE h.status='Submitted' AND r.role='coordinator' AND r.active AND r.origin=$2
  ) who WHERE h.id=$1 ON CONFLICT DO NOTHING`, [historyId, process.env.ISPAE_ORIGIN || null]);

/**
 * Restoring an abstract brings its last decision back, so a decision email that was set aside while the abstract was
 * withdrawn waits again. One that may have gone out already is repeated with its old key, or shown to the coordinators.
 */
export const requeueDecision = (client: PoolClient, abstractId: number) => queueSafely(client, `
  UPDATE ispae_2027.email_outbox o
  SET status=CASE WHEN o.first_attempt_at IS NULL THEN 'queued' ELSE 'sending' END, attempts=0, next_attempt_at=now()
  FROM ispae_2027.abstract_history h
  WHERE h.id=o.history_id AND h.abstract_id=$1 AND o.kind='abstract_author' AND o.status='dropped'
    AND h.event IN ('accepted', 'returned', 'rejected') AND ${stillHolds}`, [abstractId]);

/**
 * From a reminder date in India on, queue one email for every accepted abstract whose presenter is not paid. Run by
 * every daily run, so a date on which none could run is made up for, unless the abstract was accepted after it. One set
 * aside since, for example while the abstract was withdrawn, waits again. Nothing is queued while the portal is closed.
 */
export async function queueReminders(pool: Pool) {
  const today = indianDay(Date.now());
  const date = PRESENTER_REMINDER_DATES.filter(day => day <= today).sort().pop();
  if (!abstractPortalOpen() || !date) return 0;
  const result = await pool.query(`
    INSERT INTO ispae_2027.email_outbox AS o (kind, abstract_id, remind_on)
    SELECT 'abstract_reminder', a.id, $1::date FROM ispae_2027.abstracts a
    WHERE ${needsReminder()} AND ($1::date=$2::date OR ($1::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata' >
      (SELECT max(h.created_at) FROM ispae_2027.abstract_history h WHERE h.abstract_id=a.id AND h.event='accepted'))
    ON CONFLICT (abstract_id, remind_on) WHERE abstract_id IS NOT NULL
      DO UPDATE SET status='queued', attempts=0, next_attempt_at=now() WHERE o.status='dropped' AND o.first_attempt_at IS NULL`,
    [date, today]);
  return result.rowCount ?? 0;
}

/** Tell a faculty member that they were invited, or that a passkey was set up in their name. Never the code. */
export const queueAccountEmail = (client: PoolClient, eventId: string) => queueSafely(client, `
  INSERT INTO ispae_2027.email_outbox (kind, account_event_id, reviewer_id)
  SELECT 'account_' || e.event, e.id, r.id FROM ispae_2027.account_events e JOIN ispae_2027.reviewers r ON r.id=e.reviewer_id
  WHERE e.id=$1 AND r.role='faculty' AND e.event IN ('invited', 'enrolled') ON CONFLICT DO NOTHING`, [eventId]);

const background = new Set<Promise<unknown>>();
/** Goes on after the answer, on Vercel and on a standalone server, which waits for it before it stops. */
export function inBackground(work: Promise<unknown>) {
  const entry = work.catch(() => {}).finally(() => background.delete(entry));
  background.add(entry);
  waitUntil(work);
}
export const backgroundEmails = () => Promise.all(background);

/**
 * Call after the commit: works through the waiting abstract emails once the answer has gone out, the most
 * important first. What does not go now waits for the next change or the daily runs.
 */
export function sendAbstractEmails(pool: Pool) {
  const settings = emailSettings();
  if (!settings) return;
  inBackground(deliver(pool, settings, { abstractsOnly: true }).catch(() => {
    console.error('Abstract step saved, but its emails are still waiting.');
  }));
}

interface Due extends RegistrationSummary {
  id: string;
  registrationId: string;
  attempts: number;
  /** An earlier attempt had no clear answer, so the email may have been sent already. */
  maybeSent: boolean;
}

/** Remove the "finish" emails of people who are no longer unpaid. Whether someone can pay is asked just before sending. */
const removeFinished = (pool: Pool) => pool.query(`
  DELETE FROM ispae_2027.email_outbox o USING public.registrations r
  WHERE r.id=o.registration_id AND o.kind='registration_received' AND o.status='queued' AND o.first_attempt_at IS NULL
    AND NOT ${unfinishedSql('r')}`);

/** Take the next due "finish" email, so that no other request can take it at the same time. Within the daily limits. */
const claim = (pool: Pool, only: string | null) => transaction(pool, async client => {
  await lockEmailQuota(client);
  const usage = await emailQuotaUse(client);
  const room = usage.finish < FINISH_DAILY_LIMIT
    && usage.everything + await remainingDecisionReserve(client) + keptWhileOpen(usage) < SHARED_DAILY_LIMIT;
  const result = await client.query<Due>(`
    WITH due AS (
      SELECT o.id, o.first_attempt_at IS NOT NULL AS maybe_sent
      FROM ispae_2027.email_outbox o JOIN public.registrations r ON r.id=o.registration_id
      WHERE o.kind='registration_received' AND o.status IN ('queued', 'sending') AND o.next_attempt_at <= now()
        AND ($1::bigint IS NULL OR o.id=$1) AND ${unfinishedSql('r')}
        -- An email that may have been sent is already counted.
        AND ($2 OR o.first_attempt_at IS NOT NULL)
      -- Emails tried before come last, so that bad addresses cannot hold up the others.
      ORDER BY o.attempts > 0, o.next_attempt_at, o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED
    )
    UPDATE ispae_2027.email_outbox o
    SET status='sending', attempts=o.attempts+1, first_attempt_at=coalesce(o.first_attempt_at, now()),
        next_attempt_at=now() + interval '5 minutes'
    FROM due, public.registrations r
    WHERE o.id=due.id AND r.id=o.registration_id
    RETURNING o.id, r.id AS "registrationId", o.attempts, due.maybe_sent AS "maybeSent", r.name, r.email, r.category,
      r.reference_code AS "referenceCode", r.created_at AS "createdAt"`, [only, room]);
  return result.rows[0] as Due | undefined;
});

/**
 * The next person to remind, after asking Razorpay about them. Someone who has paid, or could not pay now, gets no
 * email; a new attempt to register can queue it again. An unclear payment makes only that person wait. 'later': nobody
 * can be asked about or can pay now, or the time is up, so the rest waits for another run.
 */
async function claimUnfinished(pool: Pool, only: string | null, until: number): Promise<Due | 'later' | undefined> {
  while (Date.now() < until) {
    const due = await claim(pool, only);
    if (!due) return undefined;
    const found = await transaction(pool, client => checkUnfinished(client, due.registrationId))
      // A payment that does not fit its order is a question about one person. Anything else is an outage.
      .catch(error => error instanceof PaymentError && error.status === 409 ? 'unclear' as const : 'closed' as const);
    const late = Date.now() >= until;
    if (found === 'unfinished' && !late) return due;
    if ((found === 'settled' || found === 'unpayable') && !due.maybeSent) {
      await pool.query('DELETE FROM ispae_2027.email_outbox WHERE id=$1', [due.id]);
    } else {
      await pool.query(`
        UPDATE ispae_2027.email_outbox SET status=CASE WHEN $2 THEN 'sending' ELSE 'queued' END, attempts=attempts-1,
          first_attempt_at=CASE WHEN $2 THEN first_attempt_at END, next_attempt_at=now() + interval '30 minutes' WHERE id=$1`,
        [due.id, due.maybeSent]);
    }
    if (found === 'closed') return 'later';
  }
  return 'later';
}

/**
 * Abstract emails a day. PROVISIONAL, for the present Resend plan of 100 a day. Raise both with a larger plan.
 * Counted over 23 hours: the daily runs start up to an hour early or late, and must not find
 * yesterday's emails still counted.
 */
export const ABSTRACT_DAILY_LIMIT = 60;
/** Abstract emails, payment receipts, passes and "finish" emails share this limit. */
export const SHARED_DAILY_LIMIT = 80;

// The shares of SHARED_DAILY_LIMIT in 24 hours (developer decision, 2027-01-01): 20 decisions (RESERVED_FOR_DECISIONS),
// 20 payment receipts, 20 sign-in links for paid people, 10 for everyone else and 10 "finish" emails. Passes, other
// abstract emails and decisions beyond their 20 have no share. They take places that are not kept, and wait otherwise.

/** Kept for receipts, the only email to someone who has paid, while the delegate page is open. Receipts may go beyond it. */
const RECEIPT_SHARE = 20;
/** Most sign-in emails for paid people. These places are kept for them while the delegate page is open. */
export const PAID_SIGN_IN_DAILY_LIMIT = 20;
/** Most sign-in emails for everyone else. Anyone can make up a registration, and must not use up the places above. */
export const UNPAID_SIGN_IN_DAILY_LIMIT = 10;
/** Most "Finish your registration" emails, for the same reason. The rest wait for the next run. */
export const FINISH_DAILY_LIMIT = 10;

type Usage = Awaited<ReturnType<typeof emailQuotaUse>>;
const keptForReceipts = (usage: Usage) => Math.max(0, RECEIPT_SHARE - usage.receipts);
const keptForPaidSignIns = (usage: Usage) => Math.max(0, PAID_SIGN_IN_DAILY_LIMIT - usage.signIns.paid);
/** What "finish" and abstract emails leave free besides the places of decisions. Nothing more while the page is off. For passes see roomForPass(). */
const keptWhileOpen = (usage: Usage) => delegateDashboardOpen() ? keptForReceipts(usage) + keptForPaidSignIns(usage) : 0;
/**
 * About the most abstract emails that can go out in a day, for the coordinators. On a busy day other emails leave fewer
 * places. Notices of a new passkey can go a little beyond it while the page is open.
 */
const mostAbstractEmails = () => delegateDashboardOpen()
  ? Math.min(ABSTRACT_DAILY_LIMIT, SHARED_DAILY_LIMIT - RECEIPT_SHARE - PAID_SIGN_IN_DAILY_LIMIT) : ABSTRACT_DAILY_LIMIT;

/**
 * Passes a day, counted over 23 hours like the abstract emails. A receipt that finds no place within 23 hours is never sent, while a pass can wait for days, so
 * passes must leave places for the receipts still to come. Raise it with a larger plan.
 */
export const PASS_DAILY_LIMIT = 20;
/**
 * Places of both limits that only decisions, withdrawals and presenter reminders may use. Anyone can submit, so
 * receipts alone could fill a day. The notice of a new passkey may use them too: it is a warning.
 */
export const RESERVED_FOR_DECISIONS = 20;

/** An email with a step `h` that the reserved places are for. For queries on `email_outbox o`. */
const isDecision = `(o.kind='abstract_reminder' OR o.kind='abstract_author' AND h.event IN ('accepted', 'returned', 'rejected', 'withdrawn'))`;

/** Steps that the author hears of. */
const authorEvents = "'submitted', 'resubmitted', 'accepted', 'returned', 'rejected', 'withdrawn'";

/** Abstract `a` is accepted, its presenter has no on-time payment, and there is still time. */
const needsReminder = () => `(a.status LIKE 'Accepted%' AND NOT ${presenterPaidOnTime}
  AND to_timestamp(${Date.now() / 1000}) <= ${effectivePresenterDeadline})`;

export async function lockEmailQuota(client: PoolClient) {
  await client.query('SELECT pg_advisory_xact_lock(2027, 1)');
}

/** Passes and receipts count too. Include attempts whose provider reply is unknown. "Finish" emails that only wait take no place from a receipt. */
export async function emailQuotaUse(client: PoolClient) {
  let receiptCount = 0;
  const { rows: [usage] } = await client.query<{ abstracts: number; finish: number; everything: number }>(`
    SELECT count(*) FILTER (WHERE kind <> 'registration_received' AND used_at > now() - interval '23 hours')::int AS abstracts,
      count(*) FILTER (WHERE kind='registration_received' AND used_at > now() - interval '24 hours')::int AS finish,
      count(*) FILTER (WHERE used_at > now() - interval '24 hours')::int AS everything
    FROM (SELECT kind, greatest(first_attempt_at, sent_at) AS used_at FROM ispae_2027.email_outbox) all_emails`);
  // Registration-only databases can run the email queue before installing payments, and payments before passes.
  const { rows: [table] } = await client.query<{ payments: boolean; passes: boolean }>(
    "SELECT to_regclass('payment_transactions') IS NOT NULL AS payments, to_regclass('ispae_2027.delegate_passes') IS NOT NULL AS passes");
  const passes = table.passes ? await passesToday(client) : { day: 0, limit: 0 };
  usage.everything += passes.day;
  if (table.payments) {
    const { rows: [receipts] } = await client.query<{ count: number }>(`
      SELECT count(*)::int FROM payment_transactions p
      WHERE greatest((to_jsonb(p)->>'receipt_sent_at')::timestamptz,
        (to_jsonb(p)->>'receipt_first_attempt_at')::timestamptz,
        CASE WHEN (to_jsonb(p)->>'receipt_attempts')::int>0 THEN p.captured_at END) > now() - interval '24 hours'`);
    receiptCount = receipts.count;
  }
  const signIns = await signInEmailsToday(client);
  return { ...usage, everything: usage.everything + receiptCount + signIns.paid + signIns.unpaid, receipts: receiptCount, signIns, passes: passes.limit };
}

/**
 * `day`: for the shared limit. `limit`: for their own, over 23 hours, because a daily run can start a little early.
 * If they cannot be counted, a full day's passes: a fault with passes must not stop a receipt.
 */
async function passesToday(client: PoolClient) {
  await client.query('SAVEPOINT pass_count');
  let count = { day: PASS_DAILY_LIMIT, limit: PASS_DAILY_LIMIT };
  try {
    const { rows: [{ previous }] } = await client.query<{ previous: string }>("SELECT current_setting('lock_timeout') AS previous");
    await client.query("SELECT set_config('lock_timeout', '500ms', true)");
    const { rows: [passes] } = await client.query<{ day: number; limit: number }>(`
      SELECT count(*)::int AS day, count(*) FILTER (WHERE used_at > now() - interval '23 hours')::int AS limit
      FROM (SELECT greatest(email_first_attempt_at, email_sent_at) AS used_at FROM ispae_2027.delegate_passes) passes
      WHERE used_at > now() - interval '24 hours'`);
    await client.query("SELECT set_config('lock_timeout', $1, true)", [previous]);
    count = passes;
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT pass_count');
    console.error('The pass emails of today could not be counted.');
  }
  await client.query('RELEASE SAVEPOINT pass_count');
  return count;
}

/**
 * Whether one more pass may go out. Call under lockEmailQuota(). A pass can wait, so while the delegate page is open it
 * leaves every kept place free. `waitingReceipts` are part of the places kept for receipts, unless there are more of them.
 */
export async function roomForPass(client: PoolClient, waitingReceipts: number) {
  const usage = await emailQuotaUse(client);
  const kept = delegateDashboardOpen() ? Math.max(keptForReceipts(usage), waitingReceipts) + keptForPaidSignIns(usage) : waitingReceipts;
  return usage.passes < PASS_DAILY_LIMIT && usage.everything + await remainingDecisionReserve(client) + kept < SHARED_DAILY_LIMIT;
}

/** What an abstract or account email is about. For queries on `email_outbox o`. */
/** Called under the shared quota lock. Earlier installations have no presenter queue. */
export async function remainingDecisionReserve(client: PoolClient) {
  const { rows: [schema] } = await client.query(
    "SELECT to_regclass('ispae_2027.abstract_history') IS NOT NULL AND EXISTS (SELECT FROM information_schema.columns WHERE table_schema='ispae_2027' AND table_name='email_outbox' AND column_name='history_id') AS present");
  if (!schema.present) return 0;
  const { rows: [used] } = await client.query(`
    SELECT count(*)::int AS decisions FROM ispae_2027.email_outbox o
    LEFT JOIN ispae_2027.abstract_history h ON h.id=o.history_id
    WHERE ${isDecision} AND greatest(o.first_attempt_at,o.sent_at) > now() - interval '24 hours'`);
  return Math.max(0, RESERVED_FOR_DECISIONS - used.decisions);
}

const subject = `LEFT JOIN ispae_2027.abstract_history h ON h.id=o.history_id
  LEFT JOIN ispae_2027.abstracts a ON a.id=coalesce(h.abstract_id, o.abstract_id)
  LEFT JOIN ispae_2027.account_events e ON e.id=o.account_event_id
  LEFT JOIN ispae_2027.reviewers r ON r.id=o.reviewer_id`;

/**
 * The step `h` still holds: nothing came after it but a presenter or a later date for one, which change no decision, or a
 * withdrawal that was taken back. The withdrawal itself no longer holds once the abstract is restored.
 */
const stillHolds = `NOT EXISTS (SELECT 1 FROM ispae_2027.abstract_history newer
  WHERE newer.abstract_id=h.abstract_id AND newer.version > h.version AND newer.event NOT IN ('presenter', 'extended')
    AND (h.event='withdrawn' OR newer.event<>'restored' AND NOT (newer.event='withdrawn' AND EXISTS (
      SELECT 1 FROM ispae_2027.abstract_history back WHERE back.abstract_id=h.abstract_id AND back.version > newer.version AND back.event='restored'))))`;

/**
 * Whether an email still says something true. Every change raises the version, so for staff only the present version
 * counts, and for a decision the last one. The receipt of a submission and the notice of a new passkey stay true.
 */
const upToDate = () => `CASE o.kind
  WHEN 'abstract_author' THEN h.event IN ('submitted', 'resubmitted') OR ${stillHolds}
  WHEN 'abstract_reminder' THEN ${needsReminder()} AND NOT EXISTS (
    SELECT 1 FROM ispae_2027.email_outbox newer WHERE newer.abstract_id=o.abstract_id AND newer.remind_on > o.remind_on)
  WHEN 'abstract_faculty' THEN r.active AND r.role='faculty' AND a.assignee_id=r.id AND h.version=a.version
  WHEN 'abstract_coordinator' THEN r.active AND r.role='coordinator' AND h.version=a.version
  WHEN 'account_enrolled' THEN true
  ELSE r.active AND r.invite_until > now() AND NOT EXISTS (
    SELECT 1 FROM ispae_2027.account_events newer WHERE newer.reviewer_id=e.reviewer_id AND newer.id > e.id) END`;

interface DueAbstract extends AbstractNews {
  id: string;
  attempts: number;
  maybeSent: boolean;
  resends: number;
  email: string;
  origin: string | null;
  recipientActive: boolean;
  recipientRole: string | null;
  /** Together with the kind and address, the same for every attempt and for nothing else. */
  about: string;
  upToDate: boolean;
}

/**
 * As claim(), for abstract emails, in one order for every run: a new passkey (a security notice), decisions,
 * presenter reminders, receipts, invitations, faculty, coordinators, and the oldest first. Within the daily limits.
 * 'busy': another email is on its way, or went out less than `pauseMs` ago. Abstract emails go one at a time,
 * whichever run sends them, and leave room in the provider's limit per second for the other emails.
 */
async function claimAbstract(pool: Pool, pauseMs: number): Promise<DueAbstract | 'busy' | undefined> {
  return transaction(pool, async client => {
    await lockEmailQuota(client);
    // due_at is five minutes after the claim, until the email is due again.
    const busy = await client.query(`
      SELECT 1 FROM ispae_2027.email_outbox lane
      WHERE lane.kind <> 'registration_received'
        AND ((lane.status='sending' AND lane.due_at - interval '5 minutes' > now() - interval '15 seconds')
          OR (lane.status='sent' AND lane.sent_at > now() - $1 * interval '1 millisecond'))
        AND EXISTS (SELECT 1 FROM ispae_2027.email_outbox
          WHERE kind <> 'registration_received' AND status IN ('queued', 'sending') AND due_at <= now()) LIMIT 1`, [pauseMs]);
    if (busy.rowCount) return 'busy';
    const usage = await emailQuotaUse(client);
    const claimed = await client.query<{ id: string; maybeSent: boolean }>(`
      WITH used AS (
        SELECT count(*) FILTER (WHERE kind <> 'registration_received' AND used_at > now() - interval '23 hours') AS abstracts,
          count(*) FILTER (WHERE kind <> 'registration_received' AND NOT decision AND used_at > now() - interval '23 hours') AS others,
          count(*) FILTER (WHERE decision AND used_at > now() - interval '24 hours') AS decisions,
          $4::int AS everything
        FROM (SELECT o.kind, o.status, greatest(o.first_attempt_at, o.sent_at) AS used_at, ${isDecision} AS decision
          FROM ispae_2027.email_outbox o LEFT JOIN ispae_2027.abstract_history h ON h.id=o.history_id) all_emails
      ), due AS (
        SELECT o.id, o.first_attempt_at IS NOT NULL AS maybe_sent
        FROM used CROSS JOIN ispae_2027.email_outbox o LEFT JOIN ispae_2027.abstract_history h ON h.id=o.history_id
        WHERE o.kind <> 'registration_received' AND o.status IN ('queued', 'sending') AND o.due_at <= now()
          -- Another server may use this database for another site address. Its staff emails wait for it.
          AND NOT EXISTS (SELECT 1 FROM ispae_2027.reviewers r WHERE r.id=o.reviewer_id AND r.origin IS DISTINCT FROM $5)
          -- An email that may have been sent is already counted.
          AND (o.first_attempt_at IS NOT NULL OR used.abstracts < $1 AND used.everything < $2
            -- The others leave the reserved places free, in both limits.
            AND (o.kind='account_enrolled'
              OR ${isDecision} AND (used.decisions < $3::int OR used.everything + $6::int < $2)
              OR NOT ${isDecision} AND used.others < $1 - $3::int AND used.everything + greatest(0, $3::int - used.decisions) + $6::int < $2))
        -- Emails tried before come last here too.
        ORDER BY o.attempts > 0, CASE WHEN o.kind='account_enrolled' THEN 0 WHEN o.kind='abstract_reminder' THEN 2 WHEN ${isDecision} THEN 1
          ELSE 2 + array_position(ARRAY['abstract_author', 'account_invited', 'abstract_faculty', 'abstract_coordinator'], o.kind) END, o.id
        LIMIT 1 FOR UPDATE OF o SKIP LOCKED
      )
      UPDATE ispae_2027.email_outbox o
      SET status='sending', attempts=o.attempts+1, first_attempt_at=coalesce(o.first_attempt_at, now()),
          next_attempt_at=now() + interval '5 minutes'
      FROM due WHERE o.id=due.id RETURNING o.id, due.maybe_sent AS "maybeSent"`,
      [ABSTRACT_DAILY_LIMIT, SHARED_DAILY_LIMIT, RESERVED_FOR_DECISIONS, usage.everything, process.env.ISPAE_ORIGIN || '',
        keptWhileOpen(usage)]);
    if (!claimed.rowCount) return undefined;
    const { id, maybeSent } = claimed.rows[0];
    // A restore waits for this, or this waits for the restore. Otherwise it could miss an email that is set aside below.
    await client.query(`SELECT 1 FROM ispae_2027.abstracts WHERE id=(SELECT coalesce(o.abstract_id, h.abstract_id)
      FROM ispae_2027.email_outbox o LEFT JOIN ispae_2027.abstract_history h ON h.id=o.history_id WHERE o.id=$1) FOR SHARE`, [id]);
    const details = await client.query<Omit<DueAbstract, 'maybeSent'>>(`
      SELECT o.id, o.attempts, o.resends, o.kind, a.id AS number, h.event, h.status, coalesce(r.email, a.email) AS email,
        r.origin, r.active AS "recipientActive", r.role AS "recipientRole",
        ${presenterPaidOnTime} AS paid, (${presenterPaid} AND NOT ${presenterPaidOnTime}) AS "paidLate",
        a.registration_id IS NOT NULL AS linked, a.present_by AS "presentBy",
        coalesce(a.code_hash || ' ' || h.version, a.code_hash || ' reminder ' || o.remind_on, e.id || ' ' || extract(epoch FROM e.created_at)) AS about,
        ${upToDate()} AS "upToDate"
      FROM ispae_2027.email_outbox o ${subject} WHERE o.id=$1`, [id]);
    const current = details.rows[0].upToDate && currentStaffRecipient(details.rows[0].kind, details.rows[0].recipientActive,
      details.rows[0].recipientRole, details.rows[0].origin, process.env.ISPAE_ORIGIN || '');
    if (!current) {
      await client.query(`
        UPDATE ispae_2027.email_outbox SET status='dropped', last_error=NULL,
          first_attempt_at=CASE WHEN $2 THEN first_attempt_at END WHERE id=$1`, [id, maybeSent]);
    }
    return { ...details.rows[0], upToDate: current, maybeSent };
  });
}

/** True for the errors of a database without abstract-emails.sql. Registration emails must still go out there. */
const notMigrated = (error: unknown) => ['42703', '42P01'].includes(String((error as { code?: unknown })?.code));

/** As the first step of deliver(), for abstract emails. False: this database has no abstract emails. */
async function setAsideUnclearAbstracts(pool: Pool) {
  try {
    await pool.query(`
      UPDATE ispae_2027.email_outbox SET status='check', last_error=coalesce(last_error, 'no answer')
      WHERE kind <> 'registration_received' AND status='sending' AND due_at <= now()
        AND first_attempt_at < now() - interval '23 hours'`);
    return true;
  } catch (error) {
    if (notMigrated(error)) return false;
    throw error;
  }
}

const digest = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 32);

/** Staff notices stay on the origin to which the active staff account belongs. */
export function currentStaffRecipient(kind: string, active: boolean, role: string | null, origin: string | null, site: string) {
  if (!['abstract_faculty', 'abstract_coordinator', 'account_invited', 'account_enrolled'].includes(kind)) return true;
  const roleMatches = kind === 'abstract_faculty' ? role === 'faculty'
    : kind === 'abstract_coordinator' ? role === 'coordinator' : role === 'faculty' || role === 'coordinator';
  return Boolean(site) && active && roleMatches && origin === site;
}
const isStaffNotice = (kind: string) => ['abstract_faculty', 'abstract_coordinator', 'account_invited', 'account_enrolled'].includes(kind);
async function staffNoticeIsCurrent(pool: Pool, id: string, site: string) {
  const result = await pool.query<{ kind: string; active: boolean; role: string | null; origin: string | null }>(`
    SELECT o.kind, r.active, r.role, r.origin FROM ispae_2027.email_outbox o
    LEFT JOIN ispae_2027.reviewers r ON r.id=o.reviewer_id WHERE o.id=$1`, [id]);
  const recipient = result.rows[0];
  return Boolean(recipient && currentStaffRecipient(recipient.kind, recipient.active, recipient.role, recipient.origin, site));
}

interface Ready {
  id: string;
  attempts: number;
  maybeSent: boolean;
  to: string;
  message: EmailMessage;
  key: string;
  staffNotice: boolean;
}

interface Run {
  only: string | null;
  abstractsOnly: boolean;
  abstracts: boolean;
  /** Turned off for the rest of the run when Razorpay could not be asked, or nobody can pay. */
  finish: boolean;
  until: number;
  pauseMs: number;
}

/** The next email to send. "Finish" emails go first, so abstract emails never hold them up. */
async function next(pool: Pool, settings: EmailSettings, run: Run): Promise<Ready | 'busy' | undefined> {
  const { only, abstractsOnly, abstracts, pauseMs } = run;
  const canReply = Boolean(settings.replyTo);
  const registration = abstractsOnly || !run.finish ? undefined : await claimUnfinished(pool, only, run.until);
  if (registration === 'later') run.finish = false;
  else if (registration) {
    return {
      ...registration, to: registration.email, staffNotice: false,
      message: finishRegistration(registration, settings.site, canReply),
      // Made from the reference, not the row number, which starts again if the table is recreated. The same key as the
      // earlier "received" email: if one of those may have gone out, the provider refuses this one as a second email.
      key: 'ispae-2027-received-' + digest(registration.referenceCode),
    };
  }
  while (abstracts && Date.now() < run.until) { // Asking Razorpay above can use up the time.
    const due = await claimAbstract(pool, pauseMs);
    if (due === undefined) return undefined;
    if (due === 'busy') return 'busy';
    if (due.upToDate && currentStaffRecipient(due.kind, due.recipientActive, due.recipientRole, due.origin, process.env.ISPAE_ORIGIN || '')) { // If not, it has been set aside, and the next one is taken.
      return {
        ...due, to: due.email, staffNotice: isStaffNotice(due.kind),
        message: abstractEmail(due, settings.site, due.origin ?? settings.site, canReply),
        // A resend by a coordinator is meant to go out, so it gets a key of its own.
        key: 'ispae-2027-abstract-' + digest([due.about, due.kind, due.email, due.resends].join(' ')),
      };
    }
  }
  return undefined;
}

const MAX_ATTEMPTS = 6;
/** One refusal can be a bad address. This many in a row suggest a wrong setting, so the run stops. */
const MAX_REFUSALS = 3;

/**
 * How long a run takes new emails. The last one can need 11 seconds more, and a standalone server stops within 40
 * seconds (SHUTDOWN_LIMIT_MS in index.ts).
 */
export const runLimit = () => process.env.VERCEL ? 35000 : 25000;

/**
 * Send the emails that are due, only one "finish" email, or only abstract emails. Returns how many were sent.
 * Abstract emails wait while the abstract portal is closed.
 * Nothing is given up on in one run: a refused email goes to the back and is tried again in later runs.
 * An email whose earlier attempt had no clear answer is tried again only while the provider still
 * recognises the repeat (24 hours). After that it waits as 'check' for a person.
 */
export async function deliver(pool: Pool, settings: EmailSettings, {
  only = null as string | null, abstractsOnly = false, forMs = runLimit(), pauseMs = 1000,
} = {}) {
  const until = Date.now() + forMs;
  let sent = 0;
  let refusals = 0;
  await pool.query(`
    UPDATE ispae_2027.email_outbox SET status='check', last_error=coalesce(last_error, 'no answer')
    WHERE status='sending' AND next_attempt_at <= now() AND first_attempt_at < now() - interval '23 hours'`);
  if (!abstractsOnly) await removeFinished(pool);
  const run: Run = { only, abstractsOnly, abstracts: false, finish: true, until, pauseMs };
  run.abstracts = !only && abstractPortalOpen() && await setAsideUnclearAbstracts(pool);
  while (Date.now() < until) {
    const email = await next(pool, settings, run);
    if (!email) break;
    if (email === 'busy') {
      await wait(50 + pauseMs / 4);
      continue;
    }
    if (email.staffNotice && !await staffNoticeIsCurrent(pool, email.id, process.env.ISPAE_ORIGIN || '')) {
      await pool.query("UPDATE ispae_2027.email_outbox SET status='dropped', last_error=NULL WHERE id=$1", [email.id]);
      continue;
    }
    let outcome = await send(settings, email.to, email.message, email.key);
    let maybeSent = email.maybeSent;
    if (outcome.result === 'unclear' || (outcome.result === 'refused' && outcome.reason.endsWith('rate_limit_exceeded'))) {
      if (outcome.result === 'unclear') maybeSent = true;
      await wait(pauseMs);
      if (email.staffNotice && !await staffNoticeIsCurrent(pool, email.id, process.env.ISPAE_ORIGIN || '')) {
        await pool.query("UPDATE ispae_2027.email_outbox SET status='dropped', last_error=NULL WHERE id=$1", [email.id]);
        continue;
      }
      outcome = await send(settings, email.to, email.message, email.key);
    }

    if (outcome.result === 'sent') {
      sent += 1;
      refusals = 0;
      await pool.query(`
        UPDATE ispae_2027.email_outbox SET status='sent', provider_id=$2, sent_at=now(), last_error=NULL WHERE id=$1`,
        [email.id, outcome.id]);
    } else if (outcome.result === 'refused' && !maybeSent) {
      const failed = !outcome.ours && email.attempts >= MAX_ATTEMPTS;
      await pool.query(`
        UPDATE ispae_2027.email_outbox
        SET status=$2, last_error=$3, first_attempt_at=NULL, next_attempt_at=now() + interval '30 minutes',
          attempts=attempts - $4::int -- A fault in our account does not count against the email.
        WHERE id=$1`,
        [email.id, failed ? 'failed' : 'queued', outcome.reason, outcome.ours ? 1 : 0]);
      refusals += 1;
      if (outcome.ours || refusals >= MAX_REFUSALS) break; // The next email would be refused for the same reason.
    } else {
      await pool.query('UPDATE ispae_2027.email_outbox SET status=$2, last_error=$3 WHERE id=$1',
        [email.id, outcome.result === 'mismatch' ? 'check' : 'sending', outcome.reason]);
      if (outcome.result === 'unclear') break; // The provider is in trouble. The other emails wait for the next run.
      if (outcome.result === 'refused') {
        refusals += 1;
        if (outcome.ours || refusals >= MAX_REFUSALS) break;
      }
    }
    if (only) break;
  }
  return sent;
}

/**
 * For the coordinators: abstract and account emails with trouble, and how many are waiting. Those out of
 * date are left out: they are never sent. A step whose emails could not be queued shows as `missing`.
 */
export async function abstractEmailOverview(pool: Pool): Promise<EmailOverview> {
  const on = Boolean(emailSettings());
  try {
    const problems = await pool.query<EmailProblem>(`
      SELECT * FROM (
        SELECT o.id, a.id AS number, coalesce(h.event, e.event, 'reminder') AS event, coalesce(nullif(r.name, ''), r.email, a.email) AS recipient,
          o.kind IN ('abstract_author', 'abstract_reminder') AS to_author, o.last_error AS reason, o.created_at,
          CASE WHEN o.status IN ('failed', 'check') THEN o.status ELSE 'retrying' END AS state
        FROM ispae_2027.email_outbox o ${subject}
        WHERE o.kind <> 'registration_received' AND ${upToDate()}
          AND (o.status IN ('failed', 'check') OR o.status IN ('queued', 'sending') AND o.last_error IS NOT NULL)
        UNION ALL
        SELECT h.id, a.id, h.event, NULL, false, NULL, h.created_at, 'missing'
        FROM ispae_2027.abstract_history h JOIN ispae_2027.abstracts a ON a.id=h.abstract_id
        -- Some steps email nobody, such as a new presenter.
        WHERE h.event <> 'imported' AND (h.event IN (${authorEvents}) OR h.status IN ('With faculty', 'Submitted'))
          AND (${stillHolds} OR h.event IN ('submitted', 'resubmitted'))
          AND NOT EXISTS (SELECT 1 FROM ispae_2027.email_outbox o WHERE o.history_id=h.id)
        UNION ALL
        SELECT e.id, NULL, e.event, coalesce(nullif(r.name, ''), r.email), false, NULL, e.created_at, 'missing'
        FROM ispae_2027.account_events e JOIN ispae_2027.reviewers r ON r.id=e.reviewer_id
        WHERE r.role='faculty' AND e.event IN ('invited', 'enrolled')
          AND NOT EXISTS (SELECT 1 FROM ispae_2027.account_events newer WHERE newer.reviewer_id=r.id AND newer.id > e.id)
          AND NOT EXISTS (SELECT 1 FROM ispae_2027.email_outbox o WHERE o.account_event_id=e.id)
      ) problem ORDER BY state='retrying', created_at DESC LIMIT 200`);
    const waiting = await pool.query<{ count: number; since: string | null }>(`
      SELECT count(*)::int AS count, min(o.created_at) AS since FROM ispae_2027.email_outbox o ${subject}
      WHERE o.kind <> 'registration_received' AND o.status IN ('queued', 'sending') AND o.last_error IS NULL AND ${upToDate()}`);
    return { on, limit: mostAbstractEmails(), reserved: RESERVED_FOR_DECISIONS, waiting: waiting.rows[0].count, since: waiting.rows[0].since, problems: problems.rows };
  } catch (error) {
    if (notMigrated(error)) return { on: false, limit: mostAbstractEmails(), reserved: RESERVED_FOR_DECISIONS, waiting: 0, since: null, problems: [] };
    throw error;
  }
}

/**
 * Send a refused email again, or an unclear one if the coordinator accepts a possible second copy.
 * The status check lets one of two clicks win. Never touches a registration email.
 */
export async function resendAbstractEmail(pool: Pool, coordinatorId: number, id: number, acceptSecondCopy: boolean) {
  const result = await pool.query(`
    UPDATE ispae_2027.email_outbox o
    SET status='queued', attempts=0, first_attempt_at=NULL, next_attempt_at=now(), last_error=NULL, resends=o.resends+1
    FROM ispae_2027.reviewers me
    WHERE me.id=$1 AND me.active AND me.role='coordinator' AND o.id=$2 AND o.kind <> 'registration_received'
      AND (o.status='failed' OR o.status='check' AND $3)`, [coordinatorId, id, acceptSecondCopy]);
  if (result.rowCount) sendAbstractEmails(pool);
  return Boolean(result.rowCount);
}

/** Queue the emails of a step that has none, by the number of its history row or account event. */
export async function queueMissingEmails(pool: Pool, coordinatorId: number, id: number, about: 'abstract' | 'account') {
  const queued = await transaction(pool, async client => {
    const me = await client.query("SELECT 1 FROM ispae_2027.reviewers WHERE id=$1 AND active AND role='coordinator' FOR SHARE", [coordinatorId]);
    if (!me.rowCount) return false;
    return about === 'abstract' ? queueAbstractEmails(client, String(id)) : queueAccountEmail(client, String(id));
  });
  if (queued) sendAbstractEmails(pool);
  return queued;
}

// ---------- Delegate sign-in emails ----------

/** Sign-in emails that went out, or may have, in the last 24 hours. None before database/delegates.sql. */
async function signInEmailsToday(client: PoolClient) {
  const { rows: [table] } = await client.query<{ present: boolean }>(
    "SELECT to_regclass('ispae_2027.delegate_links') IS NOT NULL AS present");
  if (!table.present) return { paid: 0, unpaid: 0 };
  const { rows: [links] } = await client.query<{ paid: number; unpaid: number }>(`
    SELECT count(*) FILTER (WHERE registered)::int AS paid, count(*) FILTER (WHERE NOT registered)::int AS unpaid
    FROM ispae_2027.delegate_links WHERE created_at > now() - interval '24 hours'`);
  return links;
}

/**
 * Whether the day still has room for sign-in emails, as far as visitors are told. Our own sign-in emails are left out:
 * otherwise this answer would change when a registered address used the last place, and so tell that it is registered.
 */
export async function signInsOpen(client: PoolClient) {
  const usage = await emailQuotaUse(client);
  return usage.everything - usage.signIns.paid - usage.signIns.unpaid
    + await remainingDecisionReserve(client) + keptForReceipts(usage) < SHARED_DAILY_LIMIT;
}

/**
 * Whether one more sign-in email may really go out, to someone who is registered or not. Call under lockEmailQuota() to
 * take a place. Never tell the visitor: the answer depends on the address.
 */
export async function roomForSignIn(client: PoolClient, registered: boolean) {
  const usage = await emailQuotaUse(client);
  const kept = await remainingDecisionReserve(client) + keptForReceipts(usage);
  return registered
    ? usage.signIns.paid < PAID_SIGN_IN_DAILY_LIMIT && usage.everything + kept < SHARED_DAILY_LIMIT
    : usage.signIns.unpaid < UNPAID_SIGN_IN_DAILY_LIMIT && usage.everything + kept + keptForPaidSignIns(usage) < SHARED_DAILY_LIMIT;
}

/** Sent at once, never queued: the link is only good for 15 minutes. False: certainly not sent. */
export async function sendSignInEmail(settings: EmailSettings, to: string, link: string) {
  const message = signInLink(link, settings.site, Boolean(settings.replyTo));
  const key = 'ispae-2027-sign-in-' + digest(link);
  const first = await send(settings, to, message, key);
  const again = first.result === 'unclear' || first.result === 'refused' && first.reason.endsWith('rate_limit_exceeded');
  if (!again) return first.result !== 'refused';
  await wait(1000);
  const second = await send(settings, to, message, key);
  return second.result !== 'refused' || first.result === 'unclear';
}
