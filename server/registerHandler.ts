import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Pool } from 'pg';
import { EVENT_GATES } from '../src/config/event.js';
import { categories, meals, type RegistrationSummary } from '../src/config/registration.js';

let pool: Pool | undefined;

function database() {
  if (!process.env.DATABASE_URL) throw new Error('Registration database unavailable');
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4, connectionTimeoutMillis: 10000 });
    pool.on('error', () => console.error('Registration database connection lost.'));
  }
  return pool;
}

class InvalidRequest extends Error {}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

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
      if (length > 16384) throw new InvalidRequest('Registration request too large.');
      chunks.push(chunk);
    }
    data = Buffer.concat(chunks).toString('utf8');
  }
  if (typeof data === 'string') data = JSON.parse(data);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new InvalidRequest('Invalid request.');
  return data as Record<string, unknown>;
}

function field(value: unknown, max = 160) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max || text.includes('\0')) throw new InvalidRequest('Check all required fields and their length.');
  return text;
}

const summary = 'reference_code AS "referenceCode", name, email, category, created_at AS "createdAt"';

async function save(body: Record<string, unknown>, email: string) {
  const category = field(body.category);
  const dietary = field(body.dietary);
  const contact = field(body.contactNo, 32);
  if (contact.replace(/\D/g, '').length < 7) throw new InvalidRequest('Please enter a valid phone number.');
  if (!categories.includes(category) || !meals.includes(dietary)) {
    throw new InvalidRequest('Please check the registration category and meal preference.');
  }
  const member = category === 'ISPAE Member';
  const reference = 'ISPAE27-' + randomBytes(12).toString('hex').toUpperCase();
  const values = [
    reference, field(body.name), email, contact, field(body.designation), field(body.institution),
    field(body.stateCity), category, member, member && body.membershipNo ? field(body.membershipNo, 80) : null, dietary,
  ];

  // The existing email index is non-unique. Serialise submissions for the same address
  // without modifying existing registrations or relying on a client-side duplicate check.
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [email]);
    const result = await client.query<RegistrationSummary>(`
      INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution,
        state_city, category, is_member, membership_no, dietary)
      SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11
      WHERE NOT EXISTS (SELECT 1 FROM registrations WHERE LOWER(email)=$3)
      RETURNING ${summary}`, values);
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function register(req: IncomingMessage, res: ServerResponse) {
  if (!EVENT_GATES.registrationOpen) return sendJson(res, 503, { error: 'Registration is not open yet.' });
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Please use the registration form.' });
  try {
    const body = await readBody(req);
    const email = field(body.email, 200).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InvalidRequest('Please enter a valid email.');
    if (body.action === 'lookup') {
      const rows = await database().query<RegistrationSummary>(
        `SELECT ${summary} FROM registrations WHERE reference_code=$1 AND LOWER(email)=$2 LIMIT 1`,
        [field(body.ref, 64).toUpperCase(), email]);
      if (!rows.rowCount) return sendJson(res, 404, { error: 'Check your reference and registered email.' });
      return sendJson(res, 200, { ok: true, registration: rows.rows[0] });
    }
    if (body.action !== 'register') throw new InvalidRequest('Choose a valid registration action.');
    const registration = await save(body, email);
    if (!registration) return sendJson(res, 409, {
      error: 'This email is already registered. Select Check registration and enter your saved reference.',
    });
    sendJson(res, 201, { ok: true, registration });
  } catch (error) {
    if (error instanceof InvalidRequest || error instanceof SyntaxError) {
      return sendJson(res, 400, { error: error instanceof InvalidRequest ? error.message : 'Invalid request.' });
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
  if (path === '/api/register') return register(req, res);
  if (path === '/api/health/db') return health(req, res);
  next();
}
