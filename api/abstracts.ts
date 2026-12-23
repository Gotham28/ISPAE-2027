import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { RequestError, reviewerAccess } from '../database/reviewerAuth.js';
import { Pool } from 'pg';
import { abstractsOpen, decisions, maxDocumentBytes, type Submission } from '../src/data/abstracts.js';

const columns = 'id, title, authors, institution, email, body, status, feedback, format, version, updated_at';
let db: Pool | undefined;

function database() {
  const { DATABASE_URL } = process.env;
  if (!DATABASE_URL) return null;
  if (!db) {
    db = new Pool({ connectionString: DATABASE_URL, max: 4, connectionTimeoutMillis: 10000 });
    db.on('error', () => console.error('Abstract database connection lost.'));
  }
  return db;
}

type Fields = Record<string, unknown>;

function field(value: unknown, limit: number, required = true) {
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim()) || value.includes('\0')) {
    throw new RequestError('Check the required fields and their length limits.');
  }
  return value.trim();
}

function digest(text: string) {
  return createHash('sha256').update(text).digest();
}

function authorCode(value: unknown) {
  const code = field(value, 36).toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(code)) {
    throw new RequestError('Enter the complete private tracking code.');
  }
  return digest(code).toString('hex');
}

function attachment(data: Fields) {
  if (!data.document && !data.format) return [null, null];
  const document = Buffer.from(field(data.document, 2796204), 'base64');
  const pdf = data.format === 'pdf' && document.subarray(0, 5).toString() === '%PDF-';
  const word = data.format === 'docx' && document.length > 4 && document.readUInt32BE(0) === 0x504b0304
    && document.includes('word/document.xml');
  if ((!pdf && !word) || document.length > maxDocumentBytes) {
    throw new RequestError('Attach a PDF or DOCX up to 2 MB.');
  }
  return [document, data.format];
}

async function submit(pool: Pool, data: Fields) {
  const email = field(data.email, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new RequestError('Enter a valid email address.');
  const values = [
    authorCode(data.code), field(data.title, 300), field(data.authors, 1000),
    field(data.institution, 500), email, field(data.body, 20000), ...attachment(data),
  ];

  if (data.action === 'revise') {
    if (!Number.isSafeInteger(data.version)) throw new RequestError('Check the latest status.');
    const result = await pool.query<Submission>(`
      UPDATE ispae_2027.abstracts
      SET title=$2, authors=$3, institution=$4, email=$5, body=$6,
          document=coalesce($7, document), format=coalesce($8, format),
          status='Submitted', feedback='', version=version+1, updated_at=now()
      WHERE code_hash=$1 AND version=$9 AND status='Revision requested'
      RETURNING ${columns}`, [...values, data.version]);
    if (!result.rowCount) throw new RequestError('Check the latest status before revising.', 409);
    return result.rows[0];
  }

  // A retry with the same tracking code and content returns the previous receipt.
  const inserted = await pool.query<Submission>(`
    INSERT INTO ispae_2027.abstracts (code_hash, title, authors, institution, email, body, document, format)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (code_hash) DO NOTHING RETURNING ${columns}`, values);
  if (inserted.rowCount) return inserted.rows[0];
  const existing = await pool.query<Submission>(`
    SELECT ${columns} FROM ispae_2027.abstracts WHERE code_hash=$1 AND title=$2 AND authors=$3
    AND institution=$4 AND email=$5 AND body=$6 AND document IS NOT DISTINCT FROM $7
    AND format IS NOT DISTINCT FROM $8`, values);
  if (!existing.rowCount) throw new RequestError('This code already has a submission. Check its status.', 409);
  return existing.rows[0];
}

async function handle(pool: Pool, data: Fields, req: IncomingMessage, res: ServerResponse) {
  if (data.action === 'submit' || data.action === 'revise') return submit(pool, data);
  if (data.action === 'status') {
    const result = await pool.query<Submission>(
      `SELECT ${columns} FROM ispae_2027.abstracts WHERE code_hash=$1`, [authorCode(data.code)]);
    if (!result.rowCount) throw new RequestError('No submission found for this tracking code.', 404);
    return result.rows[0];
  }

  const auth = await reviewerAccess(pool, req, res, data);
  if (auth) return auth;
  if (data.action === 'list') {
    const result = await pool.query<Submission>(`SELECT ${columns} FROM ispae_2027.abstracts ORDER BY updated_at DESC`);
    return result.rows;
  }
  if (!Number.isSafeInteger(data.id) || !Number.isSafeInteger(data.version)) {
    throw new RequestError('Choose a submission first.');
  }
  if (data.action === 'download') {
    const result = await pool.query(
      'SELECT document FROM ispae_2027.abstracts WHERE id=$1 AND version=$2 AND document IS NOT NULL',
      [data.id, data.version]);
    if (!result.rowCount) throw new RequestError('Refresh the review queue to get the current document.', 409);
    return { document: result.rows[0].document.toString('base64') };
  }
  if (data.action === 'decide' && decisions.some(value => value === data.decision)) {
    const feedback = field(data.feedback, 3000, data.decision === 'Revision requested');
    const result = await pool.query<Submission>(`
      UPDATE ispae_2027.abstracts SET status=$1, feedback=$2, version=version+1, updated_at=now()
      WHERE id=$3 AND version=$4 AND status='Submitted' RETURNING ${columns}`,
      [data.decision, feedback, data.id, data.version]);
    if (!result.rowCount) throw new RequestError('This abstract has changed. Refresh the queue.', 409);
    return result.rows[0];
  }
  throw new RequestError('Choose a valid action.');
}

async function readRequest(req: IncomingMessage & { body?: unknown }): Promise<Fields> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new RequestError('Expected JSON.', 415);
  let data = req.body;
  if (data === undefined) {
    const chunks: Buffer[] = [];
    let bytes = 0;
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > 3_100_000) throw new RequestError('Submission too large.', 413);
      chunks.push(chunk);
    }
    data = Buffer.concat(chunks).toString();
  }
  if (typeof data === 'string') data = JSON.parse(data);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new RequestError('Invalid submission.');
  return data as Fields;
}

export default async function abstracts(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (!abstractsOpen) {
    if (req.method === 'GET') {
      res.end(JSON.stringify({ available: false, preview: false }));
      return;
    }
    // Closed (P0.1b): refuse every action before the database or the request body is touched.
    res.statusCode = 503;
    res.end(JSON.stringify({ error: 'Abstract submission is not open yet.' }));
    return;
  }
  try {
    const pool = database();
    if (req.method === 'GET') {
      if (pool) await pool.query('SELECT id FROM ispae_2027.abstracts LIMIT 0');
      res.end(JSON.stringify({ available: Boolean(pool), preview: process.env.ISPAE_PREVIEW === 'true' }));
      return;
    }
    if (req.method !== 'POST') throw new RequestError('Unsupported request.', 405);
    if (!pool) throw new RequestError('Submissions are currently unavailable.', 503);
    const result = await handle(pool, await readRequest(req), req, res);
    res.end(JSON.stringify(result));
  } catch (error) {
    const failure = error instanceof RequestError ? error
      : error instanceof SyntaxError ? new RequestError('Invalid request.')
      : new RequestError('The abstract service is unavailable. Please retry shortly.', 503);
    res.statusCode = failure.status;
    res.end(JSON.stringify({ error: failure.message }));
  }
}
