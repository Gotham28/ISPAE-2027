import { createHash, createHmac, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import { RequestError } from '../database/reviewerAuth.js';
import { emailSettings, inBackground, lockEmailQuota, roomForSignIn, signInsOpen, sendSignInEmail, transaction, type EmailSettings } from './email.js';
import { connection, countUse, mailbox, PLAIN_EMAIL } from './registerHandler.js';
import { LIVE_TEST } from '../src/config/registration.js';
import { registeredSql } from './registered.js';

// Sign-in for delegates: a link by email, good for 15 minutes and one use, then a session of 30 days on that device.
// Separate from the passkeys of staff: another cookie and other tables, so neither session opens the other's actions.

/** Requests for a link from one connection in an hour. Hospitals and mobile networks share addresses. */
const HOURLY_FROM_CONNECTION = 20;
/** Requests for one mailbox, in a clock hour and in 24 hours. Counted for every address, known or not. */
const HOURLY_FOR_MAILBOX = 3;
const DAILY_FOR_MAILBOX = 5;
const SESSION_SECONDS = 30 * 24 * 60 * 60; // delegates.sql has the same 30 days.

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const random = () => randomBytes(32).toString('base64url');
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** The website's own address, from the setting and never from the request. */
function site() {
  const origin = process.env.ISPAE_ORIGIN;
  if (!origin || !URL.canParse(origin)) throw new RequestError('Sign-in is not available right now.', 503);
  const url = new URL(origin);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') throw new RequestError('Sign-in is not available right now.', 503);
  return { origin, host: url.host, secure: url.protocol === 'https:' };
}

/** Browsers send no Origin when they open a file, so a file request is checked by what they say about its source. */
export function requireOwnSite(req: IncomingMessage, file = false) {
  const { origin, host } = site();
  const source = req.headers['sec-fetch-site'];
  const own = file ? source === undefined || source === 'same-origin' || source === 'none' : req.headers.origin === origin;
  if (!own || req.headers.host !== host) throw new RequestError('Open this page on the conference website.', 403);
}

const cookieName = () => (site().secure ? '__Host-ispae-' : 'ispae-local-') + 'delegate';

/** The hash of the session in this browser, or null. */
export function sessionHash(req: IncomingMessage) {
  const start = cookieName() + '=';
  const token = req.headers.cookie?.split(/;\s*/).find(part => part.startsWith(start))?.slice(start.length) ?? '';
  return TOKEN.test(token) ? hash(token) : null;
}

function setCookie(res: ServerResponse, token: string, seconds: number) {
  res.setHeader('Set-Cookie', [`${cookieName()}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${site().secure ? '; Secure' : ''}`]);
}

/** Counts this request for the mailbox, unless it is over a limit. Requests at the same time wait for each other. */
async function countMailbox(pool: Pool, email: string) {
  await transaction(pool, async client => {
    const { rows: [{ box }] } = await client.query<{ box: string }>(`SELECT ${mailbox('$1::text')} AS box`, [email]);
    // A keyed hash, as in countUse(): the address itself is not stored.
    const key = createHmac('sha256', String(process.env.DATABASE_URL)).update('delegate link for ' + box).digest('hex');
    await client.query('SELECT pg_advisory_xact_lock(20271, hashtext($1))', [key]);
    const { rows: [used] } = await client.query<{ hour: number; day: number }>(`
      SELECT coalesce(sum(uses) FILTER (WHERE hour=date_trunc('hour', now())), 0)::int AS hour, coalesce(sum(uses), 0)::int AS day
      FROM ispae_2027.form_use WHERE client=$1 AND hour > now() - interval '24 hours'`, [key]);
    if (used.day >= DAILY_FOR_MAILBOX) throw new RequestError('Too many links were asked for with this address. Please try again tomorrow.', 429);
    if (used.hour >= HOURLY_FOR_MAILBOX) throw new RequestError('Too many links were asked for with this address. Use the newest one, or try again in an hour.', 429);
    await client.query(`
      INSERT INTO ispae_2027.form_use (client, hour) VALUES ($1, date_trunc('hour', now()))
      ON CONFLICT (client, hour) DO UPDATE SET uses=form_use.uses+1`, [key]);
  });
}

/**
 * After the answer, so that neither the answer nor its timing tells whether the address is registered. For the same
 * reason nobody is told when no link goes out; the page says in general what to do then.
 */
async function sendLink(pool: Pool, settings: EmailSettings, origin: string, email: string) {
  // Any registration but the gateway test, paid or not.
  const { rows: [{ registered }] } = await pool.query<{ registered: boolean | null }>(`
    SELECT bool_or(${registeredSql('r')}) AS registered
    FROM public.registrations r WHERE lower(r.email)=$1 AND r.category <> $2`, [email, LIVE_TEST]);
  if (registered === null) return; // No registration.
  const token = random();
  // The row takes its place in the daily limit before the email goes out.
  const saved = await transaction(pool, async client => {
    await lockEmailQuota(client);
    if (!await roomForSignIn(client, registered)) return false;
    await client.query('INSERT INTO ispae_2027.delegate_links (token_hash, email, registered) VALUES ($1, $2, $3)', [hash(token), email, registered]);
    return true;
  });
  if (!saved) {
    if (registered) console.error('A registered person asked for a sign-in link, but no email is left for it today.');
    return;
  }
  if (await sendSignInEmail(settings, email, origin + '/my-conference#' + token)) return;
  await pool.query('DELETE FROM ispae_2027.delegate_links WHERE token_hash=$1', [hash(token)]); // Not sent, so not counted.
  console.error('A delegate sign-in email was refused. Check the mail provider.');
}

export async function requestLink(pool: Pool, req: IncomingMessage, value: unknown) {
  const settings = emailSettings();
  if (!settings) throw new RequestError('Sign-in by email is not available right now.', 503);
  // Without a count no link is sent.
  if (await countUse('delegate link from', connection(req), pool) > HOURLY_FROM_CONNECTION) {
    throw new RequestError('Too many attempts from this connection. Please try again in an hour.', 429);
  }
  const room = await transaction(pool, async client => {
    await client.query('SELECT token_hash FROM ispae_2027.delegate_links LIMIT 0'); // Fails here if delegates.sql is missing.
    return signInsOpen(client);
  });
  if (!room) throw new RequestError('No more sign-in emails can be sent today. Please try again tomorrow.', 429);
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 200 || !PLAIN_EMAIL.test(email)) throw new RequestError('Enter one valid email address.');
  await countMailbox(pool, email);
  inBackground(sendLink(pool, settings, site().origin, email).catch(error => {
    console.error('A delegate sign-in link could not be prepared.', (error as { code?: unknown })?.code ?? '');
  }));
  return { asked: true };
}

