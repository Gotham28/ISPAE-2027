import { createHmac, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { PoolClient } from 'pg';
import { canPayNow, database } from './payments.js';
import { deliverReceipt } from './paymentJobs.js';
import { handleNodePayment, paymentState } from './paymentHandler.js';
import { registrationQuote } from './registrationQuote.js';
import { registeredSql, unfinishedSql } from './registered.js';
import { paymentPreview, paymentReference, registrationOpen, validLiveTestCode } from './paymentPolicy.js';
import { checkoutEnabled } from './razorpay.js';
import { deliver, emailSettings, inBackground, queueFinishNow, queueRegistrationEmail } from './email.js';
import { CERTIFICATE_MISSING, CERTIFICATE_TEXT, CertificatesUnavailable, readCertificate, saveCertificate } from './certificate.js';
import { CONTACTS } from '../src/data/conference.js';
import { ACCOMPANYING, categories, LIVE_TEST, meals, TRAINEE, type RegistrationSummary } from '../src/config/registration.js';

export { database };

class InvalidRequest extends Error {}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

/** Everything except the certificate. */
const FIELDS_LIMIT = 16384;

async function readBody(req: IncomingMessage & { body?: unknown }) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new InvalidRequest('Expected a JSON request.');
  }
  let data = req.body;
  if (data === undefined) {
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > FIELDS_LIMIT + CERTIFICATE_TEXT) throw new InvalidRequest('Registration request too large.');
      chunks.push(chunk);
    }
    data = Buffer.concat(chunks).toString('utf8');
  }
  if (typeof data === 'string') data = JSON.parse(data);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new InvalidRequest('Invalid request.');
  const { certificate, ...fields } = data as Record<string, unknown>;
  if (JSON.stringify(fields).length > FIELDS_LIMIT) throw new InvalidRequest('Registration request too large.');
  return { ...fields, certificate } as Record<string, unknown>;
}

function field(value: unknown, max = 160) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max || text.includes('\0')) throw new InvalidRequest('Check all required fields and their length.');
  return text;
}

const summary = `reference_code AS "referenceCode", name, email, category, created_at AS "createdAt", ${registeredSql('registrations')} AS registered`;

/** Registrations allowed from one connection in an hour. Hospitals and mobile networks share addresses. */
const HOURLY_LIMIT = 20;

/** Lookups allowed for one email address in an hour. */
const LOOKUP_LIMIT = 10;
/** Only references made by save(). Imported records have numbered ones, which anyone could guess. */
export const RANDOM_REFERENCE = /^ISPAE27-[0-9A-F]{24}$/;

