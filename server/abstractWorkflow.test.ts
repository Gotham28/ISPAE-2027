import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { abstractCategories, acceptsNewAbstracts, declarations } from '../src/data/abstracts';

const gates = vi.hoisted(() => ({ abstractPortalOpen: true, abstractSubmissionsOpen: true }));
vi.mock('../src/config/event.js', async original => {
  const event = await original<typeof import('../src/config/event')>();
  return { ...event, EVENT_GATES: Object.assign(gates, { ...event.EVENT_GATES, ...gates }) };
});

const origin = 'http://localhost:4187';
type Reply = { status: number; body: Record<string, unknown> & Record<string, never>[]; text: string };

async function call(action: string, data: object = {}, token = '', method = 'POST'): Promise<Reply> {
  const { default: handler } = await import('../api/abstracts');
  let text = '';
  const res = { statusCode: 200, setHeader() {}, end(value: string) { text = value; } };
  const req = {
    method, body: { ...data, action },
    headers: { 'content-type': 'application/json', origin, host: 'localhost:4187', cookie: 'ispae-local-session=' + token },
  };
  await handler(req as unknown as IncomingMessage, res as unknown as ServerResponse);
  return { status: res.statusCode, body: JSON.parse(text), text };
}

describe('abstract switches', () => {
  const now = Date.parse('2027-06-01T00:00:00Z');
  it('checks the deadline, and refuses when it is unreadable', () => {
    expect(acceptsNewAbstracts(now, '')).toBe(true);
    expect(acceptsNewAbstracts(now, '2027-06-01T05:30:00+05:30')).toBe(true);
    expect(acceptsNewAbstracts(now + 1, '2027-06-01T05:30:00+05:30')).toBe(false);
    expect(acceptsNewAbstracts(now, 'end of June')).toBe(false);
  });
});

