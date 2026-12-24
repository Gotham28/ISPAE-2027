import { localTestDatabase } from './localTestDatabase';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client, Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { abstractCategories, acceptsRevisions, daysToNotify, declarations, submissionWindow } from '../src/data/abstracts';
import { draftsOf } from '../src/abstractClient';
import type { EmailOverview, FacultyOverview } from '../src/data/abstracts';
import { ABSTRACT_DAILY_LIMIT, deliver, SHARED_DAILY_LIMIT, type EmailSettings } from './email';

/** Work that the server does after it has answered. */
const background = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock('@vercel/functions', () => ({ waitUntil: (work: Promise<unknown>) => { background.push(work); } }));

const gates = vi.hoisted(() => ({ abstractPortalOpen: true, abstractSubmissionsOpen: true }));
/** Most tests need more abstracts than one registration may send. */
const limit = vi.hoisted(() => ({ real: 0, now: 1000, rejectedCount: true }));
/** The real dates, and the ones in use. Most tests run without dates. */
const dates = vi.hoisted(() => ({ real: { opens: '', deadline: '' }, opens: '', deadline: '', revisions: '' }));
vi.mock('../src/config/event.js', async original => {
  const event = await original<typeof import('../src/config/event')>();
  limit.real = event.ABSTRACTS_PER_REGISTRATION;
  dates.real = { opens: event.ABSTRACT_OPENS_ISO, deadline: event.ABSTRACT_DEADLINE_ISO };
  expect(event.ABSTRACT_REVISIONS_UNTIL_ISO).toBe('');
  expect(event.REJECTED_ABSTRACTS_COUNT).toBe(true);
  return { ...event, get ABSTRACTS_PER_REGISTRATION() { return limit.now; }, get REJECTED_ABSTRACTS_COUNT() { return limit.rejectedCount; },
    get ABSTRACT_OPENS_ISO() { return dates.opens; }, get ABSTRACT_DEADLINE_ISO() { return dates.deadline; },
    get ABSTRACT_REVISIONS_UNTIL_ISO() { return dates.revisions; }, EVENT_GATES: Object.assign(gates, { ...event.EVENT_GATES, ...gates }) };
});

/** The passkey mathematics belongs to the library. Here an answer is good if it names the challenge of its own sign-in. */
vi.mock('@simplewebauthn/server', async original => {
  const library = await original<typeof import('@simplewebauthn/server')>();
  type Attempt = { response: { id: string; answer: string }; expectedChallenge: string };
  return {
    ...library,
    verifyRegistrationResponse: async ({ response, expectedChallenge }: Attempt) => ({
      verified: response.answer === expectedChallenge, registrationInfo: { credential: { id: response.id, publicKey: new Uint8Array(1), counter: 0 } },
    }),
    verifyAuthenticationResponse: async ({ response, expectedChallenge }: Attempt) => {
      await passkey.meanwhile();
      return { verified: response.answer === expectedChallenge, authenticationInfo: { newCounter: 0 } };
    },
  };
});
/** Runs between the check of a passkey and the start of the session. */
const passkey = vi.hoisted(() => ({ meanwhile: async () => {} }));

const origin = 'http://localhost:4187';
type Reply = { status: number; body: Record<string, unknown> & Record<string, never>[]; text: string };

const jar: Record<string, string> = {};

async function call(action: string, data: object = {}, token = '', method = 'POST'): Promise<Reply> {
  const { default: handler } = await import('../api/abstracts');
  let text = '';
  const res = { statusCode: 200, setHeader(name: string, value: string[]) {
    if (name === 'Set-Cookie') for (const cookie of value) Object.assign(jar, { [cookie.split('=')[0].slice(12)]: cookie.split(/[=;]/)[1] });
  }, end(value: string) { text = value; } };
  const req = {
    method, body: { ...data, action },
    headers: { 'content-type': 'application/json', origin, host: 'localhost:4187', cookie: `ispae-local-session=${token}; ispae-local-challenge=${jar.challenge}` },
  };
  await handler(req as unknown as IncomingMessage, res as unknown as ServerResponse);
  return { status: res.statusCode, body: JSON.parse(text), text };
}

describe('remarks not sent yet', () => {
  it('stay for the same person, and are gone once someone else signs in', () => {
    draftsOf(1).set('12 2 remarks', 'Private remark');
    expect(draftsOf(1).get('12 2 remarks')).toBe('Private remark');
    expect(draftsOf(2).size).toBe(0);
    expect(draftsOf(1).size).toBe(0);
  });
});

describe('abstract dates', () => {
  it('refuse when they cannot be read, and set no limit when empty', () => {
    const now = Date.parse('2027-06-01T00:00:00Z');
    expect(submissionWindow(now, '', '')).toBe('open');
    expect(submissionWindow(now, 'March', '')).toBe('early');
    expect(submissionWindow(now, '', 'end of June')).toBe('over');
    expect(acceptsRevisions(now, '')).toBe(true);
    expect(acceptsRevisions(now, 'June')).toBe(false);
  });

  it('count the days to 31 August in India, and see the day after as late', () => {
    expect(daysToNotify(Date.parse('2027-08-02T00:00:00+05:30'))).toBe(29);
    expect(daysToNotify(Date.parse('2027-08-31T00:00:00+05:30'))).toBe(0);
    expect(daysToNotify(Date.parse('2027-08-31T23:59:59+05:30'))).toBe(0);
    expect(daysToNotify(Date.parse('2027-09-01T00:00:00+05:30'))).toBe(-1);
    expect(daysToNotify(0, '')).toBeNull();
  });
});

// Needs a server on this computer, never the real one. The tests make and remove a database of their own.
const url = localTestDatabase(process.env.TEST_DATABASE_URL);

