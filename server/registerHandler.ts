import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { neon } from '@neondatabase/serverless';
import { EVENT_GATES } from '../src/config/event';

// Registration is closed until the organisers approve fees, payment and policy (P0.1).
// The switch lives in src/config/event.ts (P0.2).
const REGISTRATION_OPEN = EVENT_GATES.registrationOpen;

const ALLOWED_CATEGORIES = new Set([
  'ISPAE Member',
  'Non ISPAE Member',
  'Trainees / PGs',
  'International Delegates',
  'Pediatricians and Physicians (1-day)',
  'Allied HCPs',
]);

const ALLOWED_DIETARY = new Set(['Veg', 'Non Veg']);

function getDatabaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    const match = lines.find((line) => line.startsWith('DATABASE_URL='));
    if (match) {
      return match
        .slice('DATABASE_URL='.length)
        .trim()
        .replace(/^['"]|['"]$/g, '');
    }
  }
  throw new Error('DATABASE_URL is not configured. Run `neon env pull` first.');
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 64 * 1024) {
        req.destroy();
        reject(new Error('Request body too large'));
      }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function makeReferenceCode(): string {
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ISPAE27-${token}`;
}

export async function handleRegistrationRequest(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
) {
  const url = (req.url || '').split('?')[0];

  if (!REGISTRATION_OPEN) {
    if (url === '/api/health/db' && req.method === 'GET') {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (url === '/api/register' && (req.method === 'GET' || req.method === 'POST')) {
      sendJson(res, 503, { error: 'Registration is not open yet.' });
      return;
    }
  }

  if (url === '/api/health/db' && req.method === 'GET') {
    try {
      const sql = neon(getDatabaseUrl());
      const rows = await sql.query('SELECT COUNT(*)::int AS count FROM registrations');
      const count = rows[0]?.count ?? 0;
      sendJson(res, 200, { ok: true, registrationCount: count });
    } catch (err) {
      console.error('[DB health error]', err instanceof Error ? err.message : err);
      sendJson(res, 500, { ok: false, error: 'Database connection check failed.' });
    }
    return;
  }

  if (url === '/api/register' && req.method === 'GET') {
    try {
      const parsed = new URL(req.url || '', 'http://localhost');
      const ref = (parsed.searchParams.get('ref') || '').trim().toUpperCase();
      const email = (parsed.searchParams.get('email') || '').trim().toLowerCase();

      if (!ref || !email) {
        sendJson(res, 400, {
          ok: false,
          error: 'Please enter both your Reference ID and registered email address.',
        });
        return;
      }

      const sql = neon(getDatabaseUrl());
      const rows = await sql.query(
        `SELECT id, reference_code, name, email, contact_no, designation, institution,
                state_city, other_specify, category, is_member, membership_no, dietary, created_at
         FROM registrations
         WHERE reference_code = $1 AND LOWER(email) = $2
         LIMIT 1`,
        [ref, email],
      );

      if (rows.length === 0) {
        sendJson(res, 404, {
          ok: false,
          error: 'No registration found matching that Reference ID and email address.',
        });
        return;
      }

      const r = rows[0];
      sendJson(res, 200, {
        ok: true,
        registration: {
          id: r.id,
          referenceCode: r.reference_code,
          name: r.name,
          email: r.email,
          contactNo: r.contact_no,
          designation: r.designation,
          institution: r.institution,
          stateCity: r.state_city,
          otherSpecify: r.other_specify || '',
          category: r.category,
          isMember: r.is_member ? 'Yes' : 'No',
          membershipNo: r.membership_no || '',
          dietary: r.dietary,
          createdAt: r.created_at,
        },
      });
    } catch (err) {
      console.error('[Lookup API error]', err instanceof Error ? err.message : err);
      sendJson(res, 500, { ok: false, error: 'Could not look up registration right now.' });
    }
    return;
  }

  if (url === '/api/register' && req.method === 'POST') {
    try {
      const raw = await readBody(req);
      const body = JSON.parse(raw || '{}') as Record<string, unknown>;

      const name = String(body.name ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const contactNo = String(body.contactNo ?? '').trim();
      const designation = String(body.designation ?? '').trim();
      const institution = String(body.institution ?? '').trim();
      const stateCity = String(body.stateCity ?? '').trim();
      const otherSpecify = String(body.otherSpecify ?? '').trim() || null;
      const category = String(body.category ?? '').trim();
      const isMember = body.isMember === true || body.isMember === 'Yes';
      const membershipNo = isMember
        ? String(body.membershipNo ?? '').trim() || null
        : null;
      const dietary = String(body.dietary ?? '').trim();

      if (!name || name.length > 160) {
        sendJson(res, 400, { ok: false, error: 'Please enter a valid full name.' });
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
        sendJson(res, 400, { ok: false, error: 'Please enter a valid email address.' });
        return;
      }
      if (!contactNo || contactNo.length < 7 || contactNo.length > 32) {
        sendJson(res, 400, { ok: false, error: 'Please enter a valid contact number.' });
        return;
      }
      if (!designation || !institution || !stateCity) {
        sendJson(res, 400, {
          ok: false,
          error: 'Please fill in designation, institution, and state/city.',
        });
        return;
      }
      if (!ALLOWED_CATEGORIES.has(category)) {
        sendJson(res, 400, { ok: false, error: 'Please select a valid registration category.' });
        return;
      }
      if (!ALLOWED_DIETARY.has(dietary)) {
        sendJson(res, 400, { ok: false, error: 'Please select a valid dietary choice.' });
        return;
      }

      const sql = neon(getDatabaseUrl());

      const existing = await sql.query(
        `SELECT reference_code, name FROM registrations WHERE LOWER(email) = $1 LIMIT 1`,
        [email],
      );
      if (existing.length > 0) {
        sendJson(res, 409, {
          ok: false,
          error: `This email is already registered under Reference ID ${existing[0].reference_code}. Use "Check Registration Status" above to view or print your receipt.`,
          existingReferenceCode: existing[0].reference_code,
        });
        return;
      }

      const referenceCode = makeReferenceCode();

      const rows = await sql.query(
        `INSERT INTO registrations (
          reference_code, name, email, contact_no, designation, institution,
          state_city, other_specify, category, is_member, membership_no, dietary
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        RETURNING id, reference_code, name, email, category, created_at`,
        [
          referenceCode,
          name,
          email,
          contactNo,
          designation,
          institution,
          stateCity,
          otherSpecify,
          category,
          isMember,
          membershipNo,
          dietary,
        ],
      );

      const saved = rows[0];
      sendJson(res, 201, {
        ok: true,
        registration: {
          id: saved.id,
          referenceCode: saved.reference_code,
          name: saved.name,
          email: saved.email,
          category: saved.category,
          createdAt: saved.created_at,
        },
      });
    } catch (err) {
      console.error('[Register API error]', err instanceof Error ? err.message : err);
      sendJson(res, 500, {
        ok: false,
        error: 'Could not save your registration right now. Please try again.',
      });
    }
    return;
  }

  next();
}
