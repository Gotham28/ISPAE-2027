import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CERTIFICATE_MAX_BYTES, certificateFormat } from '../src/config/certificate.js';

// A stand-in for the database: it keeps the queries and answers like the tables would. tests/payments.mjs uses a real one.
const db = vi.hoisted(() => ({ queries: [] as [string, unknown[]][], missing: false, file: undefined as unknown }));
vi.mock('./payments.js', () => {
  const query = async (sql: string, values: unknown[] = []) => {
    db.queries.push([sql, values]);
    if (sql.includes('registration_certificates')) {
      if (db.missing) throw Object.assign(new Error('missing'), { code: '42P01' });
      return { rows: db.file ? [db.file] : [], rowCount: 1 };
    }
    if (sql.includes('INSERT INTO registrations')) return { rowCount: 1, rows: [{ id: '7', referenceCode: values[0], category: values[7] }] };
    return { rowCount: 1, rows: [{ uses: 1 }] };
  };
  return { database: () => ({ query, connect: async () => ({ query, release() {} }) }), paymentAction: vi.fn(), webhook: vi.fn() };
});
vi.mock('./email.js', () => ({ queueRegistrationEmail: async () => null, emailSettings: () => null, deliver: vi.fn(), inBackground: vi.fn() }));

const { register } = await import('./registerHandler.js');
const { handlePayment } = await import('./paymentHandler.js');
const key = 'k'.repeat(32);
const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(CERTIFICATE_MAX_BYTES - 9, 255)]);
const reference = 'ISPAE27-' + 'A'.repeat(24);

beforeEach(() => {
  Object.assign(db, { queries: [], missing: false, file: undefined });
  for (const name of ['PAYMENT_MODE', 'VERCEL', 'VERCEL_ENV']) vi.stubEnv(name, undefined);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** Sent as a stream of bytes, as a browser does. */
async function send(fields: object) {
  const body = JSON.stringify({
    action: 'register', name: 'Sample', email: 'sample@example.org', contactNo: '9999999999', designation: 'Resident',
    institution: 'Hospital', stateCity: 'Kochi', category: 'Trainees / PGs', dietary: 'Veg', ...fields,
  });
  let text = '';
  const req = Object.assign(Readable.from([Buffer.from(body)]), { method: 'POST', headers: { 'content-type': 'application/json' } });
  const res = { statusCode: 0, setHeader() {}, end(value: string) { text = value; } };
  await register(req as unknown as IncomingMessage, res as unknown as ServerResponse);
  return { status: res.statusCode, ...JSON.parse(text) };
}
const saved = (table: string) => db.queries.filter(([sql]) => sql.includes('INSERT INTO ' + table));

it('knows a certificate by its content and size', () => {
  expect(certificateFormat(pdf)).toBe('pdf');
  expect(certificateFormat(Buffer.concat([pdf, Buffer.alloc(1)]))).toBeUndefined();
  expect(certificateFormat(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
  expect(certificateFormat(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('png');
  for (const other of ['', '%PDF', '<svg onload=alert(1)>', 'GIF89a']) expect(certificateFormat(Buffer.from(other))).toBeUndefined();
});

it('registers a trainee only with a certificate, and keeps the exact file', async () => {
  for (const certificate of [undefined, '', 5, Buffer.from('<html>').toString('base64'), Buffer.concat([pdf, Buffer.alloc(9)]).toString('base64')]) {
    const refused = await send({ certificate });
    expect(refused.status).toBe(400);
    expect(refused.error).toMatch(/Head of Department/);
  }
  expect(saved('registrations')).toHaveLength(0);
  expect((await send({ certificate: pdf.toString('base64') })).status).toBe(201);
  const [[, [id, document, format]]] = saved('registration_certificates');
  expect([id, format, pdf.equals(document as Buffer)]).toEqual(['7', 'pdf', true]);
  expect(db.queries.at(-1)![0]).toBe('COMMIT');
});

it('asks no other category for one, and keeps the limit on the other fields', async () => {
  expect((await send({ category: 'Non ISPAE Member', certificate: pdf.toString('base64') })).status).toBe(201);
  expect(saved('registration_certificates')).toHaveLength(0);
  expect(await send({ category: 'Non ISPAE Member', extra: 'x'.repeat(17000) })).toMatchObject({ status: 400, error: 'Registration request too large.' });
});

it('saves nothing of a trainee while the table is missing, and other categories still register', async () => {
  db.missing = true;
  const refused = await send({ certificate: pdf.toString('base64') });
  expect(refused.status).toBe(503);
  expect(refused.error).toMatch(/nothing was registered or charged/);
  expect(db.queries.at(-1)![0]).toBe('ROLLBACK');
  expect((await send({ category: 'Non ISPAE Member' })).status).toBe(201);
});

it('opens a certificate only for the organiser key', async () => {
  vi.stubEnv('PAYMENT_ADMIN_TOKEN', key);
  vi.stubEnv('PAYMENT_MODE', 'test');
  const open = (token: string, ref = reference) => handlePayment(new Request('http://localhost/api/payments/certificate', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ ref }),
  }));
  db.file = { document: pdf, format: 'pdf' };
  expect((await open('wrong')).status).toBe(401);
  expect(db.queries).toHaveLength(0);
  const file = await open(key);
  expect(file.status).toBe(200);
  expect(file.headers.get('content-disposition')).toBe(`attachment; filename="${reference}.pdf"`);
  expect(pdf.equals(Buffer.from(await file.arrayBuffer()))).toBe(true);
  expect((await open(key, 'x"; y')).status).toBe(400);
  db.file = undefined;
  expect((await open(key)).status).toBe(404);
});