describe.skipIf(!url)('abstract workflow', () => {
  const name = 'ispae_workflow_test_' + process.pid;
  const own = url ? Object.assign(new URL(url), { pathname: '/' + name }).href : '';
  const sql = (file: string) => pool.query(readFileSync(file, 'utf8'));
  const rows = async (query: string, values: unknown[] = []) => (await pool.query(query, values)).rows;
  let pool: Pool;

  async function admin(command: string) {
    const client = new Client({ connectionString: url });
    await client.connect();
    await client.query(command);
    await client.end();
  }

  beforeAll(async () => {
    await admin(`CREATE DATABASE ${name}`);
    process.env.DATABASE_URL = own;
    process.env.ISPAE_ORIGIN = origin;
    pool = new Pool({ connectionString: own });
    pool.on('error', () => {}); // The database is dropped at the end while the handler still holds connections.
  });
  afterAll(async () => {
    await pool.end();
    await admin(`DROP DATABASE ${name} WITH (FORCE)`);
  });
  beforeEach(async () => {
    gates.abstractPortalOpen = gates.abstractSubmissionsOpen = true;
    Object.assign(limit, { now: 1000, rejectedCount: true });
    Object.assign(dates, { opens: '', deadline: '', revisions: '' });
    passkey.meanwhile = async () => {};
    await pool.query('DROP SCHEMA IF EXISTS ispae_2027 CASCADE; DROP TABLE IF EXISTS registrations CASCADE');
    for (const file of [
      'db/schema.sql', 'database/abstracts.sql', 'database/reviewers.sql', 'database/emails.sql', 'database/abstract-workflow.sql',
      'database/abstract-emails.sql',
    ]) await sql(file);
    await pool.query(`
      INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary)
      VALUES ('ISPAE27-AAAAAAAAAAAAAAAAAAAAAAAA', 'Asha Nair', 'asha@example.org', '9', 'Doctor', 'Secret Hospital', 'Kochi', 'ISPAE Member', 'Veg'),
             ('ISPAE27-BBBBBBBBBBBBBBBBBBBBBBBB', 'Binu Das', 'binu@example.org', '9', 'Doctor', 'Other Hospital', 'Kochi', 'ISPAE Member', 'Veg')`);
    await pool.query("INSERT INTO ispae_2027.paid_registrations (registration_id, source) SELECT id, 'test' FROM registrations");
  });

  /** An enrolled person with a live session. The passkey exchange itself is covered by the browser run. */
  async function person(role: 'coordinator' | 'faculty', label: string) {
    const [{ id }] = await rows(`
      INSERT INTO ispae_2027.reviewers (origin, email, name, role, credential_id, public_key)
      VALUES ($1, $2, $3, $4, $5, '\\x00') RETURNING id`, [origin, label.toLowerCase() + '@kape.test', 'Dr ' + label, role, randomUUID()]);
    const token = randomUUID();
    await pool.query('INSERT INTO ispae_2027.review_sessions (token_hash, reviewer_id) VALUES ($1, $2)',
      [createHash('sha256').update(token).digest('hex'), id]);
    return { id: id as number, token };
  }
  const pdf = (text: string) => Buffer.from('%PDF-1.7 ' + text).toString('base64');
  const content = {
    title: 'Growth hormone outcomes', authors: 'Asha Nair, Ravi Menon', institution: 'Secret Hospital',
    category: abstractCategories[1], preferred_format: 'Oral', body: 'Background Methods Results Conclusion', declarations,
  };
  const entry = { ...content, reference: 'ispae27-aaaaaaaaaaaaaaaaaaaaaaaa', email: 'ASHA@example.org' };
  async function submit(extra: object = {}) {
    const code = randomUUID();
    const reply = await call('submit', { ...entry, code, ...extra });
    expect(reply.status, reply.text).toBe(200);
    return { code, id: Number(reply.body.id), version: Number(reply.body.version) };
  }
  async function people() {
    return { c: await person('coordinator', 'Cora'), a: await person('faculty', 'Alex'), b: await person('faculty', 'Bala') };
  }
  /** The two steps of a passkey sign-in, or of an enrolment with an invitation. Gives the session token. */
  async function signIn(id: string, invite?: string) {
    const { body } = await call('begin', { invite });
    const reply = await call('finish', { response: { id, answer: body.challenge } });
    return { status: reply.status, token: jar.session };
  }
  /** What a coordinator sees on the two staff tabs. */
  const emailList = async (token: string) => (await call('emails', {}, token)).body as unknown as EmailOverview;
  const faculty = async (token: string) => (await call('faculty', {}, token)).body as unknown as FacultyOverview;
  /** Waits until `count` statements wait for a lock in this database. */
  async function waiting(count: number) {
    for (let i = 0; i < 100; i++) {
      const [{ n }] = await rows("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'");
      if (n >= count) return;
      await new Promise(done => setTimeout(done, 20));
    }
    throw new Error('Nothing waited for the lock.');
  }
  const organiser = (...words: string[]) => execFileSync(process.execPath, ['database/reviewer.mjs', ...words], { encoding: 'utf8', stdio: 'pipe' });
  const state = async (id: number) => (await rows('SELECT status, version, assignee_id, feedback FROM ispae_2027.abstracts WHERE id=$1', [id]))[0];

  describe('submission', () => {
    it('needs a registration reference together with its own email', async () => {
      for (const wrong of [{ reference: 'ISPAE27-000000000000000000000000' }, { email: 'binu@example.org' }, { email: 'new@example.org' }]) {
        expect((await call('submit', { ...entry, code: randomUUID(), ...wrong })).status).toBe(403);
      }
      expect(await rows('SELECT 1 FROM ispae_2027.abstracts')).toHaveLength(0);
      expect(await rows('SELECT 1 FROM ispae_2027.abstract_history')).toHaveLength(0);
    });

    it('refuses the numbered references of imported registrations, which anyone could guess', async () => {
      await pool.query("UPDATE registrations SET reference_code='ISPAE27-0001' WHERE email='asha@example.org'");
      const reply = await call('submit', { ...entry, code: randomUUID(), reference: 'ISPAE27-0001' });
      expect([reply.status, reply.body.error]).toEqual([403, expect.stringMatching(/^No registration matches/)]);
    });

    it('revokes unused faculty invitations by their latest issuer when a coordinator loses access', async () => {
      const { c } = await people();
      const other = await person('coordinator', 'Dora');
      const first = await call('invite', { name: 'first', email: 'first@kape.test' }, c.token);
      await call('invite', { name: 'second', email: 'second@kape.test' }, c.token);
      const second = await call('invite', { name: 'second', email: 'second@kape.test' }, other.token);
      const output = organiser('revoke', 'cora@kape.test');
      expect(output).toContain('first@kape.test');
      expect(output).not.toContain('second@kape.test');
      expect(await rows("SELECT email, active, invite_hash IS NOT NULL AS invited FROM ispae_2027.reviewers WHERE email IN ('first@kape.test', 'second@kape.test') ORDER BY email")).toEqual([
        { email: 'first@kape.test', active: false, invited: false },
        { email: 'second@kape.test', active: true, invited: true },
      ]);
      expect((await call('begin', { invite: first.body.invite })).status).toBe(403);
      expect((await call('begin', { invite: second.body.invite })).status).toBe(200);
    });

    it('accepts no abstract and no sign-in when attempts cannot be counted', async () => {
      await pool.query('ALTER TABLE ispae_2027.form_use RENAME TO form_use_away');
      try {
        expect((await call('submit', { ...entry, code: randomUUID() })).status).toBe(503);
        expect((await call('begin')).status).toBe(503);
      } finally {
        await pool.query('ALTER TABLE ispae_2027.form_use_away RENAME TO form_use');
      }
      expect(await rows('SELECT 1 FROM ispae_2027.abstracts')).toHaveLength(0);
    });

    it('works while registration is closed and stores the registered email', async () => {
      const { EVENT_GATES } = await import('../src/config/event.js');
      expect(EVENT_GATES.registrationOpen).toBe(false);
      const { code } = await submit();
      expect((await call('status', { code })).body).toMatchObject({ status: 'Submitted', email: 'asha@example.org' });
    });

    it('checks authors, words, declarations, category, format and attachment on the server', async () => {
      const bad = [
        { authors: 'Presenter\nA\nB\nC\nD\nE\nF' },
        { body: 'word '.repeat(301) }, { declarations: declarations.slice(1) }, { declarations: undefined },
        { category: 'Z. Other' }, { preferred_format: 'Video' }, { title: ' ' }, { format: 'pdf', document: 'AAAA' },
      ];
      for (const extra of bad) expect((await call('submit', { ...entry, code: randomUUID(), ...extra })).status).toBe(400);
      await submit({ authors: 'Presenter\nA\nB\nC\nD\nE', body: 'word '.repeat(300) });
    });

    it('returns the first receipt for a repeated request', async () => {
      const { code, id } = await submit();
      const again = await call('submit', { ...entry, code });
      expect(again.body.id).toBe(id);
      expect((await call('submit', { ...entry, code, title: 'Other' })).status).toBe(409);
      expect(await rows('SELECT 1 FROM ispae_2027.abstract_history')).toHaveLength(1);
    });

    it('accepts two abstracts for one registration, also when more arrive together', async () => {
      expect(limit.real).toBe(2);
      limit.now = limit.real;
      const codes = Array.from({ length: 8 }, () => randomUUID());
      const replies = await Promise.all(codes.map(code => call('submit', { ...entry, code })));
      expect(replies.map(reply => reply.status).sort()).toEqual([200, 200, 403, 403, 403, 403, 403, 403]);
      expect(replies.find(reply => reply.status === 403)!.body.error).toMatch(/already has 2 abstracts/);
      const first = replies.findIndex(reply => reply.status === 200);
      const again = await call('submit', { ...entry, code: codes[first] });
      expect([again.status, again.body.id]).toEqual([200, replies[first].body.id]);
      expect((await call('submit', { ...entry, code: codes[first], title: 'Other' })).status).toBe(409);
      await submit({ reference: 'ISPAE27-BBBBBBBBBBBBBBBBBBBBBBBB', email: 'binu@example.org' });
      expect(await rows('SELECT 1 FROM ispae_2027.abstracts')).toHaveLength(3);
    });

    it('counts a rejected abstract, until that setting is changed', async () => {
      const { c, a } = await people();
      limit.now = limit.real;
      const { id, version } = await submit();
      await submit();
      await call('assign', { id, version, faculty: a.id }, c.token);
      expect((await call('decide', { id, version: 2, decision: 'Rejected', feedback: 'No results' }, a.token)).status).toBe(200);
      expect((await call('submit', { ...entry, code: randomUUID() })).status).toBe(403);
      limit.rejectedCount = false;
      await submit();
      expect((await call('submit', { ...entry, code: randomUUID() })).status).toBe(403);
    });

    it('needs a confirmed payment, and tells only the holder of the reference and email', async () => {
      const { c, a } = await people();
      const { code, id, version } = await submit();
      await pool.query('DELETE FROM ispae_2027.paid_registrations');
      const refused = await call('submit', { ...entry, code: randomUUID() });
      expect([refused.status, refused.body.error]).toEqual(
        [403, 'Your registration was found, but its payment is not confirmed yet. You can submit once it is.']);
      for (const wrong of [{ email: 'binu@example.org' }, { reference: 'ISPAE27-000000000000000000000000' }]) {
        const reply = await call('submit', { ...entry, code: randomUUID(), ...wrong });
        expect([reply.status, reply.body.error]).toEqual([403, expect.stringMatching(/^No registration matches/)]);
      }
      expect(await rows('SELECT 1 FROM ispae_2027.abstracts')).toHaveLength(1);
      // Status and revisions go on.
      await call('assign', { id, version, faculty: a.id }, c.token);
      await call('decide', { id, version: 2, decision: 'Returned', feedback: 'Fix' }, a.token);
      expect((await call('status', { code })).status).toBe(200);
      expect((await call('revise', { ...content, code, version: 3 })).status).toBe(200);
      await pool.query("INSERT INTO ispae_2027.paid_registrations (registration_id, source) SELECT id, 'test' FROM registrations WHERE reference_code='ISPAE27-AAAAAAAAAAAAAAAAAAAAAAAA'");
      await submit();
      expect((await call('submit', { ...entry, code: randomUUID(), reference: 'ISPAE27-BBBBBBBBBBBBBBBBBBBBBBBB', email: 'binu@example.org' })).status).toBe(403);
    });

    describe('dates in India', () => {
      beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); });
      const at = (time: string) => vi.setSystemTime(Date.parse(time));
      afterEach(() => { vi.useRealTimers(); });

      it('opens on 1 March 2027 at 00:00 and closes after 15 August 2027, 23:59:59', async () => {
        Object.assign(dates, dates.real);
        const attempt = async (time: string) => {
          at(time);
          const reply = await call('submit', { ...entry, code: randomUUID() });
          const { submissions, window } = (await call('', {}, '', 'GET')).body as Record<string, unknown>;
          return [reply.status, reply.body.error, submissions, window];
        };
        const early = [403, 'Abstract submission opens on 1 March 2027.', false, 'early'];
        const over = [403, 'Abstract submission closed on 15 August 2027.', false, 'over'];
        const open = [200, undefined, true, 'open'];
        expect(await attempt('2027-02-28T23:59:59.999+05:30')).toEqual(early);
        expect(await attempt('2027-02-28T18:30:00Z')).toEqual(open); // 1 March 00:00 in India.
        expect(await attempt('2027-08-15T23:59:59+05:30')).toEqual(open);
        expect(await attempt('2027-08-15T18:29:59.999Z')).toEqual(open);
        expect(await attempt('2027-08-16T00:00:00+05:30')).toEqual(over);
        at('2027-06-01T00:00:00Z');
        gates.abstractSubmissionsOpen = false; // A closed switch wins over the dates.
        expect((await call('submit', { ...entry, code: randomUUID() })).body.error).toBe('New abstracts are not being accepted.');
      });

      it('takes revisions and decisions after both dates, until a last date for revisions is set', async () => {
        const { c, a } = await people();
        const { code, id, version } = await submit();
        Object.assign(dates, dates.real);
        at('2027-10-05T00:00:00Z');
        const { token } = c;
        expect((await call('assign', { id, version, faculty: a.id }, token)).status).toBe(200);
        expect((await call('decide', { id, version: 2, decision: 'Returned', feedback: 'Fix' }, a.token)).status).toBe(200);
        dates.revisions = '2027-10-04T23:59:59+05:30';
        expect((await call('revise', { ...content, code, version: 3 })).body.error).toBe('Revisions are no longer being accepted.');
        dates.revisions = '';
        expect((await call('revise', { ...content, code, version: 3 })).status).toBe(200);
      });
    });

    it('accepts twenty abstracts and sixty sign-ins an hour from one connection, each with its own count', async () => {
      for (let i = 0; i < 20; i++) await submit();
      const refused = await call('submit', { ...entry, code: randomUUID() });
      expect([refused.status, refused.body.error]).toEqual([429, 'Too many attempts from this connection. Please try again in an hour.']);
      expect((await call('begin')).status).toBe(200);
      await pool.query('UPDATE ispae_2027.form_use SET uses=60 WHERE uses=1');
      expect((await call('begin')).status).toBe(429);
      expect(await rows('SELECT 1 FROM ispae_2027.review_challenges')).toHaveLength(1);
      expect(JSON.stringify(await rows('SELECT * FROM ispae_2027.form_use'))).not.toMatch(/unknown|abstract|sign-in/);
      await pool.query("UPDATE ispae_2027.form_use SET hour=hour - interval '1 hour'");
      await submit();
    });

    it('closes new submissions without closing the portal, and the portal closes everything', async () => {
      const { c, a } = await people();
      const { code, id, version } = await submit();
      await call('assign', { id, version, faculty: a.id }, c.token);
      gates.abstractSubmissionsOpen = false;
      expect((await call('submit', { ...entry, code: randomUUID() })).status).toBe(403);
      expect((await call('', {}, '', 'GET')).body).toMatchObject({ available: true, submissions: false });
      expect((await call('decide', { id, version: 2, decision: 'Returned', feedback: 'Fix' }, a.token)).status).toBe(200);
      expect((await call('revise', { ...content, code, version: 3 })).status).toBe(200);
      gates.abstractPortalOpen = false;
      for (const action of ['submit', 'status', 'revise', 'session', 'begin', 'list', 'open', 'decide', 'download']) {
        expect((await call(action, { code, id }, c.token)).status).toBe(503);
      }
      expect((await call('', {}, '', 'GET')).body).toMatchObject({ available: false, submissions: false });
    });
  });

  describe('permissions', () => {
    const staffActions = ['list', 'open', 'decide', 'hand-back', 'assign', 'reassign', 'reopen', 'download', 'faculty', 'invite', 'deactivate', 'emails', 'resend'];

    it('gives signed-out users nothing', async () => {
      const { a } = await people();
      const { id, version } = await submit();
      const data = { id, version, faculty: a.id, decision: 'Returned', feedback: 'x', reason: 'x', name: 'X', email: 'x@y.test' };
      for (const token of ['', 'wrong']) {
        for (const action of staffActions) {
          const reply = await call(action, data, token);
          expect([action, reply.status]).toEqual([action, 401]);
          expect(Object.keys(reply.body)).toEqual(['error']);
        }
      }
      expect((await call('session')).body).toEqual({ expires: null });
      expect(await state(id)).toMatchObject({ status: 'Submitted', version: 1 });
    });

    it('keeps an abstract from every faculty member but the assigned one', async () => {
      const { c, a, b } = await people();
      const { id, version } = await submit({ format: 'pdf', document: pdf('x') });
      expect((await call('list', {}, a.token)).body).toEqual([]);
      expect((await call('open', { id }, a.token)).status).toBe(404);
      await call('assign', { id, version, faculty: b.id }, c.token);
      expect((await call('list', {}, a.token)).body).toEqual([]);
      expect((await call('open', { id }, a.token)).status).toBe(404);
      expect((await call('download', { id, version: 2 }, a.token)).status).toBe(403);
      expect((await call('decide', { id, version: 2, decision: 'Accepted (oral)' }, a.token)).status).toBe(409);
      expect((await call('hand-back', { id, version: 2 }, a.token)).status).toBe(409);
      expect(await state(id)).toMatchObject({ status: 'With faculty', version: 2, assignee_id: b.id });
      expect((await call('list', {}, b.token)).body).toHaveLength(1);
      expect((await call('open', { id }, b.token)).status).toBe(200);
    });

    it('refuses coordinator actions to faculty, and decisions to coordinators', async () => {
      const { c, a, b } = await people();
      const { id, version } = await submit();
      for (const action of ['assign', 'reassign', 'reopen', 'download', 'faculty', 'invite', 'deactivate', 'emails', 'resend']) {
        const reply = await call(action, { id, version, faculty: a.id, reason: 'x', name: 'X', email: 'x@y.test' }, a.token);
        expect([action, reply.status]).toEqual([action, 403]);
      }
      await call('assign', { id, version, faculty: b.id }, c.token);
      expect((await call('decide', { id, version: 2, decision: 'Accepted (oral)' }, c.token)).status).toBe(403);
      expect((await call('hand-back', { id, version: 2 }, c.token)).status).toBe(403);
      expect(await rows('SELECT 1 FROM ispae_2027.reviewers')).toHaveLength(3);
    });

    it('refuses assignment to a coordinator, an unknown person or another site’s account', async () => {
      const { c, a } = await people();
      const { id, version } = await submit();
      await pool.query("UPDATE ispae_2027.reviewers SET origin='https://other.test' WHERE id=$1", [a.id]);
      for (const faculty of [c.id, 9999, a.id]) expect((await call('assign', { id, version, faculty }, c.token)).status).toBe(409);
      expect((await call('assign', { id, version }, c.token)).status).toBe(400);
    });

    it('never sends faculty the author, institution, email or attachment', async () => {
      const { c, a } = await people();
      const { code, id, version } = await submit({ format: 'pdf', document: pdf('Asha') });
      const replies = [await call('session', {}, a.token)];
      const step = async (action: string, data: object) => {
        const reply = await call(action, { id, ...data }, a.token);
        expect(reply.status, reply.text).toBe(200);
        replies.push(reply);
      };
      await call('assign', { id, version, faculty: a.id }, c.token);
      await step('list', {});
      await step('open', {});
      await step('decide', { version: 2, decision: 'Returned', feedback: 'Add numbers' });
      await step('list', {});
      await step('open', {});
      await call('revise', { ...content, code, version: 3 });
      await step('open', {});
      expect(replies.at(-1)!.body.feedback).toBe('Add numbers');
      await step('hand-back', { version: 4, reason: 'Same unit' });
      replies.push(await call('download', { id, version: 5 }, a.token), await call('open', { id }, a.token));
      for (const reply of replies) {
        expect(reply.text).not.toMatch(/asha|ravi|nair|menon|secret|hospital|example\.org|pdf|JVBER/i);
        expect(reply.text).not.toMatch(/"(authors|institution|email|format|document|registration_id|code_hash|history)"/);
      }
    });

    it('ends access of a deactivated person on their next request', async () => {
      const { c, a, b } = await people();
      const { id, version } = await submit();
      await call('assign', { id, version, faculty: a.id }, c.token);
      expect((await call('deactivate', { id: a.id }, c.token)).status).toBe(200);
      for (const action of ['list', 'open', 'decide']) {
        expect((await call(action, { id, version: 2, decision: 'Accepted (oral)' }, a.token)).status).toBe(401);
      }
      const seen = (await call('open', { id }, c.token)).body;
      expect(seen).toMatchObject({ status: 'With faculty', assignee_name: 'Dr Alex', assignee_active: false });
      const other = await submit();
      expect((await call('assign', { id: other.id, version: 1, faculty: a.id }, c.token)).status).toBe(409);
      expect((await call('reassign', { id, version: 2, faculty: b.id }, c.token)).status).toBe(200);
      // Coordinators cannot remove each other in the browser.
      expect((await call('deactivate', { id: c.id }, c.token)).status).toBe(409);
    });

    it('checks the live role again while reading and saving', async () => {
      const { c, a, b } = await people();
      const { id, version } = await submit({ format: 'pdf', document: pdf('x') });
      await call('assign', { id, version, faculty: a.id }, c.token);
      const { decideAbstract, facultyOpen, abstractDocument, assignAbstract, coordinatorList, coordinatorOpen } = await import('./abstractWorkflow');
      const as = (who: { id: number }, role: 'coordinator' | 'faculty') => ({ id: who.id, name: '', role, origin });
      const off = (who: { id: number }) =>
        pool.query('UPDATE ispae_2027.reviewers SET active=false, credential_id=NULL, public_key=NULL WHERE id=$1', [who.id]);
      const coordinator = as(c, 'coordinator');
      // Everything else about each request is right, so only the live role can refuse it.
      expect((await abstractDocument(pool, coordinator, id, 2)).document).toBe(pdf('x'));
      await off(c);
      await expect(assignAbstract(pool, coordinator, id, 2, b.id, true)).rejects.toMatchObject({ status: 409 });
      await expect(abstractDocument(pool, coordinator, id, 2)).rejects.toMatchObject({ status: 409 });
      await expect(coordinatorOpen(pool, coordinator, id)).rejects.toMatchObject({ status: 404 });
      expect(await coordinatorList(pool, coordinator)).toEqual([]);
      await expect(abstractDocument(pool, as(b, 'coordinator'), id, 2)).rejects.toMatchObject({ status: 409 });
      expect((await facultyOpen(pool, as(a, 'faculty'), id)).id).toBe(id);
      await off(a);
      await expect(decideAbstract(pool, as(a, 'faculty'), id, 2, 'Accepted (oral)', '')).rejects.toMatchObject({ status: 409 });
      await expect(facultyOpen(pool, as(a, 'faculty'), id)).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('permissions of a removed coordinator', () => {
    it('ends access on the next request, by command line', async () => {
      const c = await person('coordinator', 'Cora');
      const { id } = await submit();
      expect((await call('open', { id }, c.token)).status).toBe(200);
      const output = organiser('revoke', 'cora@kape.test');
      expect(output).toContain(`Database: ${new URL(process.env.TEST_DATABASE_URL!).hostname}/${name}`);
      expect(output).not.toMatch(/tester|postgresql/);
      // A mistyped address is refused without repeating it, because it holds the password.
      for (const address of ['postgres://user:secret/word@localhost/db', 'user:secret@localhost/db', 'postgres:user:secret@localhost/db',
        'postgres://user:123/secret@localhost/db', 'postgres://user:pa@secret/word@localhost/db', 'postgres://user:1#secret@localhost/db',
        'postgres://user:12/secret?x@localhost/db', 'postgres://user:/secret?@localhost/db', 'postgres://user:p@secret/x?@localhost/db']) {
        const mistyped = spawnSync(process.execPath, ['database/reviewer.mjs', 'list'], { encoding: 'utf8', env: { ...process.env, DATABASE_URL: address } });
        expect(mistyped.status, address).toBe(1);
        expect(mistyped.stderr).toMatch(/not a valid address/);
        expect(mistyped.stdout + mistyped.stderr).not.toMatch(/user|secret|word@/);
      }
      for (const action of ['list', 'open', 'emails']) expect((await call(action, { id }, c.token)).status).toBe(401);
      expect(await rows('SELECT 1 FROM ispae_2027.review_sessions')).toHaveLength(0);
      expect(await rows('SELECT event, actor_id FROM ispae_2027.account_events')).toEqual([{ event: 'deactivated', actor_id: null }]);
    });

    it('refuses a session of a deactivated coordinator even if it were left behind', async () => {
      const c = await person('coordinator', 'Cora');
      await pool.query('UPDATE ispae_2027.reviewers SET active=false, credential_id=NULL, public_key=NULL');
      for (const action of ['list', 'faculty', 'emails', 'invite']) expect((await call(action, {}, c.token)).status).toBe(401);
    });
  });

  describe('status changes', () => {
    /** Bring a new abstract to each status, then try every action on it. */
    const moves: Record<string, { by: 'c' | 'a'; data?: object; from: string[]; to: string }> = {
      assign: { by: 'c', from: ['Submitted'], to: 'With faculty' },
      reassign: { by: 'c', from: ['With faculty'], to: 'With faculty' },
      reopen: { by: 'c', data: { reason: 'New facts' }, from: ['Accepted (oral)', 'Accepted (e-poster)', 'Rejected'], to: 'With faculty' },
      'hand-back': { by: 'a', data: { reason: 'Colleague' }, from: ['With faculty'], to: 'Submitted' },
    };
    const outcomes = ['Accepted (oral)', 'Accepted (e-poster)', 'Returned', 'Rejected'];
    const all = ['Submitted', 'With faculty', ...outcomes];

    it.each(all)('from %s, allows only what the workflow table lists', async from => {
      const { c, a, b } = await people();
      const who = { c, a };
      const prepare = async () => {
        const made = await submit();
        if (from !== 'Submitted') await call('assign', { ...made, faculty: a.id }, c.token);
        if (outcomes.includes(from)) await call('decide', { id: made.id, version: 2, decision: from, feedback: 'Because' }, a.token);
        const now = await state(made.id);
        expect(now.status).toBe(from);
        return { ...made, version: now.version as number };
      };
      const attempt = async (action: string, by: 'c' | 'a', data: object, allowed: boolean, to: string) => {
        const made = await prepare();
        const reply = await call(action, { id: made.id, version: made.version, faculty: b.id, ...data }, who[by].token);
        expect([action, reply.status]).toEqual([action, allowed ? 200 : 409]);
        expect(await state(made.id)).toMatchObject(allowed
          ? { status: to, version: made.version + 1 } : { status: from, version: made.version });
      };
      for (const [action, move] of Object.entries(moves)) {
        await attempt(action, move.by, move.data ?? {}, move.from.includes(from), move.to);
      }
      for (const decision of outcomes) await attempt('decide', 'a', { decision, feedback: 'Because' }, from === 'With faculty', decision);
      const made = await prepare();
      expect((await call('revise', { ...content, code: made.code, version: made.version })).status).toBe(from === 'Returned' ? 200 : 409);
      expect((await call('decide', { ...made, decision: 'Declined', feedback: 'x' }, a.token)).status).toBe(400);
    });

    it('refuses every change made from an earlier version, by the right person in the right status', async () => {
      const { c, a, b } = await people();
      const { code, id } = await submit();
      const old = async (action: string, data: object, token = '') => {
        const { version } = await state(id);
        for (const wrong of [version - 1, version + 1].filter(Boolean)) {
          expect([action, (await call(action, { id, ...data, version: wrong }, token)).status]).toEqual([action, 409]);
        }
        expect((await state(id)).version).toBe(version);
        expect((await call(action, { id, ...data, version }, token)).status).toBe(200);
      };
      await old('assign', { faculty: a.id }, c.token);
      await old('hand-back', {}, a.token);
      await old('assign', { faculty: b.id }, c.token);
      await old('reassign', { faculty: a.id }, c.token);
      await old('decide', { decision: 'Returned', feedback: 'x' }, a.token);
      await old('revise', { ...content, code });
      await old('decide', { decision: 'Accepted (oral)' }, a.token);
      await old('reopen', { reason: 'x' }, c.token);
    });

    it('rejects only with remarks, finally for the author, and reopens only for a coordinator with a reason', async () => {
      const { c, a } = await people();
      const { code, id, version } = await submit();
      await call('assign', { id, version, faculty: a.id }, c.token);
      for (const feedback of [undefined, '  ']) {
        expect((await call('decide', { id, version: 2, decision: 'Rejected', feedback }, a.token)).status).toBe(400);
      }
      expect((await call('decide', { id, version: 2, decision: 'Rejected', feedback: 'No results yet' }, a.token)).status).toBe(200);
      expect((await call('status', { code })).body).toMatchObject({ status: 'Rejected', feedback: 'No results yet' });
      expect((await call('revise', { ...content, code, version: 3 })).status).toBe(409);
      expect((await call('reopen', { id, version: 3, reason: 'x' }, a.token)).status).toBe(403);
      expect((await call('reopen', { id, version: 3, reason: ' ' }, c.token)).status).toBe(400);
      expect((await call('reopen', { id, version: 3, reason: 'Appeal' }, c.token)).status).toBe(200);
      expect(await state(id)).toMatchObject({ status: 'With faculty', assignee_id: a.id, feedback: '' });
      const { history } = (await call('open', { id }, c.token)).body as unknown as { history: { event: string; note: string }[] };
      expect(history.map(item => [item.event, item.note]).slice(0, 2)).toEqual([['reopened', 'Appeal'], ['rejected', 'No results yet']]);
    });

    it('gives nobody their own abstract', async () => {
      const { c, a } = await people();
      const { id, version } = await submit();
      await pool.query("UPDATE ispae_2027.reviewers SET email='asha@Example.org' WHERE id=$1", [a.id]);
      const reply = await call('assign', { id, version, faculty: a.id }, c.token);
      expect([reply.status, reply.body.error]).toEqual([400, 'This person sent the abstract. Choose someone else.']);
      expect(await state(id)).toMatchObject({ status: 'Submitted', version });
    });

    it('treats someone from an earlier website address like someone who has left', async () => {
      const { c, a } = await people();
      const { code, id, version } = await submit();
      await call('assign', { id, version, faculty: a.id }, c.token);
      await call('decide', { id, version: 2, decision: 'Returned', feedback: 'x' }, a.token);
      await pool.query("UPDATE ispae_2027.reviewers SET origin='https://old.test' WHERE id=$1", [a.id]);
      expect((await call('open', { id }, c.token)).body.assignee_active).toBe(false);
      expect((await faculty(c.token)).elsewhere).toBe(1);
      expect(organiser('list')).toMatch(/1 active accounts belong to another web address/);
      expect((await call('revise', { ...content, code, version: 3 })).body.status).toBe('Submitted');
    });

    it('sends a revision back to the same person, or to the coordinators when that person has left', async () => {
      const { c, a } = await people();
      for (const active of [true, false]) {
        const { code, id, version } = await submit();
        await call('assign', { id, version, faculty: a.id }, c.token);
        await call('decide', { id, version: 2, decision: 'Returned', feedback: 'Add numbers' }, a.token);
        if (!active) await call('deactivate', { id: a.id }, c.token);
        const reply = await call('revise', { ...content, code, version: 3, title: 'Second title', email: 'new@example.org' });
        expect(reply.body).toMatchObject({ status: active ? 'With faculty' : 'Submitted', email: 'asha@example.org', title: 'Second title' });
        expect(reply.text).not.toMatch(/Alex|kape/);
        expect((await state(id)).assignee_id).toBe(active ? a.id : null);
      }
    });

    it('needs remarks to return, a reason to reopen, and a different person to reassign', async () => {
      const { c, a } = await people();
      const { id, version } = await submit();
      await call('assign', { id, version, faculty: a.id }, c.token);
      for (const feedback of [undefined, '', '  \n ']) {
        expect((await call('decide', { id, version: 2, decision: 'Returned', feedback }, a.token)).status).toBe(400);
      }
      expect((await call('reassign', { id, version: 2, faculty: a.id }, c.token)).status).toBe(409);
      expect((await call('decide', { id, version: 2, decision: 'Accepted (e-poster)' }, a.token)).status).toBe(200);
      expect((await call('reopen', { id, version: 3, reason: ' ' }, c.token)).status).toBe(400);
      expect((await call('reopen', { id, version: 3, reason: 'Wrong format' }, c.token)).status).toBe(200);
      expect(await state(id)).toMatchObject({ status: 'With faculty', assignee_id: a.id, feedback: '' });
    });

    it('keeps old versions, attachments and remarks, and hides staff notes from the author', async () => {
      const { c, a, b } = await people();
      const { code, id, version } = await submit({ format: 'pdf', document: pdf('first') });
      await call('assign', { id, version, faculty: b.id }, c.token);
      await call('hand-back', { id, version: 2, reason: 'My own student' }, b.token);
      await call('assign', { id, version: 3, faculty: a.id }, c.token);
      await call('decide', { id, version: 4, decision: 'Returned', feedback: 'Add numbers' }, a.token);
      await call('revise', { ...content, code, version: 5, body: 'Better text', format: 'pdf', document: pdf('second') });
      await call('decide', { id, version: 6, decision: 'Accepted (oral)', feedback: 'Good' }, a.token);
      const { history } = (await call('open', { id }, c.token)).body as unknown as { history: Record<string, unknown>[] };
      expect(history.map(h => [h.version, h.event, h.actor, h.note])).toEqual([
        [7, 'accepted', 'Dr Alex', 'Good'], [6, 'resubmitted', null, ''], [5, 'returned', 'Dr Alex', 'Add numbers'],
        [4, 'assigned', 'Dr Cora', ''], [3, 'handed back', 'Dr Bala', 'My own student'], [2, 'assigned', 'Dr Cora', ''],
        [1, 'submitted', null, ''],
      ]);
      expect(history.at(-1)).toMatchObject({ body: content.body, format: 'pdf' });
      expect(history[1]).toMatchObject({ body: 'Better text', format: 'pdf' });
      expect((await call('download', { id, version: 7 }, c.token)).body.document).toBe(pdf('second'));
      expect((await call('download', { id, version: 7, sent_with: 1 }, c.token)).body.document).toBe(pdf('first'));
      expect((await call('download', { id, version: 6 }, c.token)).status).toBe(409);
      expect((await call('status', { code })).text).not.toMatch(/student|Alex|Bala|Cora/);
    });
  });

  describe('two people at once', () => {
    it('lets one of two coordinators assign', async () => {
      const { c, a, b } = await people();
      const second = await person('coordinator', 'Deepa');
      for (let i = 0; i < 10; i++) {
        const { id, version } = await submit();
        const replies = await Promise.all([
          call('assign', { id, version, faculty: a.id }, c.token), call('assign', { id, version, faculty: b.id }, second.token),
        ]);
        expect(replies.map(r => r.status).sort()).toEqual([200, 409]);
        expect(await rows('SELECT 1 FROM ispae_2027.abstract_history WHERE abstract_id=$1', [id])).toHaveLength(2);
      }
    });

    it('refuses a decision after a reassignment, and lets one of the two win together', async () => {
      const { c, a, b } = await people();
      const { id, version } = await submit();
      await call('assign', { id, version, faculty: a.id }, c.token);
      await call('reassign', { id, version: 2, faculty: b.id }, c.token);
      for (const old of [2, 3]) {
        expect((await call('decide', { id, version: old, decision: 'Accepted (oral)' }, a.token)).status).toBe(409);
      }
      expect((await call('open', { id }, a.token)).status).toBe(404);
      for (let i = 0; i < 10; i++) {
        const next = await submit();
        await call('assign', { ...next, faculty: a.id }, c.token);
        const replies = await Promise.all([
          call('decide', { id: next.id, version: 2, decision: 'Accepted (oral)' }, a.token),
          call('reassign', { id: next.id, version: 2, faculty: b.id }, c.token),
        ]);
        expect(replies.map(r => r.status).sort()).toEqual([200, 409]);
      }
    });

    it('sends a revision to the coordinators when its reviewer is deactivated at that moment', async () => {
      const { c, a } = await people();
      const { code, id, version } = await submit();
      await call('assign', { id, version, faculty: a.id }, c.token);
      await call('decide', { id, version: 2, decision: 'Returned', feedback: 'x' }, a.token);
      const leaving = await pool.connect();
      await leaving.query('BEGIN');
      await leaving.query('UPDATE ispae_2027.reviewers SET active=false, credential_id=NULL, public_key=NULL WHERE id=$1', [a.id]);
      const revision = call('revise', { ...content, code, version: 3 });
      await waiting(1);
      await leaving.query('COMMIT');
      leaving.release();
      expect((await revision).body.status).toBe('Submitted');
      expect(await rows(`SELECT 1 FROM ispae_2027.email_outbox o JOIN ispae_2027.abstract_history h ON h.id=o.history_id
        WHERE o.kind='abstract_coordinator' AND h.version=4`)).toHaveLength(1);
    });

    it('starts no session for a passkey that is deactivated and invited again during sign-in', async () => {
      const { c, a } = await people();
      await pool.query("UPDATE ispae_2027.reviewers SET credential_id='alex-key' WHERE id=$1", [a.id]);
      expect((await signIn('alex-key')).status).toBe(200);
      passkey.meanwhile = async () => {
        await call('deactivate', { id: a.id }, c.token);
        await call('invite', { name: 'Dr Alex', email: 'alex@kape.test' }, c.token);
      };
      expect((await signIn('alex-key')).status).toBe(401);
      expect(await rows('SELECT 1 FROM ispae_2027.review_sessions WHERE reviewer_id=$1', [a.id])).toHaveLength(0);
    });

    it.each(['browser', 'command line'])('ends a session that starts while the person is being deactivated, by %s', async by => {
      const { c, a } = await people();
      // A sign-in that has saved its counter and session, but not committed yet.
      const signing = await pool.connect();
      await signing.query('BEGIN');
      await signing.query('UPDATE ispae_2027.reviewers SET counter=0 WHERE id=$1', [a.id]);
      await signing.query("INSERT INTO ispae_2027.review_sessions (token_hash, reviewer_id) VALUES ('new', $1)", [a.id]);
      const leaving = by === 'browser' ? call('deactivate', { id: a.id }, c.token)
        : new Promise(done => execFile(process.execPath, ['database/reviewer.mjs', 'revoke', 'alex@kape.test'], done));
      await waiting(1);
      await signing.query('COMMIT');
      signing.release();
      await leaving;
      expect(await rows('SELECT 1 FROM ispae_2027.review_sessions WHERE reviewer_id=$1', [a.id])).toHaveLength(0);
      expect(await rows('SELECT active FROM ispae_2027.reviewers WHERE id=$1', [a.id])).toEqual([{ active: false }]);
    });

    it('saves nothing when the history cannot be written', async () => {
      const { c, a } = await people();
      const { id, version } = await submit();
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      await pool.query('ALTER TABLE ispae_2027.abstract_history RENAME TO away');
      expect((await call('assign', { id, version, faculty: a.id }, c.token)).status).toBe(503);
      expect((await call('submit', { ...entry, code: randomUUID() })).status).toBe(503);
      await pool.query('ALTER TABLE ispae_2027.away RENAME TO abstract_history');
      expect(await state(id)).toMatchObject({ status: 'Submitted', version: 1 });
      expect(await rows('SELECT 1 FROM ispae_2027.abstracts')).toHaveLength(1);
      expect(log.mock.calls.flat().join()).not.toMatch(/asha|growth/i);
      log.mockRestore();
    });
  });

  describe('faculty accounts', () => {
    it('enrols once, only with the live code of an active account and the right passkey answer', async () => {
      const { c } = await people();
      const invite = async () => String((await call('invite', { name: 'Dr New', email: 'new@kape.test' }, c.token)).body.invite);
      const code = await invite();
      expect((await call('begin', { invite: 'wrong' })).status).toBe(403);
      await call('begin', { invite: code });
      expect((await call('finish', { response: { id: 'k', answer: 'wrong' } })).status).toBe(401);

      // The code stops working between the two steps.
      for (const change of ["invite_until=now()", "invite_hash='replaced'", "origin='https://other.test'"]) {
        const { body } = await call('begin', { invite: code });
        const [before] = await rows("SELECT id, invite_until, invite_hash, origin FROM ispae_2027.reviewers WHERE email='new@kape.test'");
        await pool.query(`UPDATE ispae_2027.reviewers SET ${change} WHERE id=$1`, [before.id]);
        expect([change, (await call('finish', { response: { id: 'k', answer: body.challenge } })).status]).toEqual([change, 403]);
        await pool.query('UPDATE ispae_2027.reviewers SET invite_until=$2, invite_hash=$3, origin=$4 WHERE id=$1',
          [before.id, before.invite_until, before.invite_hash, before.origin]);
      }
      const { status, token } = await signIn('new-key', code);
      expect(status).toBe(200);
      expect((await call('session', {}, token)).body).toMatchObject({ name: 'Dr New', role: 'faculty' });
      expect((await call('begin', { invite: code })).status).toBe(403);
      expect((await signIn('new-key')).status).toBe(200);
      expect((await signIn('other-key')).status).toBe(401);
    });

    it('records who invited, enrolled and deactivated, and shows it to coordinators only', async () => {
      const { c, a } = await people();
      const { body } = await call('invite', { name: 'Dr New', email: 'new@kape.test' }, c.token);
      await signIn('new-key', String(body.invite));
      await call('deactivate', { id: Number(body.id) }, c.token);
      organiser('invite', 'dan@kape.test', 'Dr Dan');
      const { log } = await faculty(c.token);
      expect(log.map(line => [line.event, line.person, line.actor])).toEqual([
        ['invited', 'Dr Dan', null], ['deactivated', 'Dr New', 'Dr Cora'], ['enrolled', 'Dr New', 'Dr New'], ['invited', 'Dr New', 'Dr Cora'],
      ]);
      expect(Date.now() - Date.parse(log[0].created_at)).toBeLessThan(60000);
      expect((await call('faculty', {}, a.token)).status).toBe(403);
    });

    it('invites for seven days, renews, and replaces a passkey only after deactivation', async () => {
      const { c, a } = await people();
      const first = await call('invite', { name: 'Dr New', email: 'New@kape.test' }, c.token);
      expect(first.status).toBe(200);
      const days = (Date.parse(String(first.body.invite_until)) - Date.now()) / 86400000;
      expect(days).toBeGreaterThan(6.9);
      expect(days).toBeLessThan(7.1);
      expect((await call('begin', { invite: first.body.invite })).status).toBe(200);
      const renewed = await call('invite', { name: 'Dr New', email: 'new@kape.test' }, c.token);
      expect(renewed.body.id).toBe(first.body.id);
      expect((await call('begin', { invite: first.body.invite })).status).toBe(403);
      await call('deactivate', { id: Number(first.body.id) }, c.token);
      expect((await call('begin', { invite: renewed.body.invite })).status).toBe(403);

      const alex = { name: 'Dr Alex', email: 'alex@kape.test' };
      expect((await call('invite', alex, c.token)).status).toBe(409);
      expect((await call('invite', { name: 'Cora', email: 'cora@kape.test' }, c.token)).status).toBe(409);
      await call('deactivate', { id: a.id }, c.token);
      expect((await call('invite', alex, c.token)).body.id).toBe(a.id);
      const list = await call('faculty', {}, c.token);
      expect(list.text).not.toMatch(/invite_hash|credential|public_key/);
      expect((await faculty(c.token)).people.find(p => p.id === a.id)).toMatchObject({ active: true, enrolled: false, open: 0 });
    });
  });

  describe('migration', () => {
    const oldColumns = `SELECT id, code_hash, title, authors, institution, email, body, document, format, status, feedback, version, updated_at
      FROM ispae_2027.abstracts ORDER BY id`;
    const oldPeople = 'SELECT id, origin, email, invite_hash, credential_id, public_key, counter FROM ispae_2027.reviewers ORDER BY id';

    async function refused(file: string, message: RegExp) {
      const client = await pool.connect();
      await expect(client.query(readFileSync(file, 'utf8'))).rejects.toThrow(message);
      await client.query('ROLLBACK');
      client.release();
    }

    async function oldDatabase(status = 'Submitted') {
      await pool.query('DROP SCHEMA ispae_2027 CASCADE');
      await sql('database/abstracts.sql');
      await sql('database/reviewers.sql');
      await pool.query(`
        INSERT INTO ispae_2027.abstracts (code_hash, title, authors, institution, email, body, document, format, status, feedback, version) VALUES
        ('h1', 'T1', 'A', 'I', 'a@b.test', E'Category: A. Pediatric Endocrinology | Preferred presentation: Poster\n\nText | one\n\nmore', '\\x25504446', 'pdf', $1, '', 1),
        ('h2', 'T2', 'A', 'I', 'a@b.test', E'Category: B. Pediatric Diabetes | Preferred presentation: Oral or poster\n\nText two', NULL, NULL, 'Revision requested', 'Fix it', 2),
        ('h3', 'T3', 'A', 'I', 'a@b.test', 'No first line', NULL, NULL, 'Submitted', '', 1)`, [status]);
      await pool.query(`
        INSERT INTO ispae_2027.reviewers (origin, email, credential_id, public_key, invite_hash, invite_until) VALUES
        ('${origin}', 'one@kape.test', 'cred', '\\x00', NULL, NULL), ('${origin}', 'two@kape.test', NULL, NULL, 'inv', now())`);
    }

    it('migrates, can be repeated, rolls back to the exact old rows, and migrates again', async () => {
      await oldDatabase();
      const before = [await rows(oldColumns), await rows(oldPeople)];
      const migrated = 'SELECT category, preferred_format, body, status, assignee_id FROM ispae_2027.abstracts ORDER BY id';
      const expected = [
        { category: 'A. Pediatric Endocrinology', preferred_format: 'E-poster', body: 'Text | one\n\nmore', status: 'Submitted', assignee_id: null },
        { category: 'B. Pediatric Diabetes', preferred_format: 'Oral or e-poster', body: 'Text two', status: 'Returned', assignee_id: null },
        { category: '', preferred_format: '', body: 'No first line', status: 'Submitted', assignee_id: null },
      ];
      for (let round = 0; round < 2; round++) {
        await sql('database/abstract-workflow.sql');
        await sql('database/abstract-workflow.sql');
        expect(await rows(migrated)).toEqual(expected);
        expect(await rows('SELECT DISTINCT role, active FROM ispae_2027.reviewers')).toEqual([{ role: 'faculty', active: true }]);
        expect(await rows('SELECT event FROM ispae_2027.abstract_history')).toHaveLength(3);
        await sql('database/abstract-workflow-rollback.sql');
        expect([await rows(oldColumns), await rows(oldPeople)]).toEqual(before);
      }
      await refused('database/abstract-workflow-rollback.sql', /does not exist/);
    });

    it('restores the same table structure', async () => {
      await oldDatabase();
      const shape = async () => [
        await rows(`SELECT table_name, column_name, data_type, column_default, is_nullable FROM information_schema.columns
          WHERE table_schema='ispae_2027' ORDER BY 1, 2`),
        await rows(`SELECT conrelid::regclass::text AS t, conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
          WHERE connamespace='ispae_2027'::regnamespace ORDER BY 1, 2`),
        await rows("SELECT indexname FROM pg_indexes WHERE schemaname='ispae_2027' ORDER BY 1"),
      ];
      const before = await shape();
      await sql('database/abstract-workflow.sql');
      await sql('database/abstract-workflow-rollback.sql');
      expect(await shape()).toEqual(before);
    });

    it('rolls back live work without giving faculty the old see-everything access', async () => {
      const { c, a } = await people();
      const first = await submit();
      const second = await submit({ preferred_format: 'E-poster' });
      const third = await submit();
      await call('assign', { ...first, faculty: a.id }, c.token);
      await call('assign', { ...second, faculty: a.id }, c.token);
      await call('decide', { id: second.id, version: 2, decision: 'Accepted (e-poster)', feedback: 'Good' }, a.token);
      await call('assign', { ...third, faculty: a.id }, c.token);
      await call('decide', { id: third.id, version: 2, decision: 'Rejected', feedback: 'No results' }, a.token);
      await refused('database/abstract-workflow-rollback.sql', /depend/); // The emails go first.
      await sql('database/abstract-emails-rollback.sql');
      await sql('database/abstract-workflow-rollback.sql');
      expect(await rows('SELECT status, body, feedback FROM ispae_2027.abstracts ORDER BY id')).toEqual([
        { status: 'Submitted', feedback: '', body: `Category: ${content.category} | Preferred presentation: Oral\n\n${content.body}` },
        { status: 'Accepted', feedback: 'Good', body: `Category: ${content.category} | Preferred presentation: Poster\n\n${content.body}` },
        { status: 'Rejected', feedback: 'No results', body: `Category: ${content.category} | Preferred presentation: Oral\n\n${content.body}` },
      ]);
      expect(await rows("SELECT to_regclass('ispae_2027.paid_registrations') AS paid")).toEqual([{ paid: null }]);
      expect(await rows('SELECT 1 FROM registrations')).toHaveLength(2);
      expect(await rows('SELECT 1 FROM ispae_2027.reviewers')).toHaveLength(0);
      expect(await rows('SELECT 1 FROM ispae_2027.review_sessions')).toHaveLength(0);
    });

    it('rolls back without the earlier accounts that were used in the new workflow', async () => {
      await oldDatabase();
      await pool.query(`INSERT INTO ispae_2027.reviewers (origin, email, credential_id, public_key) VALUES
        ('${origin}', 'reassigned@kape.test', 'c3', '\\x00'), ('${origin}', 'present@kape.test', 'c4', '\\x00'), ('${origin}', 'actor@kape.test', 'c5', '\\x00'), ('${origin}', 'again@kape.test', 'c6', '\\x00')`);
      await sql('database/emails.sql');
      await sql('database/abstract-workflow.sql');
      const c = await person('coordinator', 'Cora');
      const id = async (email: string) => (await rows('SELECT id FROM ispae_2027.reviewers WHERE email=$1', [email]))[0].id;
      expect((await call('assign', { id: 1, version: 1, faculty: await id('reassigned@kape.test') }, c.token)).status).toBe(200);
      expect((await call('reassign', { id: 1, version: 2, faculty: await id('present@kape.test') }, c.token)).status).toBe(200);
      await pool.query(`INSERT INTO ispae_2027.abstract_history (abstract_id, version, event, status, actor_id)
        VALUES (3, 9, 'accepted', 'Accepted (oral)', $1)`, [await id('actor@kape.test')]);
      // Deactivated and invited again, but never given an abstract.
      expect((await call('deactivate', { id: await id('again@kape.test') }, c.token)).status).toBe(200);
      expect((await call('invite', { name: 'Again', email: 'again@kape.test' }, c.token)).status).toBe(200);
      await sql('database/abstract-workflow-rollback.sql');
      expect(await rows('SELECT email FROM ispae_2027.reviewers ORDER BY id')).toEqual([{ email: 'one@kape.test' }, { email: 'two@kape.test' }]);
    });

    it('changes nothing when both files run again over live work', async () => {
      const { c, a, b } = await people();
      const { code, id } = await submit({ format: 'pdf', document: pdf('x') });
      await call('assign', { id, version: 1, faculty: a.id }, c.token);
      await call('decide', { id, version: 2, decision: 'Returned', feedback: 'Fix' }, a.token);
      await call('revise', { ...content, code, version: 3 });
      for (const decision of ['Accepted (oral)', 'Accepted (e-poster)', 'Rejected']) {
        const next = await submit();
        await call('assign', { ...next, faculty: b.id }, c.token);
        await call('decide', { id: next.id, version: 2, decision, feedback: 'Because' }, b.token);
      }
      await submit();
      await call('invite', { name: 'Dr New', email: 'new@kape.test' }, c.token);
      await call('deactivate', { id: b.id }, c.token);
      const tables = ['abstracts', 'abstract_history', 'reviewers', 'account_events', 'review_sessions', 'email_outbox', 'paid_registrations'];
      const everything = () => Promise.all(tables.map(table => rows(`SELECT to_jsonb(t) AS row FROM ispae_2027.${table} t ORDER BY 1`)));
      const before = await everything();
      expect(before.every(table => table.length > 0)).toBe(true);
      await sql('database/abstract-workflow.sql');
      await sql('database/abstract-emails.sql');
      expect(await everything()).toEqual(before);
      expect((await call('decide', { id, version: 4, decision: 'Accepted (oral)' }, a.token)).status).toBe(200);
    });

    it('keeps an old "Rejected" both ways, and reopens it for the coordinators to assign', async () => {
      await oldDatabase('Rejected');
      const before = [await rows(oldColumns), await rows(oldPeople)];
      await sql('database/abstract-workflow.sql');
      await sql('database/abstract-workflow.sql');
      expect(await state(1)).toMatchObject({ status: 'Rejected', assignee_id: null });
      await sql('database/abstract-workflow-rollback.sql');
      expect([await rows(oldColumns), await rows(oldPeople)]).toEqual(before);
      await sql('database/emails.sql');
      await sql('database/abstract-workflow.sql');
      const c = await person('coordinator', 'Cora');
      expect((await call('reopen', { id: 1, version: 1, reason: 'Appeal' }, c.token)).status).toBe(200);
      expect(await state(1)).toMatchObject({ status: 'Submitted', assignee_id: null });
    });

    it('stops at an old "Accepted" and changes nothing', async () => {
      const status = 'Accepted';
      await oldDatabase(status);
      const before = await rows(oldColumns);
      await refused('database/abstract-workflow.sql', /Nothing was changed/);
      expect(await rows(oldColumns)).toEqual(before);
    });
  });

  describe('emails', () => {
    type Sent = { key: string; to: string; subject: string; html: string; text: string };
    let provider: Server;
    let settings: EmailSettings;
    let sent: Sent[];
    let reply: (mail: Sent) => [number, unknown] | 'hang up' | Promise<[number, unknown] | 'hang up'>;
    const fast = { pauseMs: 0 };
    const outbox = () => rows(`SELECT o.kind, o.status, o.last_error, h.version, r.name FROM ispae_2027.email_outbox o
      LEFT JOIN ispae_2027.abstract_history h ON h.id=o.history_id LEFT JOIN ispae_2027.reviewers r ON r.id=o.reviewer_id ORDER BY o.id`);
    const later = (time: string) => pool.query(`UPDATE ispae_2027.email_outbox SET next_attempt_at=now(),
      first_attempt_at=first_attempt_at - $1::interval, sent_at=sent_at - $1::interval`, [time]);
    const addRegistration = (reference: string) => pool.query(`
      WITH r AS (INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary)
        VALUES ($1, 'New Delegate', $2, '9', 'Doctor', 'H', 'K', 'ISPAE Member', 'Veg') RETURNING id)
      INSERT INTO ispae_2027.email_outbox (kind, registration_id) SELECT 'registration_received', id FROM r`,
      [reference, reference.toLowerCase() + '@example.org']);

    beforeAll(async () => {
      provider = createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = JSON.parse(Buffer.concat(chunks).toString());
        const mail = { ...body, to: body.to[0], key: String(req.headers['idempotency-key']) };
        sent.push(mail);
        const answer = await reply(mail);
        if (answer === 'hang up') return void req.socket.destroy();
        res.statusCode = answer[0];
        res.end(JSON.stringify(answer[1]));
      });
      await new Promise<void>(done => provider.listen(0, '127.0.0.1', done));
      settings = { key: 'k', from: 'a@b.test', site: 'https://site.test', endpoint: `http://127.0.0.1:${(provider.address() as AddressInfo).port}` };
    });
    afterAll(() => { provider.close(); });
    beforeEach(() => {
      sent = [];
      background.length = 0;
      reply = () => [200, { id: 'x' }];
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    });

    /** Let the server send by itself, to the fake provider. */
    function sendingOn() {
      vi.stubEnv('RESEND_API_KEY', 'k');
      vi.stubEnv('EMAIL_FROM', 'a@b.test');
      const real = fetch;
      vi.stubGlobal('fetch', (_: string, init: RequestInit) => real(settings.endpoint, init));
    }
    /** The emails that one step sends, once the server is done. */
    async function mails(step: () => Promise<unknown>) {
      sent = [];
      // Simulate the gap between actions using the provider acceptance time.
      await pool.query("UPDATE ispae_2027.email_outbox SET sent_at=sent_at - interval '1 minute' WHERE status='sent'");
      await step();
      while (background.length) await background.shift();
      return sent.map(mail => [mail.to, mail.subject.replace('ISPAE 2027: ', '')]).sort();
    }

    it('tells the right people at every step, and nobody else', async () => {
      const { c, a, b } = await people();
      await person('coordinator', 'Deepa');
      const gone = await person('coordinator', 'Gone');
      await pool.query('UPDATE ispae_2027.reviewers SET active=false, credential_id=NULL, public_key=NULL WHERE id=$1', [gone.id]);
      const other = await person('coordinator', 'Elsewhere');
      await pool.query("UPDATE ispae_2027.reviewers SET origin='https://other.test' WHERE id=$1", [other.id]);
      sendingOn();
      const ok = (reply: Promise<Reply>) => async () => expect((await reply).status).toBe(200);
      const step = (action: string, data: object, who = '') => mails(async () => ok(call(action, data, who))());
      const [cora, deepa, alex, bala, asha] = ['cora@kape.test', 'deepa@kape.test', 'alex@kape.test', 'bala@kape.test', 'asha@example.org'];

      const code = randomUUID();
      expect(await step('submit', { ...entry, code })).toEqual([
        [asha, 'We have received your abstract'],
        [cora, 'Abstract #1 is waiting for a reviewer'], [deepa, 'Abstract #1 is waiting for a reviewer']]);
      expect(await step('submit', { ...entry, code })).toEqual([]); // The same request again.
      const id = 1;
      expect(await step('assign', { id, version: 1, faculty: b.id }, c.token)).toEqual([[bala, 'Abstract #1 is waiting for your review']]);
      expect(await step('hand-back', { id, version: 2, reason: 'My student' }, b.token)).toEqual([
        [cora, 'Abstract #1 needs a new reviewer'], [deepa, 'Abstract #1 needs a new reviewer']]);
      expect(await step('assign', { id, version: 3, faculty: b.id }, c.token)).toEqual([[bala, 'Abstract #1 is waiting for your review']]);
      expect(await step('reassign', { id, version: 4, faculty: a.id }, c.token)).toEqual([[alex, 'Abstract #1 is waiting for your review']]);
      expect(await step('decide', { id, version: 5, decision: 'Returned', feedback: 'Fix' }, a.token)).toEqual([[asha, 'Abstract #1 needs changes']]);
      expect(await step('revise', { ...content, code, version: 6 })).toEqual([
        [alex, 'Abstract #1 has been revised'], [asha, 'We have received your revision']]);
      expect(await step('decide', { id, version: 7, decision: 'Accepted (oral)' }, a.token)).toEqual([[asha, 'Abstract #1 has been accepted']]);
      expect(sent[0].text).toContain('oral presentation');
      expect(await step('reopen', { id, version: 8, reason: 'New facts' }, c.token)).toEqual([[alex, 'Abstract #1 has been reopened']]);
      expect(await step('decide', { id, version: 9, decision: 'Accepted (e-poster)' }, a.token)).toEqual([[asha, 'Abstract #1 has been accepted']]);
      expect(sent[0].text).toContain('e-poster presentation');
      await step('reopen', { id, version: 10, reason: 'Again' }, c.token);
      expect(await step('decide', { id, version: 11, decision: 'Rejected', feedback: 'Private reason' }, a.token)).toEqual([[asha, 'Decision on abstract #1']]);
      expect(sent[0].text).toContain('remarks are on the conference website');
      expect(sent[0].text + sent[0].html).not.toMatch(/Private reason|reject/i);
      await step('reopen', { id, version: 12, reason: 'Again' }, c.token);
      await step('decide', { id, version: 13, decision: 'Returned', feedback: 'Fix' }, a.token);
      await step('deactivate', { id: a.id }, c.token);
      expect(await step('revise', { ...content, code, version: 14 })).toEqual([
        [asha, 'We have received your revision'], [cora, 'Abstract #1 needs a new reviewer'], [deepa, 'Abstract #1 needs a new reviewer']]);
      expect((await outbox()).every(row => row.status === 'sent')).toBe(true);
    }, 20000);

    it('never puts the title, text, remarks, codes or author into an email', async () => {
      const { c, a } = await people();
      const marks = { title: 'TITLEMARK', authors: 'AUTHORMARK', institution: 'PLACEMARK', body: 'BODYMARK' };
      const { code, id } = await submit(marks);
      const all: Sent[] = [];
      const flush = async () => { sent = []; await deliver(pool, settings, fast); all.push(...sent); };
      await flush();
      await call('assign', { id, version: 1, faculty: a.id }, c.token);
      await flush();
      await call('decide', { id, version: 2, decision: 'Returned', feedback: 'REMARKMARK' }, a.token);
      await flush();
      await call('revise', { ...content, ...marks, code, version: 3 });
      await flush();
      await call('hand-back', { id, version: 4, reason: 'REASONMARK' }, a.token);
      await flush();
      await call('assign', { id, version: 5, faculty: a.id }, c.token);
      await flush();
      await call('decide', { id, version: 6, decision: 'Accepted (oral)', feedback: 'REMARKMARK' }, a.token);
      await flush();
      await call('reopen', { id, version: 7, reason: 'REASONMARK' }, c.token);
      await flush();
      expect(all).toHaveLength(10);
      for (const mail of all) {
        const everything = JSON.stringify(mail);
        expect(everything).not.toMatch(/MARK/);
        expect(everything).not.toContain(code);
        expect(everything).not.toMatch(/ISPAE27-|Alex|Cora/);
        if (mail.to !== 'asha@example.org') expect(everything).not.toMatch(/asha|example\.org|hospital/i);
      }
      // Staff links go to the address where their passkey works.
      expect(all.find(mail => mail.to === 'alex@kape.test')!.text).toContain(origin + '/abstracts');
      expect(all.find(mail => mail.to === 'asha@example.org')!.text).toContain('https://site.test/abstracts');
    });

    it('drops an email that is out of date before it is sent', async () => {
      const { c, a, b } = await people();
      const first = await submit();
      await call('assign', { ...first, faculty: a.id }, c.token);
      await call('reassign', { id: first.id, version: 2, faculty: b.id }, c.token);
      const second = await submit();
      await call('assign', { ...second, faculty: a.id }, c.token);
      await call('deactivate', { id: a.id }, c.token);
      const third = await submit();
      await call('assign', { ...third, faculty: b.id }, c.token);
      await call('decide', { id: third.id, version: 2, decision: 'Accepted (oral)' }, b.token);
      await call('reopen', { id: third.id, version: 3, reason: 'x' }, c.token);
      await deliver(pool, settings, fast);
      expect(sent.map(mail => [mail.to, mail.subject.match(/#\d/)?.[0] ?? 'receipt'])).toEqual([
        ['asha@example.org', 'receipt'], ['asha@example.org', 'receipt'], ['asha@example.org', 'receipt'],
        ['bala@kape.test', '#1'], ['bala@kape.test', '#3'],
      ]);
      expect((await outbox()).filter(row => row.status === 'dropped')).toHaveLength(7);
      expect((await outbox()).filter(row => row.status === 'sent')).toHaveLength(5);
      expect((await emailList(c.token)).problems).toEqual([]);
    });

    it('allows one email for each event and person, and sends it once when runs overlap', async () => {
      await people();
      for (let i = 0; i < 4; i++) await submit();
      const twice = (reviewer: string) => pool.query(`INSERT INTO ispae_2027.email_outbox (kind, history_id, reviewer_id)
        SELECT kind, history_id, reviewer_id FROM ispae_2027.email_outbox WHERE reviewer_id IS ${reviewer} LIMIT 1`);
      await expect(twice('NULL')).rejects.toThrow(/email_outbox_abstract_once/);
      await expect(twice('NOT NULL')).rejects.toThrow(/email_outbox_abstract_once/);
      const counts = await Promise.all([1, 2, 3, 4].map(() => deliver(pool, settings, fast)));
      expect(counts.reduce((x, y) => x + y)).toBe(8);
      expect(new Set(sent.map(mail => mail.key)).size).toBe(8);
      expect(sent).toHaveLength(8);
    });

    it('saves every step when the provider is down or not set up, and every later step without the queue', async () => {
      const { c, a } = await people();
      sendingOn();
      vi.stubGlobal('fetch', () => Promise.reject(new Error('down')));
      const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
      const journey = async (submitted?: Awaited<ReturnType<typeof submit>>) => {
        const { code, id } = submitted ?? await submit();
        expect((await call('assign', { id, version: 1, faculty: a.id }, c.token)).status).toBe(200);
        expect((await call('decide', { id, version: 2, decision: 'Returned', feedback: 'x' }, a.token)).status).toBe(200);
        expect((await call('revise', { ...content, code, version: 3 })).status).toBe(200);
        expect(await state(id)).toMatchObject({ status: 'With faculty', version: 4 });
        expect(await rows('SELECT 1 FROM ispae_2027.abstract_history WHERE abstract_id=$1', [id])).toHaveLength(4);
      };
      await journey();
      vi.unstubAllEnvs();
      await journey();
      sendingOn();
      await sql('database/abstract-emails-rollback.sql'); // The new server before the migration.
      await journey();
      expect((await emailList(c.token)).problems).toEqual([]);
      const waitingOne = await submit();
      await sql('database/emails-rollback.sql');
      // This also removes the count of attempts, so nothing new is accepted. Every later step still works.
      expect((await call('submit', { ...entry, code: randomUUID() })).status).toBe(503);
      await journey(waitingOne);
      expect(quiet.mock.calls.flat().join()).not.toMatch(/asha|growth|@/i);
      quiet.mockRestore();
      await Promise.all(background);
    });

    it('sends the most important waiting email first, whoever starts the run', async () => {
      const { c, a } = await people();
      const first = await submit();
      await submit();
      await call('assign', { ...first, faculty: a.id }, c.token);
      await call('decide', { id: first.id, version: 2, decision: 'Accepted (oral)' }, a.token);
      sent = [];
      sendingOn();
      // One place left today. This step writes to a coordinator, but the oldest author email goes.
      await pool.query(`INSERT INTO ispae_2027.abstract_history (abstract_id, version, event, status)
        SELECT $1, n, 'submitted', 'Submitted' FROM generate_series(101, 99 + $2::int) n`, [first.id, ABSTRACT_DAILY_LIMIT]);
      await pool.query(`INSERT INTO ispae_2027.email_outbox (kind, history_id, status, first_attempt_at, sent_at, next_attempt_at)
        SELECT 'abstract_author', id, 'sent', now() - interval '2 hours', now() - interval '2 hours', now() - interval '2 hours'
        FROM ispae_2027.abstract_history WHERE version > 100`);
      const other = await person('faculty', 'Chris');
      const third = await submit();
      await call('assign', { ...third, faculty: other.id }, c.token);
      await call('hand-back', { id: third.id, version: 2 }, other.token);
      while (background.length) await background.shift();
      expect(sent.map(mail => [mail.to, mail.subject])).toEqual([['asha@example.org', 'ISPAE 2027: We have received your abstract']]);
      await pool.query("UPDATE ispae_2027.email_outbox SET sent_at=sent_at - interval '1 day', first_attempt_at=first_attempt_at - interval '1 day' WHERE status='sent'");
      sent = [];
      await deliver(pool, settings, fast);
      const ranks = sent.map(mail => ['asha', 'chris', 'cora'].indexOf(mail.to.split('@')[0]));
      expect(ranks).toEqual([...ranks].sort());
      expect(ranks).toContain(2);
    });

    it('sends a new email before one that was refused earlier, so bad addresses hold up nobody', async () => {
      await people();
      await submit();
      await pool.query("UPDATE ispae_2027.email_outbox SET attempts=1 WHERE kind='abstract_author'");
      await deliver(pool, settings, fast);
      expect(sent.map(mail => mail.to)).toEqual(['cora@kape.test', 'asha@example.org']);
    });

    it('sends abstract emails one at a time and a second apart, also from several runs', async () => {
      await people();
      await submit();
      await submit();
      const times: number[] = [];
      reply = async () => {
        // The next sender must wait a full interval even after a slow first response.
        if (!times.length) await new Promise(resolve => setTimeout(resolve, 450));
        times.push(Date.now());
        return [200, { id: 'x' }];
      };
      const counts = await Promise.all([1, 2, 3].map(() => deliver(pool, settings, { pauseMs: 400 })));
      expect(counts.reduce((x, y) => x + y)).toBe(4);
      times.slice(1).forEach((time, i) => expect(time - times[i]).toBeGreaterThan(350));
    });

    it('empties a backlog every day, with room for registrations', { timeout: 20000 }, async () => {
      const { id } = await submit();
      await pool.query(`INSERT INTO ispae_2027.abstract_history (abstract_id, version, event, status)
        SELECT $1, n, 'submitted', 'Submitted' FROM generate_series(101, 400) n`, [id]);
      await pool.query(`INSERT INTO ispae_2027.email_outbox (kind, history_id)
        SELECT 'abstract_author', id FROM ispae_2027.abstract_history WHERE version > 100`);
      const runs: number[] = [];
      for (let i = 0; i < 10; i++) { // Two runs a day. They never start exactly twelve hours apart.
        runs.push(await deliver(pool, settings, fast));
        await pool.query(`UPDATE ispae_2027.email_outbox SET due_at=due_at - $1::interval, first_attempt_at=first_attempt_at - $1::interval,
          sent_at=sent_at - $1::interval`, [i % 2 ? '12 hours 20 minutes' : '11 hours 35 minutes']);
      }
      const days = [0, 2, 4, 6, 8].map(i => runs[i] + runs[i + 1]);
      expect(days[0]).toBe(ABSTRACT_DAILY_LIMIT);
      days.forEach(day => {
        expect(day).toBeGreaterThanOrEqual(SHARED_DAILY_LIMIT / 2);
        expect(day).toBeLessThanOrEqual(ABSTRACT_DAILY_LIMIT);
      });
      // Every email of a day and a night together, so that the provider still takes registrations.
      runs.slice(2).forEach((_, i) => expect(runs[i] + runs[i + 1] + (i % 2 ? 0 : runs[i + 2])).toBeLessThanOrEqual(SHARED_DAILY_LIMIT));
    });

    it('leaves room for registration emails, waiting or sent', async () => {
      await submit();
      for (let i = 0; i < SHARED_DAILY_LIMIT; i++) await addRegistration('ISPAE27-N' + i);
      await deliver(pool, settings, { ...fast, abstractsOnly: true });
      expect(sent).toHaveLength(0);
      await pool.query("UPDATE ispae_2027.email_outbox SET status='sent', sent_at=now() - interval '1 hour' WHERE kind='registration_received'");
      expect(await deliver(pool, settings, fast)).toBe(0);
      await pool.query("UPDATE ispae_2027.email_outbox SET sent_at=now() - interval '25 hours' WHERE status='sent'");
      expect(await deliver(pool, settings, fast)).toBe(1);
    });

    it('shows how many emails are waiting and since when, also before email is set up', async () => {
      const { c, a } = await people();
      const { id } = await submit();
      await pool.query("UPDATE ispae_2027.email_outbox SET created_at=now() - interval '3 days' WHERE kind='abstract_author'");
      const { on, waiting: count, since, limit: perDay, problems } = await emailList(c.token);
      expect([on, count, perDay, problems]).toEqual([false, 2, ABSTRACT_DAILY_LIMIT, []]);
      expect(Math.round((Date.now() - Date.parse(since!)) / 86400000)).toBe(3);
      await addRegistration('ISPAE27-NEW');
      await call('assign', { id, version: 1, faculty: a.id }, c.token); // The coordinator's email is out of date now.
      vi.stubEnv('RESEND_API_KEY', 'k');
      vi.stubEnv('EMAIL_FROM', 'a@b.test');
      expect(await emailList(c.token)).toMatchObject({ on: true, waiting: 2 });
      await deliver(pool, settings, fast);
      expect(await emailList(c.token)).toMatchObject({ waiting: 0, since: null });
    });

    it('sends no abstract email while the portal is closed', async () => {
      await people();
      await submit();
      await addRegistration('ISPAE27-NEW');
      gates.abstractPortalOpen = false;
      expect(await deliver(pool, settings, fast)).toBe(1);
      expect(sent[0].to).toBe('ispae27-new@example.org');
      gates.abstractPortalOpen = true;
      expect(await deliver(pool, settings, fast)).toBe(2);
    });

    it('emails no coordinator without a website address', async () => {
      const { c } = await people();
      await pool.query("UPDATE ispae_2027.reviewers SET origin='https://other.test' WHERE id=$1", [c.id]);
      vi.stubEnv('ISPAE_ORIGIN', '');
      await submit();
      expect((await outbox()).map(row => row.kind)).toEqual(['abstract_author']);
    });

    it('tells the faculty member of an invitation and of a new passkey, without the code', async () => {
      const { c } = await people();
      sendingOn();
      let code = '';
      const invite = async () => { code = String((await call('invite', { name: 'Dr New', email: 'new@kape.test' }, c.token)).body.invite); };
      expect(await mails(invite)).toEqual([['new@kape.test', 'You are invited to review abstracts']]);
      const texts = JSON.stringify(sent);
      expect(await mails(() => signIn('new-key', code))).toEqual([['new@kape.test', 'Your reviewer sign-in is ready']]);
      expect(texts + JSON.stringify(sent)).not.toContain(code);
      expect(texts + JSON.stringify(sent)).not.toMatch(/Cora|Dr New/);
      expect(await mails(async () => organiser('invite', 'dan@kape.test', 'Dr Dan'))).toEqual([]);
      // An invitation that was used or replaced before its email went out is not announced. A passkey for a deactivated reviewer is dropped.
      vi.unstubAllEnvs();
      const [{ id }] = await rows("SELECT id FROM ispae_2027.reviewers WHERE email='new@kape.test'");
      await call('deactivate', { id }, c.token);
      await invite();
      await invite();
      await signIn('second-key', code);
      await call('deactivate', { id }, c.token);
      sent = [];
      await deliver(pool, settings, fast);
      expect(sent).toEqual([]);
      expect(await rows("SELECT status FROM ispae_2027.email_outbox WHERE kind='account_enrolled' ORDER BY id DESC LIMIT 1")).toEqual([{ status: 'dropped' }]);
    });

    it('drops a queued coordinator notice when the reviewer origin changes before delivery', async () => {
      const { c } = await people();
      await submit();
      await pool.query("UPDATE ispae_2027.reviewers SET origin='https://other.test' WHERE id=$1", [c.id]);
      sendingOn();
      await deliver(pool, settings, fast);
      expect(sent.map(mail => mail.to)).toEqual(['asha@example.org']);
      expect(await rows("SELECT status FROM ispae_2027.email_outbox WHERE kind='abstract_coordinator'")).toEqual([{ status: 'dropped' }]);
    });

    it('drops a rate-limited staff notice when that reviewer is deactivated during delivery', async () => {
      const { c } = await people();
      await submit();
      reply = async mail => {
        if (mail.to !== 'cora@kape.test') return [200, { id: 'x' }];
        await pool.query('UPDATE ispae_2027.reviewers SET active=false, credential_id=NULL, public_key=NULL, counter=0, invite_hash=NULL, invite_until=NULL WHERE id=$1', [c.id]);
        return [429, { name: 'rate_limit_exceeded' }];
      };
      sendingOn();
      expect(await deliver(pool, settings, fast)).toBe(1);
      expect(sent.map(mail => mail.to)).toEqual(['asha@example.org', 'cora@kape.test']);
      expect(await rows("SELECT status FROM ispae_2027.email_outbox WHERE kind='abstract_coordinator'")).toEqual([{ status: 'dropped' }]);
    });

    it('shows a step whose emails could not be queued, and queues them once on request', async () => {
      const { c, a } = await people();
      const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
      await pool.query('ALTER TABLE ispae_2027.email_outbox RENAME TO away');
      const { id } = await submit();
      await call('assign', { id, version: 1, faculty: a.id }, c.token);
      await call('invite', { name: 'Dr New', email: 'new@kape.test' }, c.token);
      await pool.query('ALTER TABLE ispae_2027.away RENAME TO email_outbox');
      quiet.mockRestore();
      const { problems } = await emailList(c.token);
      expect(problems.map(item => [item.state, item.event, item.number]).sort()).toEqual([
        ['missing', 'assigned', 1], ['missing', 'invited', null], ['missing', 'submitted', 1]]);
      const target = (event: string) => {
        const item = problems.find(problem => problem.event === event)!;
        return { id: Number(item.id), missing: item.number === null ? 'account' : 'abstract' };
      };
      expect((await call('resend', target('assigned'), a.token)).status).toBe(403);
      const clicks = await Promise.all([1, 2].map(() => call('resend', target('assigned'), c.token)));
      expect(clicks.map(click => click.status).sort()).toEqual([200, 409]);
      for (const event of ['submitted', 'invited']) expect((await call('resend', target(event), c.token)).status).toBe(200);
      expect((await emailList(c.token)).problems).toEqual([]);
      sent = [];
      await deliver(pool, settings, fast);
      expect(sent.map(mail => mail.to)).toEqual(['asha@example.org', 'new@kape.test', 'alex@kape.test']);
    });

    it('gives an abstract email a new key when it is retried by command line', { timeout: 20000 }, async () => {
      await submit();
      await addRegistration('ISPAE27-NEW');
      await pool.query("UPDATE ispae_2027.email_outbox SET status='failed'");
      const output = execFileSync(process.execPath, ['node_modules/vite-node/vite-node.mjs', '--config', 'vitest.config.ts', 'scripts/email.ts', '--', 'retry', 'failed'],
        { encoding: 'utf8', stdio: 'pipe' });
      expect(output).toContain('2 queued again');
      expect(await rows('SELECT kind, status, resends FROM ispae_2027.email_outbox ORDER BY id')).toEqual([
        { kind: 'abstract_author', status: 'queued', resends: 1 }, { kind: 'registration_received', status: 'queued', resends: 0 }]);
    });

    it('sends registration emails before the migration', async () => {
      await sql('database/abstract-emails-rollback.sql');
      await addRegistration('ISPAE27-NEW');
      expect(await deliver(pool, settings, fast)).toBe(1);
      expect(sent[0].to).toBe('ispae27-new@example.org');
    });

    it('sends registrations first, and keeps abstract emails within their daily limit', async () => {
      const { c } = await people();
      const { id } = await submit();
      await pool.query('UPDATE ispae_2027.reviewers SET active=false, credential_id=NULL, public_key=NULL WHERE id=$1', [c.id]);
      await pool.query(`INSERT INTO ispae_2027.abstract_history (abstract_id, version, event, status)
        SELECT $1, n, 'submitted', 'Submitted' FROM generate_series(101, 100 + $2::int) n`, [id, ABSTRACT_DAILY_LIMIT + 5]);
      await pool.query(`INSERT INTO ispae_2027.email_outbox (kind, history_id, next_attempt_at)
        SELECT 'abstract_author', id, now() - interval '1 day' FROM ispae_2027.abstract_history WHERE version > 100`);
      await addRegistration('ISPAE27-NEW');
      expect(await deliver(pool, settings, fast)).toBe(ABSTRACT_DAILY_LIMIT + 1);
      expect(sent[0].to).toBe('ispae27-new@example.org');
      await addRegistration('ISPAE27-NEXT');
      expect(await deliver(pool, settings, fast)).toBe(1);
      expect(sent.at(-1)!.to).toBe('ispae27-next@example.org');
      await later('25 hours');
      expect(await deliver(pool, settings, fast)).toBe(6);
    });

    it('shows a refused email to coordinators, who can send it again once', async () => {
      const { c, a } = await people();
      const { id } = await submit();
      reply = mail => mail.to === 'asha@example.org' ? [422, { name: 'validation_error', message: 'asha@example.org' }] : [200, { id: 'x' }];
      await deliver(pool, settings, fast);
      expect((await emailList(c.token)).problems).toMatchObject([{ number: id, state: 'retrying', reason: '422 validation_error' }]);
      for (let i = 0; i < 5; i++) { await later('12 hours'); await deliver(pool, settings, fast); }
      const list = (await emailList(c.token)).problems;
      expect(list).toMatchObject([{ number: id, state: 'failed', event: 'submitted', to_author: true, recipient: 'asha@example.org' }]);

      const target = { id: Number(list[0].id) };
      expect((await call('emails', {}, a.token)).status).toBe(403);
      expect((await call('resend', target, a.token)).status).toBe(403);
      expect((await call('resend', target)).status).toBe(401);
      sendingOn();
      reply = () => [200, { id: 'x' }];
      sent = [];
      const clicks = await Promise.all([call('resend', target, c.token), call('resend', target, c.token)]);
      expect(clicks.map(click => click.status).sort()).toEqual([200, 409]);
      await Promise.all(background);
      await deliver(pool, settings, fast);
      expect(sent.map(mail => mail.to)).toEqual(['asha@example.org']);
      expect((await emailList(c.token)).problems).toEqual([]);
    });

    it('asks before it repeats an email that may have arrived', async () => {
      const { c } = await people();
      await submit();
      reply = mail => mail.to === 'asha@example.org' ? 'hang up' : [200, { id: 'x' }];
      await deliver(pool, settings, fast);
      const [{ key }] = sent;
      await later('24 hours');
      reply = () => [200, { id: 'x' }];
      sent = [];
      await deliver(pool, settings, fast);
      expect(sent.map(mail => mail.to)).toEqual(['cora@kape.test']); // Waited behind the outage.
      const [problem] = (await emailList(c.token)).problems;
      expect(problem.state).toBe('check');
      sendingOn();
      expect((await call('resend', { id: Number(problem.id) }, c.token)).status).toBe(409);
      sent = [];
      expect((await call('resend', { id: Number(problem.id), second_copy: true }, c.token)).status).toBe(200);
      await Promise.all(background);
      expect(sent).toHaveLength(1);
      expect(sent[0].key).not.toBe(key); // Or the provider would answer without sending.
    });

    it('never lets a coordinator reach a registration email', async () => {
      const { c } = await people();
      await addRegistration('ISPAE27-NEW');
      await pool.query("UPDATE ispae_2027.email_outbox SET status='failed', last_error='422'");
      const [{ id }] = await rows('SELECT id FROM ispae_2027.email_outbox');
      expect((await emailList(c.token)).problems).toEqual([]);
      expect((await call('resend', { id: Number(id), second_copy: true }, c.token)).status).toBe(409);
    });

    describe('migration', () => {
      const registrationRows = `SELECT id, kind, registration_id, status, attempts, first_attempt_at, next_attempt_at, provider_id,
        last_error, created_at, sent_at FROM ispae_2027.email_outbox WHERE kind='registration_received' ORDER BY id`;
      async function fiveRegistrations() {
        for (const status of ['queued', 'sending', 'sent', 'failed', 'check']) {
          await addRegistration('ISPAE27-' + status);
          await pool.query(`UPDATE ispae_2027.email_outbox SET status=$1, attempts=2, first_attempt_at=now(), last_error='e', provider_id='p'
            WHERE id=(SELECT max(id) FROM ispae_2027.email_outbox)`, [status]);
        }
      }

      it('keeps every registration email, both ways and again, and restores the structure', async () => {
        const shape = async () => [
          await rows(`SELECT column_name, data_type, column_default, is_nullable FROM information_schema.columns
            WHERE table_schema='ispae_2027' AND table_name='email_outbox' ORDER BY 1`),
          await rows(`SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
            WHERE conrelid='ispae_2027.email_outbox'::regclass ORDER BY 1`),
          await rows("SELECT indexdef FROM pg_indexes WHERE tablename='email_outbox' ORDER BY 1"),
          await rows("SELECT tgname FROM pg_trigger WHERE tgrelid='ispae_2027.email_outbox'::regclass AND NOT tgisinternal"),
          await rows("SELECT proname FROM pg_proc WHERE pronamespace='ispae_2027'::regnamespace"),
        ];
        await sql('database/abstract-emails-rollback.sql');
        await fiveRegistrations();
        const before = [await rows(registrationRows), await shape()];
        for (let round = 0; round < 2; round++) {
          await sql('database/abstract-emails.sql');
          await sql('database/abstract-emails.sql');
          expect(await rows(registrationRows)).toEqual(before[0]);
          await submit();
          expect((await outbox()).length).toBeGreaterThan(5);
          await sql('database/abstract-emails-rollback.sql');
          expect([await rows(registrationRows), await shape()]).toEqual(before);
        }
      });

      it('never shows an abstract email to the statements of the earlier server version', async () => {
        await people();
        await submit();
        await pool.query("UPDATE ispae_2027.email_outbox SET next_attempt_at=now() - interval '1 day'");
        const seen = "SELECT 1 FROM ispae_2027.email_outbox WHERE status IN ('queued', 'sending') AND next_attempt_at <= now()";
        expect(await rows(seen)).toHaveLength(0);
        await pool.query("UPDATE ispae_2027.email_outbox SET status='failed'");
        // `npm run email -- retry failed`, as it was.
        await pool.query(`UPDATE ispae_2027.email_outbox SET status='queued', attempts=0, first_attempt_at=NULL, next_attempt_at=now()
          WHERE status='failed'`);
        expect(await rows(seen)).toHaveLength(0);
        expect(await deliver(pool, settings, fast)).toBe(2);
      });

      it('gives up instead of waiting while the queue is in use', async () => {
        await sql('database/abstract-emails-rollback.sql');
        const busy = await pool.connect();
        await busy.query('BEGIN; SELECT 1 FROM ispae_2027.email_outbox');
        const client = await pool.connect();
        const file = readFileSync('database/abstract-emails.sql', 'utf8');
        expect(file).toContain("lock_timeout = '5s'");
        await expect(client.query(file.replace("lock_timeout = '5s'", "lock_timeout = '100ms'"))).rejects.toThrow(/lock timeout/);
        await client.query('ROLLBACK');
        await busy.query('ROLLBACK');
        client.release();
        busy.release();
        await sql('database/abstract-emails.sql');
      });
    });
  });
});