export function connection(req: IncomingMessage) {
  const forwarded = req.headers['x-forwarded-for']; // Set by Vercel, which overwrites what a visitor sends.
  return String(forwarded || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
}

/** Count one more use in this hour. Stores a keyed hash, never the connection or email address itself. */
export async function countUse(kind: string, value: string, db = database()) {
  const client = createHmac('sha256', String(process.env.DATABASE_URL)).update(kind + ' ' + value).digest('hex');
  const result = await db.query<{ uses: number }>(`
    INSERT INTO ispae_2027.form_use (client, hour) VALUES ($1, date_trunc('hour', now()))
    ON CONFLICT (client, hour) DO UPDATE SET uses=form_use.uses+1 RETURNING uses`, [client]);
  return result.rows[0].uses;
}

/** Slows down anyone using the form to send many emails. */
async function tooMany(req: IncomingMessage) {
  try {
    return await countUse('register from', connection(req)) > HOURLY_LIMIT;
  } catch {
    // The table comes with the email queue: without it, no email is sent either.
    console.error('Registrations could not be counted.');
    return false;
  }
}

class TooMany extends Error {}
class FeeChanged extends Error {}
/** Nothing is saved for a category that cannot be paid online: without a payment nobody can be registered here. */
class CannotPayOnline extends Error {
  constructor(reason: string) {
    const { phones, email } = CONTACTS.registration;
    const why = reason === 'currency_pending' ? 'Online payment in US dollars is not open yet, so this category cannot register here.'
      : reason === 'fee_pending' ? 'The fee for this category has not been announced yet, so it cannot register here.'
      : 'This category cannot be paid online right now, so it cannot register here.';
    super(`${why} Nothing was saved. Please contact ${phones.map(({ number }) => number).join(' or ')} or ${email}.`);
  }
}

/**
 * What to tell someone whose email already has a record: never anything that is in it. Queues the "Finish your
 * registration" email if it has not gone yet.
 */
async function alreadyStarted(client: PoolClient, email: string): Promise<{ refusal: string; emailId: string | null }> {
  const { rows: [found] } = await client.query<{ id: string; registered: boolean; unfinished: boolean }>(`
    SELECT id, ${registeredSql('r')} AS registered, ${unfinishedSql('r')} AS unfinished FROM registrations r
    WHERE lower(email)=$1 ORDER BY 2 DESC, 3 DESC, id DESC LIMIT 1`, [email]);
  const check = 'Select Check registration and enter your saved reference';
  const help = `If you do not have the reference, call ${CONTACTS.registration.phones[0].number}.`;
  if (found.registered) return { refusal: `This email is already registered. ${check}.`, emailId: null };
  if (!found.unfinished) return { refusal: `This email was used before. ${check}. ${help}`, emailId: null };
  const started = 'A registration was started with this email but it is not paid, so you are not registered yet.';
  if (!await canPayNow(client, found.id)) {
    return { refusal: `${started} It cannot be paid online right now. Please call ${CONTACTS.registration.phones[0].number}.`, emailId: null };
  }
  const mail = paymentPreview() ? null : await queueFinishNow(client, found.id);
  const sent = mail?.status === 'sent' ? ' The reference is also in the email we sent to this address.'
    : mail?.waiting && emailSettings() ? ' We will also email the reference to this address.' : '';
  return {
    refusal: `${started} ${check} to pay.${sent} ${help}`,
    emailId: mail?.id ?? null,
  };
}

/** Registrations allowed for one mailbox. Normalize only verified consumer Gmail aliases. */
const MAILBOX_LIMIT = 5;
const gmailDomains = ['gmail.com', 'googlemail.com'];
export const mailbox = (email: string) => {
  const domain = `split_part(lower(${email}), '@', 2)`;
  const local = `split_part(lower(${email}), '@', 1)`;
  return `CASE WHEN ${domain} IN (${gmailDomains.map(domain => "'" + domain + "'").join(', ')})
    THEN replace(split_part(${local}, '+', 1), '.', '') || '@gmail.com' ELSE lower(${email}) END`;
};

function lookupMailbox(email: string) {
  const [local, domain] = email.split('@');
  return gmailDomains.includes(domain) ? local.split('+')[0].replaceAll('.', '') + '@gmail.com' : email;
}

/** Plain addresses only, in lower case: 'x<someone@example.org>' would reach someone@example.org each time x changes. */
export const PLAIN_EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

async function save(req: IncomingMessage, body: Record<string, unknown>, email: string, billing: boolean) {
  if (!PLAIN_EMAIL.test(email)) throw new InvalidRequest('Please enter a valid email.');
  const category = field(body.category);
  const liveTest = category === LIVE_TEST;
  if (liveTest && (!billing || !validLiveTestCode(body.testCode))) {
    throw new InvalidRequest('Check the organiser code or ask whether the test has closed.');
  }
  const dietary = field(body.dietary);
  const contact = field(body.contactNo, 32);
  if (contact.replace(/\D/g, '').length < 7) throw new InvalidRequest('Please enter a valid phone number.');
  if ((!liveTest && !categories.includes(category)) || !meals.includes(dietary)) {
    throw new InvalidRequest('Please check the registration category and meal preference.');
  }
  const member = category === 'ISPAE Member';
  if (billing && member && !body.membershipNo) throw new InvalidRequest('Enter your ISPAE membership number.');
  if (billing && category === 'Non ISPAE Member' && (body.isMember === true || body.isMember === 'Yes')) {
    throw new InvalidRequest('Check your membership category.');
  }
  const certificate = category === TRAINEE ? readCertificate(body.certificate) : undefined;
  if (category === TRAINEE && !certificate) throw new InvalidRequest(CERTIFICATE_MISSING);
  // The client can retry a lost submission without creating a second registration or email.
  const token = typeof body.requestId === 'string' && /^[a-f0-9-]{36}$/i.test(body.requestId)
    ? createHmac('sha256', String(process.env.DATABASE_URL)).update(email + '|' + body.requestId).digest('hex').slice(0, 24)
    : randomBytes(12).toString('hex');
  // Test receipts must never match the delegate reference used by the abstract workflow.
  const reference = (liveTest ? 'ISPAE27-TEST-' : 'ISPAE27-') + token.toUpperCase();
  // Guests have no designation or institution. Those columns say who they are and whom they come with.
  const guest = category === ACCOMPANYING;
  const values = [
    reference, field(body.name), email, contact, guest ? 'Accompanying person' : field(body.designation),
    guest ? 'With ' + field(body.accompanying) : field(body.institution),
    field(body.stateCity), category, member, member && body.membershipNo ? field(body.membershipNo, 80) : null, dietary,
  ];

  if (billing) {
    // Priced again now.
    const quote = registrationQuote(category);
    if (liveTest && !quote.available) throw new InvalidRequest('The live test is closed.');
    if (!quote.available) throw new CannotPayOnline(quote.reason);
    if (body.period !== quote.period || body.amountPaise !== quote.amountPaise) {
      throw new FeeChanged('The fee has changed or was not reviewed. Please review the fee again. If you see this again, refresh this page.');
    }
  }

  if (await tooMany(req)) throw new TooMany('Too many registrations from this connection. Please try again in an hour.');

  // The existing email index is non-unique. Serialise submissions for the same mailbox
  // without modifying existing registrations or relying on a client-side duplicate check.
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    if (liveTest) {
      // Serialise the one test slot across all mailboxes. Allow an identical submission to retry.
      await client.query('SELECT pg_advisory_xact_lock(2027, 10)');
      const used = await client.query(
        'SELECT 1 FROM registrations WHERE category=$1 AND reference_code <> $2 LIMIT 1', [LIVE_TEST, reference]);
      if (used.rowCount) throw new InvalidRequest('Test already reserved. Use Check registration with the saved email and reference.');
    }
    await client.query('SELECT pg_advisory_xact_lock(hashtext(' + mailbox('$1::text') + '))', [email]);
    const result = await client.query<RegistrationSummary & { id: string }>(`
      INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution,
        state_city, category, is_member, membership_no, dietary)
      SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11
      WHERE NOT EXISTS (SELECT 1 FROM registrations WHERE LOWER(email)=$3)
      RETURNING id, ${summary}`, values);
    if (!result.rowCount) {
      const existing = await client.query<RegistrationSummary>(
        'SELECT ' + summary + ' FROM registrations WHERE reference_code=$1 AND lower(email)=$2', [reference, email]);
      const started = existing.rowCount ? null : await alreadyStarted(client, email);
      await client.query('COMMIT');
      return started ?? { registration: existing.rows[0], emailing: false };
    }
    const { rows: [{ uses }] } = await client.query<{ uses: number }>(
      `SELECT count(*)::int AS uses FROM registrations WHERE ${mailbox('email')} = ${mailbox('$1::text')}`, [email]);
    if (uses > MAILBOX_LIMIT) throw new TooMany('Too many registrations with versions of this email address. Please use each delegate’s own address.');
    const { id, ...registration } = result.rows[0];
    if (certificate) await saveCertificate(client, id, certificate);
    // An unfinished registration. Only a confirmed payment makes it a registration (server/registered.ts).
    if (billing) await client.query("UPDATE registrations SET payment_status='pending' WHERE id=$1", [id]);
    const emailing = liveTest || paymentPreview() ? false : await queueRegistrationEmail(client, id);
    await client.query('COMMIT');
    return { registration, emailing };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/** Try to send straight away. If it does not work, the daily run tries again. */
async function sendNow(emailId: string) {
  const settings = emailSettings();
  if (!settings) return;
  try {
    // Nothing sent: Razorpay may just have said that this person has paid, and their receipt is due.
    if (!await deliver(database(), settings, { only: emailId })) await deliverReceipt();
  } catch {
    console.error('An unfinished registration has an email that is still waiting.');
  }
}

export async function register(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Please use the registration form.' });
  try {
    const body = await readBody(req);
    // Delegates can always look up a registration they already made.
    if (!registrationOpen() && body.action !== 'lookup') return sendJson(res, 503, { error: 'Registration is not open.' });
    const email = field(body.email, 200).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InvalidRequest('Please enter a valid email.');
    if (body.action === 'lookup') {
      const reference = field(body.ref, 64).toUpperCase();
      // Without a count there is no lookup: references must not be open to guessing.
      if (await countUse('lookup from', connection(req)) > HOURLY_LIMIT || await countUse('lookup of', lookupMailbox(email)) > LOOKUP_LIMIT) {
        throw new TooMany('Too many lookups. Please try again in an hour.');
      }
      const rows = await database().query<RegistrationSummary>(
        `SELECT ${summary} FROM registrations WHERE reference_code=$1 AND LOWER(email)=$2 LIMIT 1`,
        [reference, email]);
      if (!rows.rowCount || !paymentReference(reference)) return sendJson(res, 404, { error: 'Check your reference and email.' });
      return sendJson(res, 200, { ok: true, payments: checkoutEnabled(), registration: rows.rows[0] });
    }
    if (body.action !== 'register') throw new InvalidRequest('Choose a valid registration action.');
    // Do not silently save registrations that cannot be paid.
    const payments = await paymentState();
    if (payments === 'unavailable') {
      return sendJson(res, 503, { error: 'Registration payments are temporarily unavailable. Please try again later.' });
    }
    const saved = await save(req, body, email, payments === 'enabled');
    if ('refusal' in saved) {
      // The email goes out after the answer.
      if (saved.emailId) inBackground(sendNow(saved.emailId));
      return sendJson(res, 409, { error: saved.refusal });
    }
    // The delegate gets the reference at once. An email follows only if the payment does not.
    sendJson(res, 201, { ok: true, payments: payments === 'enabled', registration: { ...saved.registration, emailing: saved.emailing && Boolean(emailSettings()) } });
  } catch (error) {
    if (error instanceof InvalidRequest || error instanceof SyntaxError) {
      return sendJson(res, 400, { error: error instanceof InvalidRequest ? error.message : 'Invalid request.' });
    }
    if (error instanceof CannotPayOnline) {
      return sendJson(res, 409, { error: error.message });
    }
    if (error instanceof FeeChanged) {
      return sendJson(res, 409, { error: error.message, reviewFee: true });
    }
    if (error instanceof CertificatesUnavailable) {
      console.error('A trainee could not register: apply db/payments.sql, which adds registration_certificates.');
      return sendJson(res, 503, { error: `Certificates cannot be saved right now, so nothing was saved or charged. Please try again later or call ${CONTACTS.registration.phones[0].number}.` });
    }
    if (error instanceof TooMany) {
      return sendJson(res, 429, { error: error.message });
    }
    sendJson(res, 503, { error: 'Registration is temporarily unavailable. Please try again later.' });
  }
}

/** Tells whether the registration database can be reached, also while registration is closed. */
export async function health(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') return sendJson(res, 405, { ok: false });
  try {
    await database().query('SELECT reference_code FROM registrations LIMIT 0');
    sendJson(res, 200, { ok: true });
  } catch {
    sendJson(res, 503, { ok: false });
  }
}

export async function handleRegistrationRequest(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const path = req.url?.split('?')[0];
  if (path?.startsWith('/api/payments/')) return handleNodePayment(req, res);
  if (path === '/api/register') return register(req, res);
  if (path === '/api/health/db') return health(req, res);
  next();
}
