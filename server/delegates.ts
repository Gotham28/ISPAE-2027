import type { IncomingMessage } from 'node:http';
import type { Pool } from 'pg';
import { RequestError } from '../database/reviewerAuth.js';
import { sessionHash } from './delegateAuth.js';
import { registeredSql } from './registered.js';
import { publishedUpdates } from './updates.js';
import { LIVE_TEST } from '../src/config/registration.js';
import { abstractPortalOpen } from '../src/data/abstracts.js';
import type { MyConference, OwnAbstract, OwnRegistration } from '../src/data/updates.js';

interface Delegate {
  email: string;
  registrations: OwnRegistration[];
  /** At least one registration counts as registered. Everyone else gets the limited view. */
  full: boolean;
}

/**
 * Who is signed in, with registrations and payment as they are now. Null: nobody, or no registration is left.
 * Never add contact number, food choice, membership, payment numbers or certificate here.
 */
async function signedIn(pool: Pool, req: IncomingMessage): Promise<Delegate | null> {
  const session = sessionHash(req);
  if (!session) return null;
  // payment_status comes with db/payments.sql. Without it nobody counts as registered.
  const { rows } = await pool.query<OwnRegistration & { email: string; registered: boolean }>(`
    SELECT s.email, r.name, r.category, r.reference_code AS reference, r.created_at AS registered_at,
      coalesce(to_jsonb(r)->>'payment_status', 'unverified') AS payment, ${registeredSql('r')} AS registered
    FROM ispae_2027.delegate_sessions s JOIN public.registrations r ON lower(r.email)=s.email
    WHERE s.token_hash=$1 AND s.expires_at > now() AND r.category <> $2
    ORDER BY r.created_at, r.id`, [session, LIVE_TEST]);
  if (!rows.length) return null;
  return {
    email: rows[0].email,
    registrations: rows.map(({ name, category, reference, registered_at, payment }) => ({ name, category, reference, registered_at, payment })),
    full: rows.some(row => row.registered),
  };
}

/** For posts and their files. Checked afresh each time, so paying opens them and a full refund closes them at once. */
export async function requireFullView(pool: Pool, req: IncomingMessage) {
  const delegate = await signedIn(pool, req);
  if (!delegate) throw new RequestError('Sign in again to continue.', 401);
  if (!delegate.full) throw new RequestError('Updates are for registered delegates.', 403);
}

/**
 * Status only. Feedback is left out until the abstract is returned or decided, and once it is withdrawn.
 * Null: the portal is closed or its tables are missing.
 */
async function ownAbstracts(pool: Pool, email: string): Promise<OwnAbstract[] | null> {
  if (!abstractPortalOpen()) return null;
  try {
    const { rows } = await pool.query<OwnAbstract>(`
      SELECT id AS number, title, status,
        CASE WHEN status IN ('Returned', 'Rejected') OR status LIKE 'Accepted%' THEN feedback ELSE '' END AS feedback
      FROM ispae_2027.abstracts WHERE lower(email)=$1 ORDER BY id DESC`, [email]);
    return rows;
  } catch (error) {
    if ((error as { code?: unknown })?.code === '42P01') return null;
    throw error;
  }
}

export async function myConference(pool: Pool, req: IncomingMessage): Promise<MyConference> {
  const delegate = await signedIn(pool, req);
  if (!delegate) return { signedIn: false };
  const abstracts = await ownAbstracts(pool, delegate.email);
  if (!delegate.full) {
    return {
      signedIn: true, view: 'limited', email: delegate.email, abstracts,
      registrations: delegate.registrations.map(({ reference, category, payment }) => ({ reference, category, payment })),
    };
  }
  return { signedIn: true, view: 'full', email: delegate.email, registrations: delegate.registrations, abstracts, updates: await publishedUpdates(pool) };
}
