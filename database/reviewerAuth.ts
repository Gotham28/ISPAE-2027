import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool, PoolClient } from 'pg';
import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { queueAccountEmail, sendAbstractEmails, transaction } from '../server/email.js';
import { connection, countUse } from '../server/registerHandler.js';
import type { AccountEvent, ReviewSession, Role } from '../src/data/abstracts.js';

/** The signed-in person, read from the live record on every request. */
export interface Staff {
  id: number;
  name: string;
  role: Role;
  origin: string;
}

export class RequestError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const random = () => randomBytes(32).toString('base64url');
/** Sign-in attempts from one connection in an hour. A whole hospital can share one address. */
const HOURLY_SIGN_INS = 60;
const denied = () => new RequestError('Sign in again with your passkey.', 401);
const invalidInvite = () => new RequestError('This invitation is invalid or expired. Ask a coordinator for a new one.', 403);

function cookies(req: IncomingMessage, res: ServerResponse, secure: boolean) {
  const prefix = secure ? '__Host-ispae-' : 'ispae-local-';
  const set: string[] = [];
  return {
    read(name: string) {
      const start = prefix + name + '=';
      return req.headers.cookie?.split(/;\s*/).find(part => part.startsWith(start))?.slice(start.length) || '';
    },
    write(name: string, value: string, seconds: number) {
      set.push(prefix + name + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + seconds + (secure ? '; Secure' : ''));
      res.setHeader('Set-Cookie', set);
    },
  };
}

/** One line in the account log, inside the transaction that saves the change. Faculty also hear of it by email. */
export async function recordAccountEvent(client: PoolClient, reviewerId: number, event: AccountEvent, actorId: number) {
  const saved = await client.query<{ id: string }>(
    'INSERT INTO ispae_2027.account_events (reviewer_id, event, actor_id) VALUES ($1, $2, $3) RETURNING id', [reviewerId, event, actorId]);
  if (event !== 'deactivated') await queueAccountEmail(client, saved.rows[0].id);
}

/** Replaces the browser's previous session. */
async function startSession(client: PoolClient, id: number, previousHash: string) {
  const token = random();
  await client.query('DELETE FROM ispae_2027.review_sessions WHERE expires_at<=now() OR token_hash=$1', [previousHash]);
  await client.query('INSERT INTO ispae_2027.review_sessions (token_hash, reviewer_id) VALUES ($1,$2)', [hash(token), id]);
  return token;
}

async function register(pool: Pool, origin: string, challenge: string, inviteHash: string, previousHash: string, response: RegistrationResponseJSON) {
  const verification = await verifyRegistrationResponse({
    response, expectedOrigin: origin, expectedRPID: new URL(origin).hostname,
    expectedChallenge: challenge, requireUserVerification: true,
  }).catch(() => { throw denied(); });
  if (!verification.verified) throw denied();
  const { credential } = verification.registrationInfo;
  const token = await transaction(pool, async client => {
    const result = await client.query<{ id: number }>(`
      UPDATE ispae_2027.reviewers
      SET credential_id=$3, public_key=$4, counter=$5, invite_hash=NULL, invite_until=NULL
      WHERE origin=$1 AND invite_hash=$2 AND invite_until>now() AND active
      RETURNING id`, [origin, inviteHash, credential.id, Buffer.from(credential.publicKey), credential.counter]);
    if (!result.rowCount) throw invalidInvite();
    const { id } = result.rows[0];
    await recordAccountEvent(client, id, 'enrolled', id);
    return startSession(client, id, previousHash);
  });
  sendAbstractEmails(pool);
  return token;
}

async function authenticate(pool: Pool, origin: string, challenge: string, previousHash: string, response: AuthenticationResponseJSON) {
  if (typeof response?.id !== 'string') throw denied();
  const result = await pool.query(`
    SELECT id, public_key, counter FROM ispae_2027.reviewers
    WHERE origin=$1 AND credential_id=$2 AND active`, [origin, response.id]);
  const user = result.rows[0];
  if (!user) throw denied();
  const verification = await verifyAuthenticationResponse({
    response, expectedOrigin: origin, expectedRPID: new URL(origin).hostname,
    expectedChallenge: challenge, requireUserVerification: true,
    credential: { id: response.id, publicKey: new Uint8Array(user.public_key), counter: Number(user.counter) },
  }).catch(() => { throw denied(); });
  if (!verification.verified) throw denied();
  // Together with the session: a deactivation comes before both and refuses them, or after both and ends them.
  return transaction(pool, async client => {
    const updated = await client.query(`
      UPDATE ispae_2027.reviewers SET counter=$1 WHERE id=$2 AND counter=$3 AND credential_id=$4 AND active`,
      [verification.authenticationInfo.newCounter, user.id, user.counter, response.id]);
    if (!updated.rowCount) throw denied();
    return startSession(client, user.id, previousHash);
  });
}

