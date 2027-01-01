import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client, Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { emailSettings } from './email';
import { runEmailJobs, startEmailJobs } from './emailJobs';
import { localTestDatabase } from './localTestDatabase';
import { database } from './registerHandler';

// Every email goes to a fake provider on this computer.
const adminUrl = localTestDatabase(process.env.TEST_DATABASE_URL);

describe.skipIf(!adminUrl)('regular email work', () => {
  const name = 'ispae_jobs_test_' + randomUUID().replaceAll('-', '');
  let pool: Pool;
  let provider: Server;
  let reply: (call: number) => [number, unknown] | 'hang up' | Promise<[number, unknown]>;
  let keys: string[];
  let stop: undefined | (() => Promise<void>);

  beforeAll(async () => {
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.end();
    const target = new URL(adminUrl!);
    target.pathname = '/' + name;
    process.env.DATABASE_URL = target.href;
    pool = new Pool({ connectionString: target.href });
    await pool.query(readFileSync('db/schema.sql', 'utf8'));
    provider = createServer(async (req, res) => {
      keys.push(String(req.headers['idempotency-key']));
      const answer = await reply(keys.length);
      if (answer === 'hang up') return void req.socket.destroy();
      res.statusCode = answer[0];
      res.end(JSON.stringify(answer[1]));
    });
    await new Promise<void>(done => provider.listen(0, '127.0.0.1', done));
  });

  afterAll(async () => {
    provider.close();
    await database().end();
    await pool.end();
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.end();
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE registrations CASCADE');
    await pool.query(readFileSync('database/emails-rollback.sql', 'utf8'));
    await pool.query(readFileSync('database/emails.sql', 'utf8'));
    keys = [];
    reply = call => [200, { id: 'provider-' + call }];
    vi.stubEnv('RESEND_API_KEY', 'k');
    vi.stubEnv('EMAIL_FROM', 'a@b.test');
    const real = fetch;
    const endpoint = `http://127.0.0.1:${(provider.address() as AddressInfo).port}`;
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => real(endpoint, init));
  });

  afterEach(async () => {
    await stop?.();
    stop = undefined;
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function queue(...people: string[]) {
    for (const person of people) {
      await pool.query(`
        WITH saved AS (
          INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, is_member, dietary)
          VALUES ($1, 'Asha Nair', $2, '9999999999', 'Doctor', 'Hospital', 'Kochi', 'ISPAE Member', true, 'Veg') RETURNING id)
        INSERT INTO ispae_2027.email_outbox (kind, registration_id) SELECT 'registration_received', id FROM saved`,
        ['ISPAE27-' + randomUUID().replaceAll('-', '').slice(0, 24).toUpperCase(), person + '@example.org']);
    }
  }
  const statuses = async () => (await pool.query('SELECT status FROM ispae_2027.email_outbox ORDER BY id')).rows.map(row => row.status);
  const wait = { timeout: 4500, interval: 20 };

  it('sends each email once when the timer and the cron route run together', async () => {
    await queue('a', 'b', 'c', 'd', 'e');
    const results = await Promise.all([1, 2].map(() => runEmailJobs(pool, emailSettings()!)));
    expect(results.map(result => result.ok)).toEqual([true, true]);
    expect(results.reduce((all, result) => all + (result.ok ? result.sent : 0), 0)).toBe(5);
    expect([keys.length, new Set(keys).size]).toEqual([5, 5]);
  });

  it('works through the queue when a standalone server starts, and again after each pause', async () => {
    await queue('first');
    await pool.query("INSERT INTO ispae_2027.form_use (client, hour) VALUES ('old', now() - interval '2 days')");
    stop = startEmailJobs(50);
    await vi.waitFor(async () => expect(await statuses()).toEqual(['sent']), wait);
    await queue('second');
    await vi.waitFor(async () => expect(await statuses()).toEqual(['sent', 'sent']), wait);
    expect((await pool.query('SELECT 1 FROM ispae_2027.form_use')).rowCount).toBe(0);
  });

  it('tries again after the provider was away, with the same key', async () => {
    await queue('one');
    reply = call => call <= 2 ? 'hang up' : [200, { id: 'x' }];
    stop = startEmailJobs(50);
    await vi.waitFor(async () => expect([keys.length, await statuses()]).toEqual([2, ['sending']]), wait);
    await pool.query('UPDATE ispae_2027.email_outbox SET next_attempt_at=now()');
    await vi.waitFor(async () => expect(await statuses()).toEqual(['sent']), wait);
    expect(new Set(keys).size).toBe(1);
  });

  it('goes on after a run that failed', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    await pool.query('ALTER TABLE ispae_2027.email_outbox RENAME TO away');
    stop = startEmailJobs(50);
    await vi.waitFor(() => expect(said).toHaveBeenCalledWith('The email queue could not be processed.'), wait);
    await pool.query('ALTER TABLE ispae_2027.away RENAME TO email_outbox');
    await queue('one');
    await vi.waitFor(async () => expect(await statuses()).toEqual(['sent']), wait);
  });

  it('never starts a run before the last one has ended, and stops after the current one', async () => {
    await queue('one', 'two');
    let release = () => {};
    const held = new Promise<void>(done => { release = done; });
    reply = async call => { if (call === 1) await held; return [200, { id: 'x' + call }]; };
    stop = startEmailJobs(1);
    await vi.waitFor(() => expect(keys).toHaveLength(1), wait);
    await new Promise(done => setTimeout(done, 200));
    expect(keys).toHaveLength(1); // A second run would have taken the other email.
    let stopped = false;
    const stopping = stop().then(() => { stopped = true; });
    await new Promise(done => setTimeout(done, 100));
    expect(stopped).toBe(false);
    release();
    await stopping;
    expect(await statuses()).toEqual(['sent', 'sent']);
    await queue('late');
    await new Promise(done => setTimeout(done, 300));
    expect(await statuses()).toEqual(['sent', 'sent', 'queued']);
  });

  it('deletes old delegate links and ended sessions, and keeps the links that still count for the day', async () => {
    await pool.query(readFileSync('database/delegates.sql', 'utf8'));
    await pool.query(`
      INSERT INTO ispae_2027.delegate_links (token_hash, email, registered, created_at, expires_at)
      VALUES ('old', 'x', true, now() - interval '25 hours', now() - interval '24 hours'), ('counts', 'x', true, now() - interval '23 hours', now() - interval '22 hours');
      INSERT INTO ispae_2027.delegate_sessions (token_hash, email, expires_at) VALUES ('ended', 'x', now()), ('live', 'x', now() + interval '1 day')`);
    await runEmailJobs(pool, emailSettings()!);
    const left = await pool.query('SELECT token_hash FROM ispae_2027.delegate_links UNION ALL SELECT token_hash FROM ispae_2027.delegate_sessions');
    expect(left.rows.map(row => row.token_hash)).toEqual(['counts', 'live']);
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    await pool.query(readFileSync('database/delegates-rollback.sql', 'utf8'));
    const asked = vi.spyOn(pool, 'query');
    expect(await runEmailJobs(pool, emailSettings()!)).toMatchObject({ ok: true });
    expect(said).not.toHaveBeenCalled();
    // Nothing for the database to put in its own error log, on any run before the tables exist.
    expect((await Promise.allSettled(asked.mock.results.map(result => result.value))).filter(result => result.status === 'rejected')).toEqual([]);
    asked.mockRestore();
  });

  it('does nothing while email is not set up', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    await queue('one');
    await pool.query("INSERT INTO ispae_2027.form_use (client, hour) VALUES ('old', now() - interval '2 days')");
    stop = startEmailJobs(1);
    await new Promise(done => setTimeout(done, 200));
    expect([keys.length, await statuses()]).toEqual([0, ['queued']]);
    expect((await pool.query('SELECT 1 FROM ispae_2027.form_use')).rowCount).toBe(1);
  });
});