const badLink = () => new RequestError('This link has expired or was already used. Ask for a new one.', 403);

/**
 * The first of any number of requests with the same link wins. Cancels the other links of that mailbox, and replaces
 * this browser's earlier session.
 */
export async function signIn(pool: Pool, req: IncomingMessage, res: ServerResponse, token: unknown) {
  if (typeof token !== 'string' || !TOKEN.test(token)) throw badLink();
  const session = random();
  await transaction(pool, async client => {
    // One at a time for each mailbox: two of its links at once would otherwise wait for each other.
    await client.query(`SELECT pg_advisory_xact_lock(20272, hashtext(email)) FROM ispae_2027.delegate_links WHERE token_hash=$1`, [hash(token)]);
    const { rows: [link] } = await client.query<{ email: string }>(`
      UPDATE ispae_2027.delegate_links SET used_at=now()
      WHERE token_hash=$1 AND used_at IS NULL AND expires_at > now() RETURNING email`, [hash(token)]);
    if (!link) throw badLink();
    await client.query('UPDATE ispae_2027.delegate_links SET used_at=now() WHERE email=$1 AND used_at IS NULL', [link.email]);
    await client.query('DELETE FROM ispae_2027.delegate_sessions WHERE token_hash=$1', [sessionHash(req)]);
    await client.query('INSERT INTO ispae_2027.delegate_sessions (token_hash, email) VALUES ($1, $2)', [hash(session), link.email]);
  });
  setCookie(res, session, SESSION_SECONDS);
  return { signedIn: true };
}

export async function signOut(pool: Pool, req: IncomingMessage, res: ServerResponse) {
  await pool.query('DELETE FROM ispae_2027.delegate_sessions WHERE token_hash=$1', [sessionHash(req)]);
  setCookie(res, '', 0);
  return { signedIn: false };
}
