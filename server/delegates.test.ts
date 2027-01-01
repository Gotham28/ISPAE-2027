import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Client, Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { abstractEmailOverview, deliver, emailQuotaUse, emailSettings, FINISH_DAILY_LIMIT, lockEmailQuota, roomForSignIn, SHARED_DAILY_LIMIT, signInsOpen, transaction } from './email';
import { signInLink } from './emailTemplates';
import { runEmailJobs } from './emailJobs';
import { deliverPasses } from './pass';
import { deliverReceipt } from './paymentJobs';
import { localTestDatabase } from './localTestDatabase';
import { type MyConference } from '../src/data/updates';

/** Work that the server does after it has answered. */
const background = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock('@vercel/functions', () => ({ waitUntil: (work: Promise<unknown>) => { background.push(work); } }));
/** "Finish" emails ask the payment provider first. Here nobody has paid. */
vi.mock('./payments', async original => ({ ...await original<typeof import('./payments')>(), checkUnfinished: async () => 'unfinished' }));
const gates = vi.hoisted(() => ({ delegateDashboardOpen: true, abstractPortalOpen: true }));
vi.mock('../src/config/event.js', async original => {
  const event = await original<typeof import('../src/config/event')>();
  return { ...event, EVENT_GATES: Object.assign(gates, { ...event.EVENT_GATES, ...gates }) };
});

const origin = 'https://conference.example.org';
const secret = 'PRIVATE';

describe('sign-in email', () => {
  it('holds the link in both versions, and nothing about the registration', () => {
    const link = origin + '/my-conference#token';
    const message = signInLink(link, origin, true);
    for (const part of [message.html, message.text]) {
      expect(part).toContain(link);
      expect(part).toContain('once, for 15 minutes');
      expect(part).toContain('If you did not ask for this link');
    }
    expect(message.subject).not.toContain('token');
  });
});

// Needs a server on this computer, never the real one. The tests make and remove a database of their own.
const url = localTestDatabase(process.env.TEST_DATABASE_URL);

