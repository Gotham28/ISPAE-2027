import { createHash, randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import QRCode from 'qrcode';
import { EVENT_FACTS } from '../src/config/event.js';
import { LIVE_TEST } from '../src/config/registration.js';
import { emailQuotaUse, lockEmailQuota, PASS_DAILY_LIMIT, remainingDecisionReserve, send, SHARED_DAILY_LIMIT, transaction, type EmailSettings } from './email.js';
import { passEmail, registeredEmail } from './emailTemplates.js';
import { checkoutEnabled, paymentMode } from './razorpay.js';
import { registeredSql } from './registered.js';

// The QR pass of a registered person: one random code for each registration, made once and never changed. It says which
// registration it is, and nothing else. Whoever scans it must look up the payment status of that moment, because a
// copy still exists after a refund.

/** What the QR holds. Capitals, digits, '-' and ':' only, which gives a smaller QR. */
export const qrText = (code: string) => 'ISPAE27-PASS:' + code;

/** Black on white with the quiet margin of four squares, 740 pixels wide. The same code always gives the same picture. */
export const qrPicture = (code: string): Promise<Buffer> =>
  QRCode.toBuffer(qrText(code), { type: 'png', errorCorrectionLevel: 'Q', margin: 4, scale: 20 });

const ONE_DAY = 'Pediatricians and Physicians (1-day)';
/** The days a category is for. The one-day category is for the Sunday (src/data/landing.ts). */
export const passDates = (category: string) => category === ONE_DAY ? 'Sunday 17 October 2027 only' : EVENT_FACTS.meetingDates;

/**
 * The code of a registered person, made now if there is none. Undefined for everyone else, in test mode, and when
 * anything fails: a pass never stops a payment or a lookup. Call with the registration row locked.
 */
export async function issuePass(client: PoolClient, registrationId: string, live = paymentMode() === 'live'): Promise<string | undefined> {
  if (!live) return undefined;
  await client.query('SAVEPOINT pass');
  let code: string | undefined;
  try {
    const { rows: [{ previous }] } = await client.query<{ previous: string }>("SELECT current_setting('lock_timeout') AS previous");
    await client.query("SELECT set_config('lock_timeout', '500ms', true)");
    const saved = async () => (await client.query<{ code: string }>(`
      SELECT p.code FROM ispae_2027.delegate_passes p JOIN public.registrations r ON r.id=p.registration_id
      WHERE r.id=$1 AND ${registeredSql('r')}`, [registrationId])).rows[0]?.code;
    code = await saved();
    if (!code) {
      await client.query(`
        INSERT INTO ispae_2027.delegate_passes (registration_id, code)
        SELECT r.id, $2 FROM public.registrations r WHERE r.id=$1 AND ${registeredSql('r')}
        ON CONFLICT (registration_id) DO NOTHING`, [registrationId, randomBytes(16).toString('hex').toUpperCase()]);
      code = await saved();
    }
    await client.query("SELECT set_config('lock_timeout', $1, true)", [previous]);
  } catch {
    code = undefined;
    await client.query('ROLLBACK TO SAVEPOINT pass');
    console.error('A pass could not be made. Payments and lookups go on without it.');
  }
  await client.query('RELEASE SAVEPOINT pass');
  return code;
}

/** What the website shows under the person's own registration. */
export async function passFor(client: PoolClient, registration: { id: string; category: string }) {
  const code = await issuePass(client, registration.id);
  if (!code) return undefined;
  try {
    return { qr: 'data:image/png;base64,' + (await qrPicture(code)).toString('base64'), dates: passDates(registration.category) };
  } catch {
    console.error('The QR of a pass could not be drawn.');
    return undefined;
  }
}

/**
 * The switch. Empty: no pass is emailed. A moment with its time zone, such as 2027-01-10T09:00:00+05:30: everyone whose
 * first Razorpay payment came in from then on is emailed by itself. Anyone else only if the organisers ask for it.
 */
export function passEmailsFrom(value = process.env.PASS_EMAILS_FROM?.trim()): Date | null {
  if (!value) return null;
  const from = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?(Z|[+-]\d\d:\d\d)$/.test(value) ? new Date(value) : null;
  if (from && !Number.isNaN(from.getTime())) return from;
  console.error('PASS_EMAILS_FROM is not a date with a time and a time zone, so no pass is emailed.');
  return null;
}

/**
 * Registration `r` paid online since the switch ($1), and was not added by the organisers. A payment that was sent back in
 * full does not count: someone who pays again after that is as new.
 */
const automatic = `(${registeredSql('r')} AND r.manual_payment_confirmed_at IS NULL AND (
  SELECT min(t.captured_at) FROM public.payment_orders o JOIN public.payment_transactions t ON t.order_id=o.id
  WHERE o.registration_id=r.id AND o.mode='live' AND t.status <> 'refunded') >= $1)`;
/** Pass `p` of registration `r` may be emailed: the organisers asked for it, or it goes by itself. */
const wanted = `(${registeredSql('r')} AND (p.email_requested_at IS NOT NULL OR ${automatic}))`;

/**
 * Receipts that have not been tried yet keep their places in the daily limit: they expire after 23 hours, passes do not.
 * While receipts are switched off they keep none.
 */
async function waitingReceipts(client: PoolClient) {
  if (process.env.PAYMENT_EMAILS_ENABLED !== 'true') return 0;
  const { rows: [receipts] } = await client.query<{ count: number }>(`
    SELECT count(*)::int FROM public.payment_transactions t JOIN public.payment_orders o ON o.id=t.order_id
    WHERE o.mode='live' AND t.status='captured' AND t.receipt_sent_at IS NULL AND t.receipt_attempts=0
      AND t.captured_at > now() - interval '23 hours'`);
  return receipts.count;
}

interface DuePass {
  id: string;
  code: string;
  email: string;
  category: string;
  /** Asked for by the organisers: the email that also says "You are registered" and gives the reference. */
  asked: boolean;
  reference: string;
  added: boolean;
  attempts: number;
  resends: number;
  /** An earlier attempt had no clear answer, so the email may have been sent already. */
  maybeSent: boolean;
}

/** Give up after two seconds if something holds the passes, so that waiting for them never uses up the connections. */
const patient = (client: PoolClient) => client.query("SET LOCAL lock_timeout = '2s'");
const change = <Row extends QueryResultRow>(pool: Pool, sql: string, values: unknown[] = []) => transaction(pool, async client => {
  await patient(client);
  return client.query<Row>(sql, values);
});

/** Take the next pass to email, so that no other request can take it at the same time. Within the shared daily limit. */
const claimPass = (pool: Pool, from: Date) => transaction(pool, async client => {
  await lockEmailQuota(client);
  const usage = await emailQuotaUse(client);
  const used = usage.everything + await remainingDecisionReserve(client) + await waitingReceipts(client);
  await patient(client);
  const { rows } = await client.query<DuePass>(`
    WITH due AS (
      SELECT p.registration_id, p.email_first_attempt_at IS NOT NULL AS maybe_sent
      FROM ispae_2027.delegate_passes p JOIN public.registrations r ON r.id=p.registration_id
      WHERE p.email_status IN ('waiting', 'sending') AND p.email_next_attempt_at <= now() AND ${wanted}
        -- An email that may have been sent is already counted.
        AND ($2 OR p.email_first_attempt_at IS NOT NULL)
      -- Someone who has just paid goes before a catch-up.
      ORDER BY p.email_attempts > 0, p.email_requested_at IS NOT NULL, p.created_at, p.registration_id LIMIT 1 FOR UPDATE OF p SKIP LOCKED
    )
    UPDATE ispae_2027.delegate_passes p
    SET email_status='sending', email_attempts=p.email_attempts+1, email_first_attempt_at=coalesce(p.email_first_attempt_at, now()),
      email_next_attempt_at=now() + interval '5 minutes'
    FROM due, public.registrations r WHERE p.registration_id=due.registration_id AND r.id=p.registration_id
    RETURNING r.id, p.code, r.email, r.category, p.email_requested_at IS NOT NULL AS asked, r.reference_code AS reference,
      r.manual_payment_confirmed_at IS NOT NULL AS added, p.email_attempts AS attempts, p.email_resends AS resends, due.maybe_sent AS "maybeSent"`,
  [from, used < SHARED_DAILY_LIMIT && usage.passes < PASS_DAILY_LIMIT]);
  return rows[0] as DuePass | undefined;
});

const MAX_ATTEMPTS = 6;
/** One refusal can be a bad address. This many in a row suggest a wrong setting, so the run stops. */
const MAX_REFUSALS = 3;

/** Passes that could not be made at the payment, for example because the table was locked. Without one, no email would go. */
async function issueMissing(pool: Pool, from: Date, until: number) {
  const { rows } = await change<{ id: string }>(pool, `
    SELECT r.id FROM public.registrations r
    WHERE ${automatic} AND NOT EXISTS (SELECT 1 FROM ispae_2027.delegate_passes p WHERE p.registration_id=r.id) ORDER BY r.id LIMIT 50`, [from]);
  for (const { id } of rows) {
    if (Date.now() >= until) break;
    await transaction(pool, async client => {
      // Someone who is paying or looking now gets the pass there, or in the next run.
      const { rowCount } = await client.query('SELECT 1 FROM public.registrations WHERE id=$1 FOR UPDATE SKIP LOCKED', [id]);
      if (rowCount) await issuePass(client, id);
    });
  }
}

/** What goes to one person. The reference is read now, never kept with the pass. */
async function write(due: DuePass, settings: EmailSettings) {
  const pass = { qr: await qrPicture(due.code), category: due.category, dates: passDates(due.category) };
  return due.asked
    ? registeredEmail({ ...pass, referenceCode: due.reference, added: due.added }, settings.site, Boolean(settings.replyTo))
    : passEmail(pass, settings.site, Boolean(settings.replyTo));
}

/**
 * Email the passes that are due, by the rules of deliver() in email.ts: once each, a refused one again in later runs, and
 * one without a clear answer again only while the provider recognises the repeat. After that a person decides ('check').
 * Returns how many were sent.
 */
export async function deliverPasses(pool: Pool, settings: EmailSettings, { forMs = 15000, pauseMs = 1000, gapMs = 250 } = {}) {
  const from = passEmailsFrom();
  if (!from || paymentMode() !== 'live' || !checkoutEnabled()) return 0;
  const { rows: [table] } = await pool.query<{ present: boolean }>("SELECT to_regclass('ispae_2027.delegate_passes') IS NOT NULL AS present");
  if (!table.present) return 0;
  const until = Date.now() + forMs;
  let sent = 0;
  let refusals = 0;
  await change(pool, `
    UPDATE ispae_2027.delegate_passes SET email_status='check', email_error=coalesce(email_error, 'no answer')
    WHERE email_status='sending' AND email_next_attempt_at <= now() AND email_first_attempt_at < now() - interval '23 hours'`);
  // A full refund ends what the organisers asked for. Should the person register again, they ask again.
  await change(pool, `
    UPDATE ispae_2027.delegate_passes p SET email_requested_at=NULL FROM public.registrations r
    WHERE r.id=p.registration_id AND p.email_status='waiting' AND p.email_requested_at IS NOT NULL AND NOT ${registeredSql('r')}`);
  await issueMissing(pool, from, Date.now() + forMs / 2);
  while (Date.now() < until) {
    const due = await claimPass(pool, from);
    if (!due) break;
    let { maybeSent } = due;
    let outcome: Awaited<ReturnType<typeof send>>;
    try {
      const message = await write(due, settings);
      // The same for every attempt at this email. Another copy, or the other wording, gets a key of its own.
      const key = 'ispae-2027-pass-' + createHash('sha256').update(due.code + ' ' + due.resends + (due.asked ? ' asked' : '')).digest('hex').slice(0, 32);
      outcome = await send(settings, due.email, message, key);
      if (outcome.result === 'unclear' || outcome.result === 'refused' && outcome.reason.endsWith('rate_limit_exceeded')) {
        if (outcome.result === 'unclear') maybeSent = true;
        await wait(pauseMs);
        outcome = await send(settings, due.email, message, key);
      }
    } catch {
      outcome = { result: 'refused', reason: 'no picture', ours: true };
    }
    if (outcome.result === 'sent') {
      sent += 1;
      refusals = 0;
      await change(pool, `
        UPDATE ispae_2027.delegate_passes SET email_status='sent', email_provider_id=$2, email_sent_at=now(), email_error=NULL
        WHERE registration_id=$1`, [due.id, outcome.id]);
      await wait(gapMs); // Leaves room in the provider's limit per second for a receipt.
    } else if (outcome.result === 'refused') {
      // Certainly not sent, unless an earlier attempt was. A fault in our account does not count against the email.
      const status = maybeSent ? 'sending' : !outcome.ours && due.attempts >= MAX_ATTEMPTS ? 'failed' : 'waiting';
      await change(pool, `
        UPDATE ispae_2027.delegate_passes SET email_status=$2, email_error=$3, email_attempts=email_attempts - $4::int,
          email_first_attempt_at=CASE WHEN $2='sending' THEN email_first_attempt_at END, email_next_attempt_at=now() + interval '30 minutes'
        WHERE registration_id=$1`, [due.id, status, outcome.reason, outcome.ours && !maybeSent ? 1 : 0]);
      refusals += 1;
      if (outcome.ours || refusals >= MAX_REFUSALS) break;
    } else {
      await change(pool, 'UPDATE ispae_2027.delegate_passes SET email_status=$2, email_error=$3 WHERE registration_id=$1',
        [due.id, outcome.result === 'mismatch' ? 'check' : 'sending', outcome.reason]);
      if (outcome.result === 'unclear') break; // The provider is in trouble. The others wait for the next run.
    }
  }
  return sent;
}

/** The reference opens the registration on the website (paymentReference in paymentPolicy.ts). Some imported ones were short. */
const opens = "r.reference_code ~ '^ISPAE27-[0-9A-F]{24}$'";

export interface PassRequest {
  id: string;
  category: string;
  registered: boolean;
  added: boolean;
  /** Their reference opens the registration. The email says so, so without that they get none. */
  opens: boolean;
  /** Null: no pass yet. */
  email: string | null;
  asked: boolean;
}

/** For the organisers' command: whoever has exactly this email address or reference. */
export async function findPassRequest(db: Pool | PoolClient, who: string) {
  const { rows } = await db.query<PassRequest>(`
    SELECT r.id, r.category, ${registeredSql('r')} AS registered, r.manual_payment_confirmed_at IS NOT NULL AS added, ${opens} AS opens,
      p.email_status AS email, p.email_requested_at IS NOT NULL AS asked
    FROM public.registrations r LEFT JOIN ispae_2027.delegate_passes p ON p.registration_id=r.id
    WHERE lower(r.email)=lower($1) OR r.reference_code=upper($1) ORDER BY r.id`, [who]);
  return rows;
}

/**
 * The organisers ask for this person's email: "You are registered", with the reference and the QR. The next run sends it
 * while PASS_EMAILS_FROM is set. `again`: also if a pass email was sent, or may have been. Always the same QR, and always
 * these words, also after the shorter automatic email. False: nothing to send.
 */
export const requestPassEmail = (pool: Pool, registrationId: string, again: boolean) => transaction(pool, async client => {
  const { rowCount: found } = await client.query(`SELECT 1 FROM public.registrations r WHERE r.id=$1 AND ${opens} FOR UPDATE`, [registrationId]);
  if (!found || !await issuePass(client, registrationId, true)) return false;
  const { rowCount } = await client.query(`
    UPDATE ispae_2027.delegate_passes SET email_requested_at=now(), email_attempts=0, email_first_attempt_at=NULL, email_next_attempt_at=now(),
      email_error=NULL, email_resends=email_resends + (email_status IN ('sent', 'check'))::int, email_status='waiting'
    WHERE registration_id=$1 AND (email_status IN ('waiting', 'failed') OR $2 AND email_status IN ('sent', 'check'))`, [registrationId, again]);
  return Boolean(rowCount);
});

/** Registration `r` with pass `p`, if any, has had no pass email and none is on its way. */
const missed = `(${registeredSql('r')} AND ${opens} AND (p.registration_id IS NULL OR p.email_status='waiting' AND p.email_requested_at IS NULL))`;

/** How many people are in each group, for the organisers' catch-up. No names. */
export async function catchUpGroups(db: Pool | PoolClient) {
  const { rows } = await db.query<{ gets: boolean; people: string; count: number }>(`
    SELECT gets, people, count(*)::int FROM (
      SELECT ${missed} AS gets, CASE
        WHEN r.category=$1 THEN 'organiser test payment'
        WHEN NOT ${registeredSql('r')} THEN CASE WHEN to_jsonb(r)->>'payment_status'='refunded' THEN 'refunded' ELSE 'not paid' END
        WHEN NOT ${opens} THEN 'registered, but the reference needs replacing first'
        WHEN ${missed} THEN CASE WHEN r.manual_payment_confirmed_at IS NULL THEN 'paid online' ELSE 'added by the organisers' END
        WHEN p.email_status='waiting' THEN 'already asked for, waiting'
        WHEN p.email_status='failed' THEN 'refused earlier: see status'
        WHEN p.email_status='sent' THEN 'already emailed'
        ELSE 'may have been emailed: see status' END AS people
      FROM public.registrations r LEFT JOIN ispae_2027.delegate_passes p ON p.registration_id=r.id) everyone
    GROUP BY gets, people ORDER BY gets DESC, people`, [LIVE_TEST]);
  return rows;
}

/**
 * Ask for the email of everyone registered who has had none, whenever they paid. `expected` is the number the organisers
 * were shown: if it has changed since, nothing happens. Safe to repeat, also after a break half-way. Returns how many.
 */
export async function requestCatchUp(pool: Pool, expected: number) {
  const { rows } = await pool.query<{ id: string }>(`
    SELECT r.id FROM public.registrations r LEFT JOIN ispae_2027.delegate_passes p ON p.registration_id=r.id WHERE ${missed} ORDER BY r.id`);
  if (rows.length !== expected) return null;
  let asked = 0;
  for (const { id } of rows) if (await requestPassEmail(pool, id, false)) asked += 1;
  return asked;
}