// Return a reply for sign-in actions, or the signed-in person after verifying a live session of an active account.
export async function reviewerAccess(
  pool: Pool, req: IncomingMessage, res: ServerResponse, data: Record<string, unknown>,
): Promise<{ reply: object; staff?: undefined } | { staff: Staff; reply?: undefined }> {
  const origin = process.env.ISPAE_ORIGIN;
  if (!origin) throw new RequestError('Reviewer sign-in has not been configured.', 503);
  const site = new URL(origin);
  const secure = site.protocol === 'https:';
  if ((!secure && site.hostname !== 'localhost') || req.headers.origin !== origin || req.headers.host !== site.host) {
    throw new RequestError('Open reviewer sign-in on the configured conference site.', 403);
  }
  const jar = cookies(req, res, secure);
  const sessionHash = hash(jar.read('session'));

  if (data.action === 'logout') {
    await pool.query('DELETE FROM ispae_2027.review_sessions WHERE token_hash=$1', [sessionHash]);
    jar.write('session', '', 0);
    return { reply: { signedIn: false } };
  }

  if (data.action === 'begin') {
    if (await countUse('sign-in from', connection(req), pool) > HOURLY_SIGN_INS) {
      throw new RequestError('Too many sign-ins from this connection. Please try again in an hour.', 429);
    }
    const inviteHash = typeof data.invite === 'string' ? hash(data.invite.trim()) : null;
    const rpID = site.hostname;
    let options;
    if (inviteHash) {
      const result = await pool.query(
        'SELECT email FROM ispae_2027.reviewers WHERE origin=$1 AND invite_hash=$2 AND invite_until>now()',
        [origin, inviteHash]);
      if (!result.rowCount) throw invalidInvite();
      options = await generateRegistrationOptions({
        rpName: 'ISPAE 2027', rpID, userName: result.rows[0].email,
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      });
    } else {
      options = await generateAuthenticationOptions({ rpID, userVerification: 'required' });
    }
    const token = random();
    await pool.query('DELETE FROM ispae_2027.review_challenges WHERE expires_at<=now()');
    await pool.query(`
      INSERT INTO ispae_2027.review_challenges (token_hash,origin,challenge,invite_hash)
      VALUES ($1,$2,$3,$4)`, [hash(token), origin, options.challenge, inviteHash]);
    jar.write('challenge', token, 180);
    return { reply: options };
  }

  if (data.action === 'finish') {
    const result = await pool.query(`
      DELETE FROM ispae_2027.review_challenges
      WHERE token_hash=$1 AND origin=$2 AND expires_at>now() RETURNING challenge, invite_hash`,
      [hash(jar.read('challenge')), origin]);
    jar.write('challenge', '', 0);
    const pending = result.rows[0];
    if (!pending) throw denied();
    const token = pending.invite_hash
      ? await register(pool, origin, pending.challenge, pending.invite_hash, sessionHash, data.response as RegistrationResponseJSON)
      : await authenticate(pool, origin, pending.challenge, sessionHash, data.response as AuthenticationResponseJSON);
    jar.write('session', token, 1800);
    return { reply: { signedIn: true } };
  }

  const session = await pool.query<Staff & { expires_at: string }>(`
    SELECT r.id, coalesce(nullif(r.name, ''), r.email) AS name, r.role, r.origin, s.expires_at
    FROM ispae_2027.review_sessions s JOIN ispae_2027.reviewers r ON r.id=s.reviewer_id
    WHERE s.token_hash=$1 AND s.expires_at>now() AND r.origin=$2 AND r.active`, [sessionHash, origin]);
  const person = session.rows[0];
  if (data.action === 'session') {
    const reply: ReviewSession = person
      ? { expires: person.expires_at, id: person.id, name: person.name, role: person.role } : { expires: null };
    return { reply };
  }
  if (!person) throw denied();
  return { staff: { id: person.id, name: person.name, role: person.role, origin: person.origin } };
}