describe.skipIf(!url)('delegate page', () => {
  const name = 'ispae_delegates_test_' + randomUUID().replaceAll('-', '');
  let pool: Pool;
  const rows = async (query: string, values: unknown[] = []) => (await pool.query(query, values)).rows;
  const sql = (file: string) => pool.query(readFileSync(file, 'utf8'));
  async function admin(command: string) {
    const client = new Client({ connectionString: url });
    await client.connect();
    await client.query(command);
    await client.end();
  }

  interface Sent { to: string; text: string; key: string }
  let sent: Sent[];
  let provider: () => Promise<[number, object]> | [number, object];
  let logged: string;

  beforeAll(async () => {
    await admin(`CREATE DATABASE ${name}`);
    process.env.DATABASE_URL = Object.assign(new URL(url!), { pathname: '/' + name }).href;
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    pool.on('error', () => {});
  });
  afterAll(async () => {
    const { database } = await import('./registerHandler');
    await database().end();
    await pool.end();
    await admin(`DROP DATABASE ${name} WITH (FORCE)`);
  });
  beforeEach(async () => {
    Object.assign(gates, { delegateDashboardOpen: true, abstractPortalOpen: true });
    background.length = 0;
    sent = [];
    logged = '';
    provider = () => [200, { id: 'x' }];
    vi.stubEnv('ISPAE_ORIGIN', origin);
    vi.stubEnv('RESEND_API_KEY', 'k');
    vi.stubEnv('EMAIL_FROM', 'a@b.test');
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      sent.push({ to: body.to[0], text: body.text, key: (init.headers as Record<string, string>)['Idempotency-Key'] });
      const [status, answer] = await provider();
      return new Response(JSON.stringify(answer), { status });
    });
    vi.spyOn(console, 'error').mockImplementation((...parts) => { logged += parts.join(' ') + '\n'; });
    await pool.query('DROP SCHEMA IF EXISTS ispae_2027 CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    for (const file of ['db/schema.sql', 'db/payments.sql', 'database/emails.sql', 'database/abstracts.sql', 'database/reviewers.sql',
      'database/abstract-workflow.sql', 'database/abstract-emails.sql', 'database/delegates.sql']) await sql(file);
    await register('asha@example.org', 'paid');
    await register('binu@example.org', 'paid', 'B');
  });
  afterEach(async () => {
    await Promise.all(background);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  /** Every private column holds the word that no answer may contain. */
  async function register(email: string, payment: string, letter = 'A', category = 'ISPAE Member') {
    const reference = 'ISPAE27-' + letter.repeat(24 / letter.length);
    await pool.query(`
      INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary,
        membership_no, payment_status, is_member)
      VALUES ($1,$2,$3,$4,$4,$4,$4,$5,'Veg',$4,$6,true)`, [reference, 'Dr ' + letter, email, secret, category, payment]);
    return reference;
  }
  const setPayment = (email: string, status: string) => pool.query('UPDATE registrations SET payment_status=$2 WHERE email=$1', [email, status]);

  let address = 0;
  const jar = (cookies: string[] | undefined) => cookies?.[0].split(';')[0] ?? '';
  interface Options { cookie?: string; from?: string; method?: string; url?: string; headers?: Record<string, string>; body?: unknown }
  async function call(action: string, data: object = {}, { cookie = '', from = '10.0.0.' + ++address, method = 'POST', url = '/api/delegates', headers = {}, body }: Options = {}) {
    const { default: handler } = await import('../api/delegates');
    const head: Record<string, unknown> = {};
    let answer: Buffer | string = '';
    const res = { statusCode: 200, setHeader(key: string, value: unknown) { head[key.toLowerCase()] = value; }, end(value: Buffer | string) { answer = value; } };
    const req = { method, url, body: body ?? { ...data, action },
      headers: { 'content-type': 'application/json', origin, host: 'conference.example.org', 'x-forwarded-for': from, cookie, ...headers } };
    await handler(req as unknown as IncomingMessage, res as unknown as ServerResponse);
    const text = String(answer);
    return { status: res.statusCode, text, head, cookie: jar(head['set-cookie'] as string[]), body: text.startsWith('{') ? JSON.parse(text) : undefined };
  }
  const settled = async () => { await Promise.all(background); };
  const tokenOf = (mail: Sent) => mail.text.match(/\/my-conference#([\w-]+)/)![1];
  async function link(email: string) {
    expect((await call('link', { email })).status).toBe(200);
    await settled();
    return tokenOf(sent.at(-1)!);
  }
  async function signIn(email: string) {
    const answer = await call('sign-in', { token: await link(email) });
    expect(answer.status).toBe(200);
    return answer.cookie;
  }
  const home = async (cookie: string) => (await call('home', {}, { cookie })).body as MyConference & { signedIn: true };
  async function post(title = 'Hello', format: string | null = null) {
    const [{ id }] = await rows(`INSERT INTO ispae_2027.updates (request_id, label, title, body, file, format)
      VALUES ($1, 'Update', $2, 'Text', $3, $4) RETURNING id`, [randomUUID(), title, format && Buffer.from('%PDF-1.7'), format]);
    return id as number;
  }
  async function abstract(email: string, status: string, title = 'Growth', feedback = 'Remarks') {
    await pool.query(`
      WITH f AS (INSERT INTO ispae_2027.reviewers (origin, email, name, role, credential_id, public_key)
        VALUES ('x', $5, $6, 'faculty', $5, '\\x00') RETURNING id)
      INSERT INTO ispae_2027.abstracts (code_hash, title, authors, institution, email, body, status, feedback, assignee_id)
      SELECT $5, $2, $6, $6, $1, $6, $3, $4, CASE WHEN $3='Submitted' THEN NULL ELSE id END FROM f`,
      [email, title, status, feedback, randomUUID(), secret]);
  }

  // ---------- The link ----------

  it('signs in once with a link, and a link that is only opened stays unused', async () => {
    const token = await link('Asha@Example.org');
    expect(sent[0].to).toBe('asha@example.org');
    // Opening the address is a page view without the token, which stays behind the #. Nothing is asked of the server.
    expect(await rows('SELECT used_at FROM ispae_2027.delegate_links')).toEqual([{ used_at: null }]);
    const first = await call('sign-in', { token });
    expect(first.status).toBe(200);
    expect(String(first.head['set-cookie'])).toMatch(/^__Host-ispae-delegate=[\w-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=2592000; Secure$/);
    expect(await home(first.cookie)).toMatchObject({ signedIn: true, view: 'full' });
    const second = await call('sign-in', { token });
    expect([second.status, second.cookie]).toEqual([403, '']);
  });

  it('refuses a link after 15 minutes, one that was altered and one that never existed, all in the same words', async () => {
    const token = await link('asha@example.org');
    const altered = (token[0] === 'A' ? 'B' : 'A') + token.slice(1);
    const wrong = [await call('sign-in', { token: altered }), await call('sign-in', { token: 'short' }), await call('sign-in', {})];
    const [{ minutes }] = await rows('SELECT extract(epoch FROM expires_at-created_at)/60 AS minutes FROM ispae_2027.delegate_links');
    expect(Number(minutes)).toBe(15);
    await pool.query("UPDATE ispae_2027.delegate_links SET expires_at=now() - interval '1 second'");
    wrong.push(await call('sign-in', { token }));
    expect(new Set(wrong.map(answer => answer.status + answer.text)).size).toBe(1);
    expect(wrong[0].status).toBe(403);
    expect(await rows('SELECT 1 FROM ispae_2027.delegate_sessions')).toEqual([]);
  });

  it('gives one session when ten requests use the same link at once', async () => {
    const token = await link('asha@example.org');
    const answers = await Promise.all(Array.from({ length: 10 }, () => call('sign-in', { token })));
    expect(answers.filter(answer => answer.status === 200)).toHaveLength(1);
    expect((await rows('SELECT 1 FROM ispae_2027.delegate_sessions'))).toHaveLength(1);
  });

  it('cancels the other unused links of that mailbox, and nobody else\u2019s', async () => {
    const [first, second, other] = [await link('asha@example.org'), await link('asha@example.org'), await link('binu@example.org')];
    expect((await call('sign-in', { token: second })).status).toBe(200);
    expect((await call('sign-in', { token: first })).status).toBe(403);
    expect((await call('sign-in', { token: other })).status).toBe(200);
    expect(await rows('SELECT 1 FROM ispae_2027.delegate_links')).toHaveLength(3); // They still count for the day.
    await pool.query('TRUNCATE ispae_2027.form_use');
    // Both at once, in the order where each would wait for the other: the first is held up before it can start.
    const pair = [await link('asha@example.org'), await link('asha@example.org')];
    const holder = await pool.connect();
    await holder.query('BEGIN');
    await holder.query('SELECT 1 FROM ispae_2027.delegate_links WHERE token_hash=$1 FOR UPDATE', [createHash('sha256').update(pair[0]).digest('hex')]);
    const answers = [];
    for (const token of pair) {
      answers.push(call('sign-in', { token }));
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    await holder.query('COMMIT');
    holder.release();
    expect((await Promise.all(answers)).map(answer => answer.status)).toEqual([200, 403]);
  });

  it('stores tokens as hashes only', async () => {
    const token = await link('asha@example.org');
    const cookie = (await call('sign-in', { token })).cookie.split('=')[1];
    const stored = JSON.stringify([await rows('SELECT * FROM ispae_2027.delegate_links'), await rows('SELECT * FROM ispae_2027.delegate_sessions')]);
    for (const value of [token, cookie]) {
      expect(stored).not.toContain(value);
      expect(stored).toContain(createHash('sha256').update(value).digest('hex'));
    }
  });

  it('answers a known and an unknown address alike, before anything is looked up or sent', async () => {
    let release = () => {};
    const held = new Promise<void>(done => { release = done; });
    provider = async () => { await held; return [200, { id: 'x' }]; };
    const known = await call('link', { email: 'asha@example.org' });
    const unknown = await call('link', { email: 'nobody@example.org' });
    expect([known.status, known.text]).toEqual([unknown.status, unknown.text]);
    expect(known.head).toEqual(unknown.head);
    release();
    await settled();
    expect(sent.map(mail => mail.to)).toEqual(['asha@example.org']);
  });

  it('answers before it looks at the registrations at all', async () => {
    const lock = await pool.connect();
    await lock.query('BEGIN; LOCK TABLE registrations IN ACCESS EXCLUSIVE MODE');
    const answers = [await call('link', { email: 'asha@example.org' }), await call('link', { email: 'nobody@example.org' })];
    expect(answers.map(answer => answer.status)).toEqual([200, 200]);
    await lock.query('ROLLBACK');
    lock.release();
    await settled();
    expect(sent).toHaveLength(1);
  });

  it('signs nobody in without the mailbox, also someone who registers with the address of another person', async () => {
    await register('binu@example.org', 'pending', 'C');
    await call('link', { email: 'binu@example.org' });
    await settled();
    expect(sent.map(mail => mail.to)).toEqual(['binu@example.org']);
    expect((await call('link', { email: 'x<binu@example.org>' })).status).toBe(400);
    expect((await call('home')).body).toEqual({ signedIn: false });
  });

  it('builds the link from the setting, and refuses other websites and a forged host', async () => {
    for (const headers of [{ origin: 'https://evil.example' }, { origin: '' }, { host: 'evil.example' }] as Record<string, string>[]) {
      for (const action of ['link', 'sign-in', 'home', 'updates', 'sign-out']) {
        expect([action, (await call(action, { email: 'asha@example.org' }, { headers })).status]).toEqual([action, 403]);
      }
    }
    await settled();
    expect(sent).toEqual([]);
    await call('link', { email: 'asha@example.org' }, { headers: { 'x-forwarded-host': 'evil.example', forwarded: 'host=evil.example' } });
    await settled();
    expect(sent[0].text).toContain(origin + '/my-conference#');
    expect(sent[0].text).not.toContain('evil');
  });

  it('says that sign-in is not available while email or the address is not set up', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    expect((await call('link', { email: 'asha@example.org' })).status).toBe(503);
    vi.stubEnv('ISPAE_ORIGIN', '');
    expect((await call('link', { email: 'asha@example.org' })).status).toBe(503);
  });

  // ---------- Limits ----------

  it('allows three links an hour and five a day for one mailbox, known or not', async () => {
    for (const email of ['asha@example.org', 'nobody@example.org']) {
      const ask = async () => (await call('link', { email })).status;
      expect([await ask(), await ask(), await ask(), await ask()]).toEqual([200, 200, 200, 429]);
      await pool.query("UPDATE ispae_2027.form_use SET hour=hour - interval '2 hours'");
      expect([await ask(), await ask(), await ask()]).toEqual([200, 200, 429]);
      await pool.query("UPDATE ispae_2027.form_use SET hour=hour - interval '25 hours'");
      expect(await ask()).toBe(200);
      await pool.query('TRUNCATE ispae_2027.form_use');
    }
    const together = await Promise.all(Array.from({ length: 9 }, () => call('link', { email: 'binu@example.org' })));
    expect(together.filter(answer => answer.status === 200)).toHaveLength(3);
  });

  it('counts Gmail spellings as one mailbox', async () => {
    const statuses = [];
    for (const email of ['a.b@gmail.com', 'ab@gmail.com', 'ab+x@googlemail.com', 'a.b+y@gmail.com']) statuses.push((await call('link', { email })).status);
    expect(statuses).toEqual([200, 200, 200, 429]);
  });

  it('allows twenty requests an hour from one connection', async () => {
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await call('link', { email: `p${i}@example.org` }, { from: '10.9.9.9' })).status);
    expect(statuses).toEqual([...Array(20).fill(200), 429]);
  });

  it('sends nothing when it cannot count', async () => {
    await pool.query('ALTER TABLE ispae_2027.form_use RENAME TO away');
    expect((await call('link', { email: 'asha@example.org' })).status).toBe(503);
    await settled();
    expect(sent).toEqual([]);
  });

  const fillLinks = (count: number, registered = true) => pool.query(
    "INSERT INTO ispae_2027.delegate_links (token_hash, email, used_at, registered) SELECT gen_random_uuid(), 'x', now(), $2 FROM generate_series(1, $1) i", [count, registered]);
  const room = (registered = true) => transaction(pool, client => roomForSignIn(client, registered));
  const open = () => transaction(pool, signInsOpen);
  /** "Finish your registration" emails. */
  const fillQueue = (count: number, status = 'sent', letter = 'Q') => pool.query(`
    WITH r AS (INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary, payment_status)
      SELECT $3 || i, 'q', 'q' || i || '@example.org', '1', 'd', 'i', 's', 'c', 'Veg', 'pending' FROM generate_series(1, $1) i RETURNING id)
    INSERT INTO ispae_2027.email_outbox (kind, registration_id, status, first_attempt_at, sent_at)
    SELECT 'registration_received', id, $2, CASE WHEN $2='sent' THEN now() END, CASE WHEN $2='sent' THEN now() END FROM r`, [count, status, letter]);

  it('sends paid people 20 sign-in emails a day, then gives everyone the usual answer', async () => {
    await fillLinks(19);
    await link('asha@example.org');
    expect(logged).toBe('');
    const full = [await call('link', { email: 'binu@example.org' }), await call('link', { email: 'nobody@example.org' })];
    await settled();
    for (const answer of full) expect([answer.status, answer.text]).toEqual([200, full[0].text]);
    expect(sent).toHaveLength(1);
    // The organisers can see in the server log that someone who paid got no link, but not who.
    expect(logged).toBe('A registered person asked for a sign-in link, but no email is left for it today.\n');
    await pool.query("UPDATE ispae_2027.delegate_links SET created_at=now() - interval '25 hours'");
    await link('binu@example.org');
    expect(sent).toHaveLength(2);
  });

  it('never passes the 20 when many people ask at once', async () => {
    await fillLinks(18);
    for (const letter of 'CDEFG') await register(letter.toLowerCase() + '@example.org', 'paid', letter);
    // Another email is taking its place in the limit. Nobody may count until that is done.
    const other = await pool.connect();
    await other.query('BEGIN');
    await lockEmailQuota(other);
    await Promise.all([...'cdefg'].map(letter => call('link', { email: letter + '@example.org' })));
    await new Promise(resolve => setTimeout(resolve, 300));
    const early = sent.length;
    await other.query('COMMIT');
    other.release();
    expect(early).toBe(0);
    await settled();
    expect(sent).toHaveLength(2);
  });

  it('counts only emails that went out or may have', async () => {
    provider = () => [422, { name: 'validation_error' }];
    await call('link', { email: 'asha@example.org' });
    await settled();
    expect(await rows('SELECT 1 FROM ispae_2027.delegate_links')).toEqual([]);
    provider = () => [500, {}];
    await call('link', { email: 'asha@example.org' });
    await settled();
    expect(await rows('SELECT 1 FROM ispae_2027.delegate_links')).toHaveLength(1);
    expect(sent.slice(-2).map(mail => mail.key)[0]).toBe(sent.at(-1)!.key);
    expect(logged).not.toMatch(/asha|@|my-conference#/);
  });

  it('says so to every address alike, only when other emails leave no place', async () => {
    await news('submitted', 39, 'sent');
    await fillLinks(1);
    expect([await open(), await room()]).toEqual([true, false]);
    await news('submitted', 1, 'sent');
    const full = [await call('link', { email: 'asha@example.org' }), await call('link', { email: 'nobody@example.org' })];
    expect(full.map(answer => [answer.status, answer.text])).toEqual([[429, full[0].text], [429, full[0].text]]);
    await settled();
    expect(sent).toEqual([]);
  });

  it('lets unpaid people use 10 a day, silently, and still serves those who paid', async () => {
    const answers = [];
    for (const letter of 'CDEFGHIJKLMN') {
      await register(letter.toLowerCase() + '@example.org', letter < 'H' ? 'pending' : letter < 'K' ? 'unverified' : 'refunded', letter);
      answers.push(await call('link', { email: letter.toLowerCase() + '@example.org' }));
      await settled();
    }
    expect(sent).toHaveLength(10);
    expect(logged).toBe(''); // Anyone can cause this, so it is not logged.
    answers.push(await call('link', { email: 'nobody@example.org' }));
    for (const answer of answers) expect([answer.status, answer.text]).toEqual([200, answers[0].text]);
    await link('asha@example.org');
    expect(sent).toHaveLength(11);
    // One paid registration on the address is enough, as for the full view.
    await register('c@example.org', 'paid', 'O');
    await pool.query('TRUNCATE ispae_2027.form_use');
    await link('c@example.org');
    expect(sent).toHaveLength(12);
  });

  it('never gives unpaid people more than 10 when many ask at once', async () => {
    await fillLinks(8, false);
    await fillLinks(15); // Those of registered people do not count towards the 10.
    for (const letter of 'CDEFG') await register(letter.toLowerCase() + '@example.org', 'pending', letter);
    await Promise.all([...'cdefg'].map(letter => call('link', { email: letter + '@example.org' })));
    await settled();
    expect(sent).toHaveLength(2);
  });

  /** Confirmed payments whose receipt and pass still have to go out. */
  const pay = (count: number) => pool.query(`
    WITH r AS (INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary, payment_status)
      SELECT 'P' || i, 'p', 'payer' || i || '@example.org', '1', 'd', 'i', 's', 'c', 'Veg', 'paid' FROM generate_series(1, $1) i RETURNING id),
    o AS (INSERT INTO payment_orders (registration_id, mode, razorpay_order_id, category, tariff_period, currency, amount_minor, status)
      SELECT id, 'live', 'order_' || id, 'c', 'p', 'INR', 100, 'paid' FROM r RETURNING id)
    INSERT INTO payment_transactions (razorpay_payment_id, order_id, amount_minor, currency, status, captured_at)
    SELECT 'pay_' || id, id, 100, 'INR', 'captured', now() FROM o`, [count]);

  /** Receipts can be sent, to the stand-in provider. */
  function receiptsOn() {
    for (const [name, value] of Object.entries({
      PAYMENT_EMAILS_ENABLED: 'true', PAYMENT_MODE: 'live', PAYMENT_RECEIPTS_FROM: 'a@b.test', RAZORPAY_KEY_ID: ['rzp', 'live', 'x'].join('_'),
      RAZORPAY_KEY_SECRET: 'x', RAZORPAY_WEBHOOK_SECRET: 'y', PAYMENT_ADMIN_TOKEN: 'z', VERCEL: '', VERCEL_ENV: '',
    })) vi.stubEnv(name, value);
  }
  /** Sends what is left of the shares of paid people, receipts and decisions. Every email really goes to the provider. */
  async function expectTheKeptShares() {
    const before = sent.length;
    for (let i = 0; i < 20; i++) {
      await register(`payee${i}@example.org`, 'paid', 'Z' + i);
      await link(`payee${i}@example.org`);
    }
    expect(sent.slice(before).map(mail => mail.to)).toEqual(Array.from({ length: 20 }, (_, i) => `payee${i}@example.org`));
    receiptsOn();
    await pay(20);
    for (let i = 0; i < 20; i++) expect([i, await deliverReceipt()]).toEqual([i, true]);
    await news('returned', 20);
    expect(await deliver(pool, emailSettings()!, { abstractsOnly: true, pauseMs: 1 })).toBe(20);
    expect(sent.length - before).toBe(60);
    const { everything } = await transaction(pool, emailQuotaUse);
    expect(everything).toBe(SHARED_DAILY_LIMIT);
  }

  /** News about an abstract for its author. 'returned' is a decision, 'submitted' is one of the other emails. */
  let authors = 0;
  async function news(event: 'returned' | 'submitted', count = 1, status = 'queued') {
    for (let i = 0; i < count; i++) {
      await abstract(`author${authors++}@example.org`, event === 'returned' ? 'Returned' : 'Submitted');
      await pool.query(`
        WITH a AS (SELECT max(id) AS id FROM ispae_2027.abstracts), h AS (
          INSERT INTO ispae_2027.abstract_history (abstract_id, version, event, status) SELECT id, 1, $1, initcap($1) FROM a RETURNING id)
        INSERT INTO ispae_2027.email_outbox (kind, history_id, status, first_attempt_at, sent_at)
        SELECT 'abstract_author', id, $2, CASE WHEN $2='sent' THEN now() - interval '1 minute' END, CASE WHEN $2='sent' THEN now() - interval '1 minute' END FROM h`, [event, status]);
    }
  }

  it('still sends paid people their links, then later receipts and decisions, when unpaid and "finish" emails are used up', async () => {
    await fillQueue(FINISH_DAILY_LIMIT);
    for (let i = 0; i < 12; i++) {
      await register(`fake${i}@example.org`, 'pending', 'Y' + i);
      await call('link', { email: `fake${i}@example.org` });
      await settled();
    }
    expect(sent).toHaveLength(10);
    await expectTheKeptShares();
  }, 20000);

  it('keeps the same shares from the other abstract emails, which get only what "finish" and unpaid people leave', async () => {
    await news('submitted', 25);
    expect(await deliver(pool, emailSettings()!, { abstractsOnly: true, pauseMs: 1 })).toBe(20);
    await expectTheKeptShares();
  }, 20000);

  it('lets decisions beyond their 20 use free places, but not those of paid people or receipts', async () => {
    await news('returned', 45);
    const { limit } = await abstractEmailOverview(pool); // What coordinators read under Emails.
    expect(limit).toBe(40);
    expect(await deliver(pool, emailSettings()!, { abstractsOnly: true, pauseMs: 1 })).toBe(limit);
    expect([await room(), await room(false)]).toEqual([true, false]);
    receiptsOn();
    await fillLinks(20);
    await pay(20);
    for (let i = 0; i < 20; i++) expect([i, await deliverReceipt()]).toEqual([i, true]);
  }, 20000);

  it('keeps nothing more while the page is off, so abstract emails go out as before', async () => {
    gates.delegateDashboardOpen = false;
    await fillQueue(10);
    await news('submitted', 45);
    expect(await deliver(pool, emailSettings()!, { abstractsOnly: true, pauseMs: 1 })).toBe(40);
    await news('returned', 25);
    expect(await deliver(pool, emailSettings()!, { abstractsOnly: true, pauseMs: 1 })).toBe(20);
    expect((await abstractEmailOverview(pool)).limit).toBe(60);
  }, 20000);

  it('gives "finish" emails at most 10 a day, and fewer when the kept places need them', async () => {
    await pool.query('DROP TABLE payment_orders CASCADE'); // Without online payment nobody has to be asked about.
    await news('submitted', 12, 'sent');
    await fillQueue(15, 'queued');
    expect(await deliver(pool, emailSettings()!, { pauseMs: 1 })).toBe(8);
    await pool.query("UPDATE ispae_2027.email_outbox SET first_attempt_at=now() - interval '25 hours', sent_at=now() - interval '25 hours' WHERE status='sent'");
    await fillQueue(15, 'queued', 'R');
    expect(await deliver(pool, emailSettings()!, { pauseMs: 1 })).toBe(10);
  }, 20000);

  // ---------- What a delegate may read ----------

  const FULL = {
    top: ['abstracts', 'email', 'registrations', 'signedIn', 'updates', 'view'], registration: ['category', 'name', 'payment', 'reference', 'registered_at'],
    abstract: ['feedback', 'number', 'status', 'title'], updates: ['more', 'posts'],
    post: ['body', 'edited_at', 'file', 'id', 'label', 'published_at', 'title', 'version'], file: ['format', 'size'],
  };
  const keys = (value: object) => Object.keys(value).sort();

  it('answers with exactly the listed fields', async () => {
    await abstract('asha@example.org', 'Returned');
    await post('With file', 'pdf');
    const cookie = await signIn('asha@example.org');
    const { text, body, head } = await call('home', {}, { cookie });
    expect(keys(body)).toEqual(FULL.top);
    expect(body.email).toBe('asha@example.org');
    expect(keys(body.registrations[0])).toEqual(FULL.registration);
    expect(keys(body.abstracts[0])).toEqual(FULL.abstract);
    expect(keys(body.updates)).toEqual(FULL.updates);
    expect(keys(body.updates.posts[0])).toEqual(FULL.post);
    expect(keys(body.updates.posts[0].file)).toEqual(FULL.file);
    expect(text).not.toMatch(new RegExp(secret + '|Veg|pay_|order_'));
    expect(head['cache-control']).toBe('no-store');
  });

  it('shows nobody the record of someone else, whatever the request asks for', async () => {
    await abstract('binu@example.org', 'Returned', 'Secret of Binu');
    const cookie = await signIn('asha@example.org');
    const [{ id }] = await rows("SELECT id FROM registrations WHERE email='binu@example.org'");
    const mine = await call('home', {}, { cookie });
    expect(mine.body.registrations).toHaveLength(1);
    expect(mine.body.abstracts).toEqual([]);
    for (const extra of [{ id }, { email: 'binu@example.org' }, { ref: 'ISPAE27-' + 'B'.repeat(24) }, { reference: 'ISPAE27-' + 'B'.repeat(24) }, { registration_id: id }, { number: 1 }, { code: 'x' }]) {
      for (const action of ['home', 'updates']) expect((await call(action, extra, { cookie })).text).not.toMatch(/Dr B|B{24}|Secret of Binu/);
    }
    expect((await call('home', { id }, { cookie })).text).toBe(mine.text);
  });

  it('hides feedback while an abstract is being reviewed or is withdrawn', async () => {
    const all = ['Submitted', 'With faculty', 'Returned', 'Accepted (oral)', 'Accepted (e-poster)', 'Rejected', 'Withdrawn'];
    for (const status of all) await abstract('asha@example.org', status, status);
    const mine = await home(await signIn('asha@example.org'));
    expect(mine.abstracts!.filter(item => item.feedback).map(item => item.status)).toEqual(['Rejected', 'Accepted (e-poster)', 'Accepted (oral)', 'Returned']);
    expect(mine.abstracts).toHaveLength(all.length);
  });

  it('gives the full view to paid and partly refunded people, and the limited view to all others', async () => {
    await post('Members only', 'pdf');
    await abstract('asha@example.org', 'Returned');
    const cookie = await signIn('asha@example.org');
    for (const [status, view] of [['pending', 'limited'], ['paid', 'full'], ['refunded', 'limited'], ['partially_refunded', 'full'], ['unverified', 'limited']]) {
      await setPayment('asha@example.org', status);
      const { body, text } = await call('home', {}, { cookie });
      expect([status, body.view]).toEqual([status, view]);
      expect(body.registrations[0].payment).toBe(status);
      expect(body.abstracts).toHaveLength(1);
      if (view === 'limited') {
        expect(keys(body)).toEqual(['abstracts', 'email', 'registrations', 'signedIn', 'view']);
        expect(keys(body.registrations[0])).toEqual(['category', 'payment', 'reference']);
        expect(text).not.toMatch(/Members only|updates|more/);
      }
    }
  });

  it('counts people the organisers added with a manual confirmation', async () => {
    await pool.query("UPDATE registrations SET reference_code='SAMPLE001', payment_status='unverified' WHERE email='asha@example.org'");
    const cookie = await signIn('asha@example.org');
    expect((await home(cookie)).view).toBe('limited');
    // The same change as in db/prepareProductionPayments.mjs, taken from there.
    const source = readFileSync('db/prepareProductionPayments.mjs', 'utf8');
    const confirm = source.match(/UPDATE public\.registrations r\s+SET (payment_status = 'paid', manual_payment_confirmed_at = now\(\))/)![1];
    await pool.query(`UPDATE public.registrations r SET ${confirm} WHERE r.email='asha@example.org'`);
    expect(await home(cookie)).toMatchObject({ view: 'full', registrations: [{ reference: 'SAMPLE001', payment: 'paid' }] });
  });

  it('gives the full view for one paid and one unpaid registration on the same email, and lists both', async () => {
    await register('ASHA@example.org', 'pending', 'C');
    const mine = await home(await signIn('asha@example.org'));
    expect([mine.view, mine.registrations.map(item => item.payment)]).toEqual(['full', ['paid', 'pending']]);
  });

  it('refuses posts and files to the limited view, and everything to a stranger', async () => {
    const id = await post('Members only', 'pdf');
    const cookie = await signIn('asha@example.org');
    const file = (who: string) => call('', {}, { cookie: who, method: 'GET', url: '/api/delegates?file=' + id });
    expect([(await file(cookie)).status, (await call('updates', {}, { cookie })).status]).toEqual([200, 200]);
    for (const status of ['pending', 'refunded', 'unverified']) {
      await setPayment('asha@example.org', status);
      for (const answer of [await file(cookie), await call('updates', {}, { cookie }), await call('updates', { before: id + 1 }, { cookie })]) {
        expect(answer.status).toBe(403);
        expect(answer.text).not.toMatch(/Members only|PDF/);
      }
    }
    for (const who of ['', '__Host-ispae-delegate=' + 'x'.repeat(43)]) {
      expect([(await file(who)).status, (await call('updates', {}, { cookie: who })).status]).toEqual([401, 401]);
      expect((await call('home', {}, { cookie: who })).body).toEqual({ signedIn: false });
    }
  });

  it('keeps the gateway test out, before and after it signed in', async () => {
    await register('tester@example.org', 'paid', 'D', 'Test');
    await call('link', { email: 'tester@example.org' });
    await settled();
    expect(sent).toEqual([]);
    const cookie = await signIn('asha@example.org');
    await pool.query("UPDATE registrations SET category='Test' WHERE email='asha@example.org'");
    expect((await call('home', {}, { cookie })).body).toEqual({ signedIn: false });
  });

  it('ends with the registration, after 30 days and on sign out', async () => {
    const cookie = await signIn('asha@example.org');
    const [{ days }] = await rows('SELECT extract(epoch FROM expires_at-created_at)/86400 AS days FROM ispae_2027.delegate_sessions');
    expect(Number(days)).toBe(30);
    const out = await call('sign-out', {}, { cookie });
    expect(String(out.head['set-cookie'])).toContain('Max-Age=0');
    expect((await call('home', {}, { cookie })).body).toEqual({ signedIn: false });
    const again = await signIn('asha@example.org');
    await pool.query("UPDATE ispae_2027.delegate_sessions SET expires_at=now()");
    expect((await call('home', {}, { cookie: again })).body).toEqual({ signedIn: false });
    const third = await signIn('asha@example.org');
    await pool.query("DELETE FROM registrations WHERE email='asha@example.org'");
    expect((await call('home', {}, { cookie: third })).body).toEqual({ signedIn: false });
  });

  // ---------- When something is missing or off ----------

  it('works without the abstract tables, as on production now, and shows no abstracts while that portal is closed', async () => {
    await post();
    const cookie = await signIn('asha@example.org');
    gates.abstractPortalOpen = false;
    expect((await home(cookie)).abstracts).toBeNull();
    gates.abstractPortalOpen = true;
    await pool.query('DROP SCHEMA ispae_2027 CASCADE');
    await sql('database/emails.sql');
    await sql('database/delegates.sql');
    await post('Still here');
    const mine = await home(await signIn('asha@example.org'));
    expect(mine).toMatchObject({ view: 'full', abstracts: null, updates: { posts: [{ title: 'Still here' }] } });
  });

  it('refuses everything before the database is touched while the switch is off', async () => {
    const cookie = await signIn('asha@example.org');
    gates.delegateDashboardOpen = false;
    const { database } = await import('./registerHandler');
    const spies = [vi.spyOn(database(), 'query'), vi.spyOn(database(), 'connect')];
    for (const action of ['link', 'sign-in', 'sign-out', 'home', 'updates', 'nonsense']) {
      expect([action, (await call(action, { email: 'asha@example.org' }, { cookie })).status]).toEqual([action, 503]);
    }
    expect((await call('', {}, { cookie, method: 'GET', url: '/api/delegates?file=1' })).status).toBe(503);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it('never stops a registration, a lookup, the email queue or the daily run when its own tables are missing', async () => {
    await sql('database/delegates-rollback.sql');
    expect((await call('link', { email: 'asha@example.org' })).status).toBe(503);
    await news('returned');
    expect(await runEmailJobs(pool, emailSettings()!)).toMatchObject({ ok: true, sent: 1 });
    expect((await transaction(pool, emailQuotaUse)).everything).toBe(1);
    const { register: handler } = await import('./registerHandler');
    let text = '';
    const res = { statusCode: 0, setHeader() {}, end(value: string) { text = value; } };
    const ask = async (body: object) => {
      await handler({ method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.1.1.1' }, body } as unknown as IncomingMessage, res as unknown as ServerResponse);
      return [res.statusCode, JSON.parse(text).ok];
    };
    expect(await ask({ action: 'lookup', email: 'asha@example.org', ref: 'ISPAE27-' + 'A'.repeat(24) })).toEqual([200, true]);
    vi.stubEnv('PAYMENT_MODE', '');
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('VERCEL_ENV', '');
    expect(await ask({ action: 'register', email: 'new@example.org', name: 'Dr New', contactNo: '0000000', designation: 'd', institution: 'i', stateCity: 's',
      category: 'ISPAE Member', dietary: 'Veg' })).toEqual([201, true]);
    await settled();
    expect(await rows("SELECT o.status FROM ispae_2027.email_outbox o JOIN registrations r ON r.id=o.registration_id WHERE r.email='new@example.org'")).toEqual([{ status: 'queued' }]);
    expect(logged).not.toContain('delegate');
  });

  it('refuses requests it does not know', async () => {
    expect((await call('nonsense')).status).toBe(400);
    expect((await call('', {}, { method: 'PUT' })).status).toBe(405);
    expect((await call('home', {}, { headers: { 'content-type': 'text/plain' } })).status).toBe(415);
    expect((await call('', {}, { body: '{broken' })).status).toBe(400);
    expect((await call('link', { email: 'a@b.test', padding: 'x'.repeat(5000) })).status).toBe(413);
  });

  it('applies twice and rolls back without changing another table', async () => {
    await abstract('asha@example.org', 'Returned');
    await news('returned');
    const mine = '^(delegate_|updates?(_|$))';
    /** Every row of every other table, with its indexes, rights and triggers. */
    const contents = async () => {
      const tables = await rows(`SELECT n.nspname || '.' || quote_ident(c.relname) AS name, c.relacl::text AS rights, c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname IN ('public', 'ispae_2027') AND c.relkind IN ('r', 'S', 'v') AND c.relname !~ $1 ORDER BY 1`, [mine]);
      expect(tables.length).toBeGreaterThan(15);
      const all = [];
      for (const table of tables) all.push(table, table.relkind === 'r' ? await rows(`SELECT to_jsonb(t) AS row FROM ${table.name} t ORDER BY 1`) : []);
      return [all, await rows("SELECT indexdef FROM pg_indexes WHERE schemaname IN ('public', 'ispae_2027') AND tablename !~ $1 ORDER BY 1", [mine]),
        await rows('SELECT tgrelid::regclass::text AS t, tgname FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1, 2')];
    };
    const others = async () => JSON.stringify([
      await contents(),
      await rows(`SELECT table_schema, table_name, column_name, data_type, column_default, is_nullable FROM information_schema.columns
        WHERE table_schema IN ('public', 'ispae_2027') AND table_name !~ '^(delegate_|update)' ORDER BY 1, 2, 3`),
      await rows(`SELECT conrelid::regclass::text AS t, conname, pg_get_constraintdef(oid) AS d FROM pg_constraint
        WHERE connamespace::regnamespace::text IN ('public', 'ispae_2027') AND conrelid::regclass::text !~ 'delegate_|update' ORDER BY 1, 2`),
      await rows('SELECT * FROM registrations ORDER BY id'), await rows('SELECT * FROM ispae_2027.email_outbox ORDER BY id'),
    ]);
    await sql('database/delegates-rollback.sql');
    const before = await others();
    await sql('database/delegates.sql');
    await post('Kept');
    await sql('database/delegates.sql');
    expect(await rows('SELECT title FROM ispae_2027.updates')).toEqual([{ title: 'Kept' }]);
    expect(await others()).toBe(before);
    await sql('database/delegates-rollback.sql');
    await sql('database/delegates-rollback.sql');
    expect(await others()).toBe(before);
    expect(await rows("SELECT 1 FROM information_schema.tables WHERE table_schema='ispae_2027' AND table_name ~ '^(delegate_|update)'")).toEqual([]);
  });

  describe('with passes', () => {
    const passes = () => deliverPasses(pool, emailSettings()!, { pauseMs: 1, gapMs: 1 });
    const waiting = async () => (await rows("SELECT count(*)::int AS count FROM ispae_2027.delegate_passes WHERE email_status='waiting'"))[0].count;
    const use = () => transaction(pool, emailQuotaUse);
    beforeEach(async () => {
      await sql('database/passes.sql');
      receiptsOn();
      vi.stubEnv('PASS_EMAILS_FROM', new Date(Date.now() - 3600_000).toISOString().replace(/\.\d+/, ''));
    });
    async function receipts() {
      let count = 0;
      while (await deliverReceipt()) count++;
      return count;
    }

    /** Each step sends as many of its kind as will go out, for real. 20 people have paid: each waits for a receipt and a pass. */
    const steps = {
      passes, receipts,
      finish: async () => { await fillQueue(15, 'queued'); return deliver(pool, emailSettings()!, { pauseMs: 1 }); },
      unpaid: async () => {
        for (let i = 0; i < 12; i++) {
          await register(`fake${i}@example.org`, 'pending', 'Y' + i);
          await call('link', { email: `fake${i}@example.org` });
          await settled();
        }
        return sent.filter(mail => mail.to.startsWith('fake')).length;
      },
      paid: async () => {
        for (let i = 0; i < 20; i++) {
          await register(`payee${i}@example.org`, 'paid', 'Z' + i);
          // The page says that a link is on its way, and it is.
          expect((await call('link', { email: `payee${i}@example.org` })).status).toBe(200);
          await settled();
          expect(sent.at(-1)!.to).toBe(`payee${i}@example.org`);
        }
        return 20;
      },
      decisions: async () => { await news('returned', 20); return deliver(pool, emailSettings()!, { abstractsOnly: true, pauseMs: 1 }); },
    };
    type Step = keyof typeof steps;

    it.each<[Step[], Partial<Record<Step, number>>]>([
      [['finish', 'unpaid', 'passes', 'paid', 'receipts', 'decisions'], { finish: 10, unpaid: 10, passes: 0 }],
      [['passes', 'finish', 'unpaid', 'receipts', 'decisions', 'paid'], { passes: 20, finish: 0, unpaid: 0 }],
      [['decisions', 'receipts', 'finish', 'passes', 'paid', 'unpaid'], { finish: 10, passes: 10, unpaid: 0 }],
      [['unpaid', 'paid', 'passes', 'decisions', 'finish', 'receipts'], { unpaid: 10, passes: 10, finish: 0 }],
    ])('keeps the places of decisions, receipts and paid people on a full day: %s', async (order, others) => {
      await pay(20);
      const count: Partial<Record<Step, number>> = {};
      for (const step of order) count[step] = await steps[step]();
      expect(count).toEqual({ decisions: 20, receipts: 20, paid: 20, ...others });
      expect([sent.length, (await use()).everything, logged]).toEqual([80, SHARED_DAILY_LIMIT, '']);
      // What did not go out waits, and goes out once the places are free again.
      expect([await passes(), await waiting()]).toEqual([0, 20 - count.passes!]);
      await pool.query(`UPDATE ispae_2027.email_outbox SET first_attempt_at=first_attempt_at - interval '25 hours', sent_at=sent_at - interval '25 hours';
        UPDATE ispae_2027.delegate_links SET created_at=created_at - interval '25 hours';
        UPDATE ispae_2027.delegate_passes SET email_first_attempt_at=email_first_attempt_at - interval '25 hours', email_sent_at=email_sent_at - interval '25 hours';
        UPDATE payment_transactions SET receipt_first_attempt_at=receipt_first_attempt_at - interval '25 hours', receipt_sent_at=receipt_sent_at - interval '25 hours', captured_at=captured_at - interval '25 minutes'`);
      expect([await passes(), await waiting()]).toEqual([20 - count.passes!, 0]);
      expect(sent.filter(mail => mail.key.startsWith('ispae-2027-pass-')).map(mail => mail.to).sort()).toEqual(Array.from({ length: 20 }, (_, i) => `payer${i + 1}@example.org`).sort());
    }, 30000);

    it('leave room for every waiting receipt, also beyond 20, and count none twice', async () => {
      await pay(30);
      expect(await passes()).toBe(10); // 80 less 20 decisions, 30 waiting receipts and 20 paid sign-ins.
      expect(await receipts()).toBe(30);
      expect(await steps.paid()).toBe(20);
      expect(await steps.decisions()).toBe(20);
      expect((await use()).everything).toBe(SHARED_DAILY_LIMIT);
    }, 30000);

    it('keep places for the receipts of payments still to come', async () => {
      await pay(5);
      await fillQueue(10);
      await fillLinks(8, false);
      expect([await passes(), await waiting()]).toEqual([2, 3]); // 18 went out; 20 decisions, 20 receipts and 20 paid sign-ins are kept.
      expect(await receipts()).toBe(5);
    });

    it('take the places that sent receipts no longer need kept', async () => {
      await pay(25);
      for (let i = 0; i < 15; i++) expect(await deliverReceipt()).toBe(true);
      expect(await passes()).toBe(15); // 15 sent receipts, 10 that wait, 20 decisions, 20 paid sign-ins.
    }, 30000);

    it('count one email of each kind exactly once', async () => {
      expect(await use()).toMatchObject({ everything: 0 });
      await pay(1);
      expect([await receipts(), await passes()]).toEqual([1, 1]);
      await fillQueue(1);
      await news('returned', 1, 'sent');
      await news('submitted', 1, 'sent');
      await link('asha@example.org');
      await fillLinks(1, false);
      expect(await use()).toEqual({ everything: 7, abstracts: 2, finish: 1, receipts: 1, passes: 1, signIns: { paid: 1, unpaid: 1 } });
    });

    it('go out as before while the page is off, next to everything but decisions and waiting receipts', async () => {
      gates.delegateDashboardOpen = false;
      await pay(25);
      await fillQueue(20);
      expect(await passes()).toBe(15); // 80 less 20 that went out, 20 decisions and 25 waiting receipts.
      for (let i = 0; i < 10; i++) await deliverReceipt();
      expect(await passes()).toBe(0);
    }, 30000);
  });
});