// Needs a server on this computer, never the real one. The tests make and remove a database of their own.
const url = process.env.TEST_DATABASE_URL;
if (url && !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must be on this computer.');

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
    await pool.query('DROP SCHEMA IF EXISTS ispae_2027 CASCADE; DROP TABLE IF EXISTS registrations CASCADE');
    for (const file of ['db/schema.sql', 'database/abstracts.sql', 'database/reviewers.sql', 'database/abstract-workflow.sql']) await sql(file);
    await pool.query(`
      INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary)
      VALUES ('ISPAE27-AAA', 'Asha Nair', 'asha@example.org', '9', 'Doctor', 'Secret Hospital', 'Kochi', 'ISPAE Member', 'Veg'),
             ('ISPAE27-BBB', 'Binu Das', 'binu@example.org', '9', 'Doctor', 'Other Hospital', 'Kochi', 'ISPAE Member', 'Veg')`);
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
  const entry = { ...content, reference: 'ispae27-aaa', email: 'ASHA@example.org' };
  async function submit(extra: object = {}) {
    const code = randomUUID();
    const reply = await call('submit', { ...entry, code, ...extra });
    expect(reply.status, reply.text).toBe(200);
    return { code, id: Number(reply.body.id), version: Number(reply.body.version) };
  }
  async function people() {
    return { c: await person('coordinator', 'Cora'), a: await person('faculty', 'Alex'), b: await person('faculty', 'Bala') };
  }
  const state = async (id: number) => (await rows('SELECT status, version, assignee_id, feedback FROM ispae_2027.abstracts WHERE id=$1', [id]))[0];

  describe('submission', () => {
    it('needs a registration reference together with its own email', async () => {
      for (const wrong of [{ reference: 'ISPAE27-ZZZ' }, { email: 'binu@example.org' }, { email: 'new@example.org' }]) {
        expect((await call('submit', { ...entry, code: randomUUID(), ...wrong })).status).toBe(403);
      }
      expect(await rows('SELECT 1 FROM ispae_2027.abstracts')).toHaveLength(0);
      expect(await rows('SELECT 1 FROM ispae_2027.abstract_history')).toHaveLength(0);
    });

    it('works while registration is closed and stores the registered email', async () => {
      const { EVENT_GATES } = await import('../src/config/event.js');
      expect(EVENT_GATES.registrationOpen).toBe(false);
      const { code } = await submit();
      expect((await call('status', { code })).body).toMatchObject({ status: 'Submitted', email: 'asha@example.org' });
    });

    it('checks words, declarations, category, format and attachment on the server', async () => {
      const bad = [
        { body: 'word '.repeat(301) }, { declarations: declarations.slice(1) }, { declarations: undefined },
        { category: 'Z. Other' }, { preferred_format: 'Video' }, { title: ' ' }, { format: 'pdf', document: 'AAAA' },
      ];
      for (const extra of bad) expect((await call('submit', { ...entry, code: randomUUID(), ...extra })).status).toBe(400);
      await submit({ body: 'word '.repeat(300) });
    });

    it('returns the first receipt for a repeated request', async () => {
      const { code, id } = await submit();
      const again = await call('submit', { ...entry, code });
      expect(again.body.id).toBe(id);
      expect((await call('submit', { ...entry, code, title: 'Other' })).status).toBe(409);
      expect(await rows('SELECT 1 FROM ispae_2027.abstract_history')).toHaveLength(1);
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
    const staffActions = ['list', 'open', 'decide', 'hand-back', 'assign', 'reassign', 'reopen', 'download', 'faculty', 'invite', 'deactivate'];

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
      for (const action of ['assign', 'reassign', 'reopen', 'download', 'faculty', 'invite', 'deactivate']) {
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

    it('checks the live role again while saving', async () => {
      const { c, a } = await people();
      const { id, version } = await submit();
      await call('assign', { id, version, faculty: a.id }, c.token);
      const { decideAbstract, facultyOpen, abstractDocument, assignAbstract } = await import('./abstractWorkflow');
      const as = (who: { id: number }, role: 'coordinator' | 'faculty') => ({ id: who.id, name: '', role, origin });
      await pool.query('UPDATE ispae_2027.reviewers SET active=false, credential_id=NULL, public_key=NULL');
      await expect(decideAbstract(pool, as(a, 'faculty'), id, 2, 'Accepted (oral)', '')).rejects.toMatchObject({ status: 409 });
      await expect(facultyOpen(pool, as(a, 'faculty'), id)).rejects.toMatchObject({ status: 404 });
      await expect(assignAbstract(pool, as(c, 'coordinator'), id, 2, a.id, true)).rejects.toMatchObject({ status: 409 });
      await expect(abstractDocument(pool, as(c, 'coordinator'), id, 2)).rejects.toMatchObject({ status: 409 });
    });
  });

  describe('status changes', () => {
    /** Bring a new abstract to each status, then try every action on it. */
    const moves: Record<string, { by: 'c' | 'a'; data?: object; from: string[]; to: string }> = {
      assign: { by: 'c', from: ['Submitted'], to: 'With faculty' },
      reassign: { by: 'c', from: ['With faculty'], to: 'With faculty' },
      reopen: { by: 'c', data: { reason: 'New facts' }, from: ['Accepted (oral)', 'Accepted (e-poster)'], to: 'With faculty' },
      'hand-back': { by: 'a', data: { reason: 'Colleague' }, from: ['With faculty'], to: 'Submitted' },
    };
    const outcomes = ['Accepted (oral)', 'Accepted (e-poster)', 'Returned'];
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
      expect((await call('decide', { ...made, decision: 'Rejected', feedback: 'x' }, a.token)).status).toBe(400);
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
      expect((list.body as unknown as { id: number }[]).find(p => p.id === a.id)).toMatchObject({ active: true, enrolled: false, open: 0 });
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
        ('h1', 'T1', 'A', 'I', 'a@b.test', E'Category: A. Diabetes and metabolism | Preferred presentation: Poster\n\nText | one\n\nmore', '\\x25504446', 'pdf', $1, '', 1),
        ('h2', 'T2', 'A', 'I', 'a@b.test', E'Category: B. Growth and puberty | Preferred presentation: Oral or poster\n\nText two', NULL, NULL, 'Revision requested', 'Fix it', 2),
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
        { category: 'A. Diabetes and metabolism', preferred_format: 'E-poster', body: 'Text | one\n\nmore', status: 'Submitted', assignee_id: null },
        { category: 'B. Growth and puberty', preferred_format: 'Oral or e-poster', body: 'Text two', status: 'Returned', assignee_id: null },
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
      await call('assign', { ...first, faculty: a.id }, c.token);
      await call('assign', { ...second, faculty: a.id }, c.token);
      await call('decide', { id: second.id, version: 2, decision: 'Accepted (e-poster)', feedback: 'Good' }, a.token);
      await sql('database/abstract-workflow-rollback.sql');
      expect(await rows('SELECT status, body, feedback FROM ispae_2027.abstracts ORDER BY id')).toEqual([
        { status: 'Submitted', feedback: '', body: `Category: ${content.category} | Preferred presentation: Oral\n\n${content.body}` },
        { status: 'Accepted', feedback: 'Good', body: `Category: ${content.category} | Preferred presentation: Poster\n\n${content.body}` },
      ]);
      expect(await rows('SELECT 1 FROM ispae_2027.reviewers')).toHaveLength(0);
      expect(await rows('SELECT 1 FROM ispae_2027.review_sessions')).toHaveLength(0);
    });

    it.each(['Accepted', 'Rejected'])('stops at an old "%s" and changes nothing', async status => {
      await oldDatabase(status);
      const before = await rows(oldColumns);
      await refused('database/abstract-workflow.sql', /Nothing was changed/);
      expect(await rows(oldColumns)).toEqual(before);
    });
  });
});
