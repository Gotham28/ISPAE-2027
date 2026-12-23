import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { Pool, PoolClient } from 'pg';
import type { RegistrationSummary } from '../src/config/registration.js';
import { registrationReceived, type EmailMessage } from './emailTemplates.js';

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

/** Add the "registration received" email to the transaction that saves the registration. */
export async function queueRegistrationEmail(client: PoolClient, registrationId: string): Promise<string | null> {
  await client.query('SAVEPOINT email');
  try {
    const result = await client.query<{ id: string }>(`
      INSERT INTO ispae_2027.email_outbox (kind, registration_id) VALUES ('registration_received', $1)
      ON CONFLICT DO NOTHING RETURNING id`, [registrationId]);
    await client.query('RELEASE SAVEPOINT email');
    return result.rows[0]?.id ?? null;
  } catch {
    // Losing an email is better than losing a registration.
    await client.query('ROLLBACK TO SAVEPOINT email');
    console.error('Registration saved, but its email could not be queued.');
    return null;
  }
}

interface Due extends RegistrationSummary {
  id: string;
  attempts: number;
  /** An earlier attempt had no clear answer, so the email may have been sent already. */
  maybeSent: boolean;
}

/** Take the next due email, so that no other request can take it at the same time. */
async function claim(pool: Pool, only: string | null): Promise<Due | undefined> {
  const result = await pool.query<Due>(`
    WITH due AS (
      SELECT id, first_attempt_at IS NOT NULL AS maybe_sent FROM ispae_2027.email_outbox
      WHERE status IN ('queued', 'sending') AND next_attempt_at <= now() AND ($1::bigint IS NULL OR id=$1)
      -- Emails tried before come last, so that bad addresses cannot hold up the others.
      ORDER BY attempts > 0, next_attempt_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE ispae_2027.email_outbox o
    SET status='sending', attempts=o.attempts+1, first_attempt_at=coalesce(o.first_attempt_at, now()),
        next_attempt_at=now() + interval '5 minutes'
    FROM due, public.registrations r
    WHERE o.id=due.id AND r.id=o.registration_id
    RETURNING o.id, o.attempts, due.maybe_sent AS "maybeSent", r.name, r.email, r.category, r.reference_code AS "referenceCode", r.created_at AS "createdAt"`,
    [only]);
  return result.rows[0];
}

const MAX_ATTEMPTS = 6;
/** One refusal can be a bad address. This many in a row suggest a wrong setting, so the run stops. */
const MAX_REFUSALS = 3;

/**
 * Send the emails that are due, or only the one given. Returns how many were sent.
 * Nothing is given up on in one run: a refused email goes to the back and is tried again in later runs.
 * An email whose earlier attempt had no clear answer is tried again only while the provider still
 * recognises the repeat (24 hours). After that it waits as 'check' for a person.
 */
export async function deliver(pool: Pool, settings: EmailSettings, { only = null as string | null, forMs = 35000, pauseMs = 1000 } = {}) {
  const until = Date.now() + forMs;
  let sent = 0;
  let refusals = 0;
  await pool.query(`
    UPDATE ispae_2027.email_outbox SET status='check', last_error=coalesce(last_error, 'no answer')
    WHERE status='sending' AND next_attempt_at <= now() AND first_attempt_at < now() - interval '23 hours'`);
  while (Date.now() < until) {
    const email = await claim(pool, only);
    if (!email) break;
    const message = registrationReceived(email, settings.site, Boolean(settings.replyTo));
    // Made from the reference, not the row number, which starts again if the table is recreated.
    const key = 'ispae-2027-received-' + createHash('sha256').update(email.referenceCode).digest('hex').slice(0, 32);
    let outcome = await send(settings, email.email, message, key);
    let maybeSent = email.maybeSent;
    if (outcome.result === 'unclear' || (outcome.result === 'refused' && outcome.reason.endsWith('rate_limit_exceeded'))) {
      if (outcome.result === 'unclear') maybeSent = true;
      await wait(pauseMs);
      outcome = await send(settings, email.email, message, key);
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
