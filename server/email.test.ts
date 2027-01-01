import { localTestDatabase } from './localTestDatabase';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client, Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { backgroundEmails, currentStaffRecipient, deliver, FINISH_DAILY_LIMIT, emailSettings, inBackground, runLimit, type EmailSettings } from './email';
import { abstractEmail, finishRegistration, passEmail, paymentReceipt, registeredEmail, signInLink, type AbstractNews } from './emailTemplates';

/** Work that the server does after it has answered. */
const background = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock('@vercel/functions', () => ({ waitUntil: (work: Promise<unknown>) => { background.push(work); } }));

const gate = vi.hoisted(() => ({ open: true }));
vi.mock('../src/config/event.js', async original => {
  const event = await original<typeof import('../src/config/event')>();
  return { ...event, EVENT_GATES: { ...event.EVENT_GATES, get registrationOpen() { return gate.open; } } };
});

const sample = { name: 'Asha Nair', email: 'asha@example.org', category: 'ISPAE Member', referenceCode: 'ISPAE27-ABC', createdAt: '' };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('finish your registration email', () => {
  it('gives the reference and says that the person is not registered yet, in both versions', () => {
    const message = finishRegistration(sample, 'https://site.test', true);
    expect(message.subject).toBe('Finish your ISPAE 2027 registration');
    for (const part of [message.html, message.text]) {
      expect(part).toContain('ISPAE27-ABC');
      expect(part).toContain('we have not received your payment. You are not registered yet.');
      expect(part).not.toMatch(/you are registered|thank you for registering|received your registration/i);
      expect(part).toContain('https://site.test/register');
    }
  });

  it('never repeats the typed name, which could be a message to a stranger', () => {
    const typed = { ...sample, name: 'your payment failed' };
    const message = finishRegistration(typed, 'https://site.test', true);
    expect(message.html + message.text + message.subject).not.toContain('your payment failed');
    expect(message.text).toContain('Dear delegate,');
  });

  it('escapes values', () => {
    expect(finishRegistration({ ...sample, category: '<img src=x>' }, 'https://site.test', false).html).not.toContain('<img src=x>');
  });

  it('stays off until a key and a sender are set', () => {
    expect(emailSettings({ RESEND_API_KEY: 'k' })).toBeNull();
    expect(emailSettings({ RESEND_API_KEY: 'k', EMAIL_FROM: 'a@b.test' })).not.toBeNull();
  });
});

describe('payment receipt', () => {
  const payment = { referenceCode: 'ISPAE27-ABC', category: 'ISPAE Member', paymentId: 'pay_1', currency: 'INR', amountMinor: 950000, capturedAt: new Date('2027-01-01T09:30:00Z') };

  it('gives the same facts in both versions, and the same email on a retry', () => {
    const message = paymentReceipt(payment, 'https://site.test');
    expect(message.subject).toBe('You are registered for ISPAE 2027: payment receipt');
    for (const part of [message.html, message.text]) {
      for (const fact of ['You are registered for the 10th ISPAE Biennial Meeting 2027. Your payment is confirmed.', 'KAPE received your registration payment of INR 9500.00.', 'ISPAE Member', '1/1/2027, 3:00:00 pm IST', 'ISPAE27-ABC', 'pay_1', '15–17 October 2027', 'Hotel Udayasamudra', 'Keep this reference private.', 'choose Check registration', 'https://site.test/register#registration-form']) expect(part).toContain(fact);
    }
    expect(paymentReceipt({ ...payment }, 'https://site.test')).toEqual(message);
  });

  it('escapes values', () => {
    expect(paymentReceipt({ ...payment, category: '<img src=x>' }, 'https://site.test').html).not.toContain('<img src=x>');
  });
});

describe('email headings', () => {
  const pass = { qr: Buffer.from('qr'), category: 'C', dates: 'D' };
  const emails = {
    finish: finishRegistration(sample, 'https://site.test', true).html,
    receipt: paymentReceipt({ referenceCode: 'R', category: 'C', paymentId: 'P', currency: 'INR', amountMinor: 1, capturedAt: new Date(0) }, 'https://site.test').html,
    abstract: abstractEmail({ kind: 'abstract_author', number: 12, event: 'withdrawn', status: 'Withdrawn' }, 'https://site.test', 'https://site.test', true).html,
    signIn: signInLink('https://site.test/my-conference#x', 'https://site.test', true).html,
    pass: passEmail(pass, 'https://site.test', true).html,
    registered: registeredEmail({ ...pass, referenceCode: 'R', added: true }, 'https://site.test', true).html,
  };

  it('use the font of the site and never a serif', () => {
    for (const html of Object.values(emails)) {
      expect(html).not.toMatch(/georgia|times|[^-]serif/i);
      expect(html).toContain("url('https://site.test/fonts/arima.woff2')");
      for (const [, fonts] of html.matchAll(/font-family:([^;"]+)[;"]/g)) expect(fonts).toMatch(/^Arima$|, ?sans-serif( !important)?$/);
    }
    expect(emails.abstract).toMatch(/<h1[^>]*font-family:Arima[^>]*>Abstract #12 has been withdrawn<\/h1>/);
  });

  it('are pictures with the same words, at half their real size', () => {
    const shown = Object.values(emails).flatMap(html => [...html.matchAll(/images\/email\/(heading-[a-z-]+\.png)" alt="([^"]+)" width="(\d+)" height="(\d+)"/g)]);
    expect(new Set(shown.map(([, , words]) => words))).toEqual(new Set(['Finish your registration', 'You are registered', 'Your sign-in link', 'Your conference pass', '10th ISPAE Biennial Meeting 2027']));
    for (const [, file, , width, height] of shown) {
      const png = readFileSync(new URL(`../public/images/email/${file}`, import.meta.url));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([Number(width) * 2, Number(height) * 2]);
    }
  });
});

describe('queued staff email origin', () => {
  it('requires the staff account to remain active, retain its role and match the delivery origin', () => {
    expect(currentStaffRecipient('abstract_faculty', true, 'faculty', 'https://site.test', 'https://site.test')).toBe(true);
    expect(currentStaffRecipient('abstract_faculty', false, 'faculty', 'https://site.test', 'https://site.test')).toBe(false);
    expect(currentStaffRecipient('abstract_faculty', true, 'coordinator', 'https://site.test', 'https://site.test')).toBe(false);
    expect(currentStaffRecipient('abstract_coordinator', true, 'coordinator', 'https://old.test', 'https://site.test')).toBe(false);
    expect(currentStaffRecipient('account_invited', true, 'faculty', 'https://site.test', '')).toBe(false);
    expect(currentStaffRecipient('account_enrolled', true, 'faculty', 'https://site.test', 'https://site.test')).toBe(true);
    expect(currentStaffRecipient('account_enrolled', true, 'coordinator', 'https://site.test', 'https://site.test')).toBe(true);
  });
});

describe('emails about the presenter', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-08-20T00:00:00Z') }); });
  afterEach(() => { vi.useRealTimers(); });
  const accepted: AbstractNews = { kind: 'abstract_author', number: 12, event: 'accepted', status: 'Accepted (oral)' };
  const reminder: AbstractNews = { kind: 'abstract_reminder', number: 12, event: null, status: null };
  /** Both versions of an email. Every sentence must be in each of them. */
  const parts = (news: AbstractNews) => {
    const { html, text } = abstractEmail(news, 'https://site.test', 'https://site.test', true);
    return [html, text];
  };

  it('say by when the presenter must be registered and paid, and how to confirm them', () => {
    for (const news of [accepted, { ...accepted, paid: false, presentBy: null }, reminder]) {
      for (const part of parts(news)) {
        expect(part).toContain('the presenting author must be registered and paid by 15 September 2027. The presenter can be you or a co-author.');
        expect(part).toContain('Confirm your own registration or create a private link for your co-author to confirm theirs.');
        expect(part).toContain('https://site.test/abstracts');
      }
    }
  });

  it('use the later date of the abstract, on its day in India', () => {
    for (const presentBy of ['2027-09-20T18:29:59.999Z', new Date('2027-09-20T18:29:59.999Z')]) {
      for (const part of [...parts({ ...accepted, presentBy }), ...parts({ ...reminder, presentBy })]) {
        expect(part).toContain('registered and paid by 20 September 2027');
        expect(part).not.toContain('15 September');
      }
    }
  });

  it('ask only for the payment once a presenter is confirmed', () => {
    for (const news of [{ ...accepted, linked: true }, { ...reminder, linked: true }]) {
      for (const part of parts(news)) {
        expect(part).toContain('registration is not paid, so they are not registered yet. The payment must be confirmed by 15 September 2027.');
        expect(part).not.toMatch(/confirm the presenter|still needs|must be registered/);
      }
    }
    expect(abstractEmail({ ...reminder, linked: true }, 'https://site.test', 'https://site.test', true).subject)
      .toBe('ISPAE 2027: Abstract #12: the presenter’s payment is not confirmed');
  });

  it('ask for nothing once the payment is confirmed', () => {
    for (const part of parts({ ...accepted, paid: true })) {
      expect(part).toContain('Nothing more is needed.');
      expect(part).not.toMatch(/must be registered|September/);
    }
  });

  it('directs late payments to the secretariat for review', () => {
    for (const part of parts({ ...accepted, linked: true, paidLate: true })) {
      expect(part).toContain('The presenter paid after the 15 September 2027 deadline. Please write to the conference secretariat for review.');
      expect(part).not.toContain('Nothing more is needed.');
    }
  });

  it('send an author who is too late to the secretariat', () => {
    vi.setSystemTime(Date.parse('2027-09-16T00:00:00+05:30'));
    for (const part of parts(accepted)) {
      expect(part).toContain('had to be registered and paid by 15 September 2027. That date has passed');
      expect(part).not.toContain('create a private link');
    }
  });

  it('name no fee, and leave the presenter out of every other email', () => {
    const news: AbstractNews[] = [accepted, { ...accepted, paid: true }, reminder,
      ...(['submitted', 'resubmitted', 'returned', 'rejected', 'withdrawn'] as const).map(event => ({
        ...accepted, event, status: ({ submitted: 'Submitted', resubmitted: 'With faculty', returned: 'Returned', rejected: 'Rejected', withdrawn: 'Withdrawn' } as const)[event],
      }))];
    news.forEach((item, i) => {
      const [, text] = parts(item);
      expect(text).not.toMatch(/₹|INR|USD|Rs\.?\s?\d|\bfee\b/i);
      if (i > 2) expect(text).not.toMatch(/registered and paid|15 September/);
    });
  });
});

describe('daily run', () => {
  it('refuses the daily run without its secret', async () => {
    const { default: cron } = await import('../api/cron/emails');
    const call = async (authorization?: string) => {
      const res = { statusCode: 0, setHeader() {}, end() {} };
      await cron({ headers: { authorization } } as unknown as IncomingMessage, res as unknown as ServerResponse);
      return res.statusCode;
    };
    expect(await call('Bearer undefined')).toBe(401);
    vi.stubEnv('CRON_SECRET', 'right');
    expect(await call()).toBe(401);
    expect(await call('Bearer wrong')).toBe(401);
    expect(await call('Bearer right')).toBe(503);
  });

  it('answers, and does not throw, when the database address is missing', async () => {
    const { default: cron } = await import('../api/cron/emails');
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const [name, value] of [['CRON_SECRET', 'right'], ['RESEND_API_KEY', 'k'], ['EMAIL_FROM', 'a@b.test'], ['DATABASE_URL', '']]) vi.stubEnv(name, value);
    let body = '';
    const res = { statusCode: 0, setHeader() {}, end(text: string) { body = text; } };
    await cron({ headers: { authorization: 'Bearer right' } } as unknown as IncomingMessage, res as unknown as ServerResponse);
    expect([res.statusCode, JSON.parse(body)]).toEqual([503, { ok: false }]);
    expect(said).toHaveBeenCalledWith('The email queue could not be processed.');
    said.mockRestore();
  });
});

describe('stopping a standalone server', () => {
  it('waits for the emails that were started after an answer, also one that fails', async () => {
    let finish = () => {};
    let done = false;
    void inBackground(new Promise<void>(end => { finish = end; }));
    void inBackground(Promise.reject(new Error('x')).catch(() => {}));
    const all = backgroundEmails().then(() => { done = true; });
    await new Promise(next => setTimeout(next, 20));
    expect(done).toBe(false);
    finish();
    await all;
    expect(done).toBe(true);
  });

  it('starts no email so late that it could outlast the 40 seconds', () => {
    vi.stubEnv('VERCEL', '');
    const slowest = 5000 + 1000 + 5000; // An answer that never comes, a pause, and one more try.
    expect(runLimit() + slowest).toBeLessThan(40000 - 2000);
    vi.stubEnv('VERCEL', '1');
    expect(runLimit()).toBe(35000);
  });
});

// The named local database is only an admin connection. Tests use a disposable database per run.
const adminUrl = localTestDatabase(process.env.TEST_DATABASE_URL);

it('rejects database options before a fixture can connect', () => {
  expect(() => localTestDatabase('postgres://127.0.0.1/test?host=remote.invalid')).toThrow('without options');
  expect(() => localTestDatabase('postgres://localhost/test?database=other')).toThrow('without options');
  expect(() => localTestDatabase('https://localhost/test')).toThrow('local PostgreSQL');
});

describe.skipIf(!adminUrl)('email queue', () => {
  let pool: Pool;
  let databaseUrl: string;
  let databaseName: string;
  let provider: Server;
  let settings: EmailSettings;
  let reply: (n: number) => [number, unknown] | 'hang up';
  let calls: { key: string; authorization?: string; body: { from: string; reply_to?: string; to: string[]; html: string } }[];

  beforeAll(async () => {
    databaseName = 'ispae_email_test_' + randomUUID().replaceAll('-', '');
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${databaseName}`);
    await admin.end();
    const target = new URL(adminUrl!);
    target.pathname = '/' + databaseName;
    databaseUrl = target.href;
    process.env.DATABASE_URL = databaseUrl;
    pool = new Pool({ connectionString: databaseUrl });
    await pool.query(readFileSync('db/schema.sql', 'utf8'));
    provider = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      calls.push({ key: String(req.headers['idempotency-key']), authorization: req.headers.authorization, body: JSON.parse(Buffer.concat(chunks).toString()) });
      const answer = reply(calls.length);
      if (answer === 'hang up') return void req.socket.destroy();
      res.statusCode = answer[0];
      res.end(JSON.stringify(answer[1]));
    });
    await new Promise<void>(done => provider.listen(0, '127.0.0.1', done));
    settings = { key: 'k', from: 'ISPAE <a@b.test>', site: 'https://site.test', endpoint: `http://127.0.0.1:${(provider.address() as AddressInfo).port}` };
  });

  afterAll(async () => {
    provider.close();
    await pool.end();
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`DROP DATABASE ${databaseName} WITH (FORCE)`);
    await admin.end();
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE registrations CASCADE');
    await pool.query(readFileSync('database/emails-rollback.sql', 'utf8'));
    await pool.query(readFileSync('database/emails.sql', 'utf8'));
    await pool.query(readFileSync('database/emails.sql', 'utf8'));
    gate.open = true;
    calls = [];
    background.length = 0;
    reply = n => [200, { id: 'provider-' + n }];
  });

  /** Register through the real handler, with sending off unless the settings are in the environment. */
  const start = (email: string, address?: string) => post({
    action: 'register', name: 'Asha Nair', email, contactNo: '9999999999', designation: 'Doctor',
    institution: 'Hospital', stateCity: 'Kochi', category: 'ISPAE Member', dietary: 'Veg',
  }, address);

  /** The same, as if the 30 minutes to pay were over. */
  async function register(email: string, address?: string) {
    const answer = await start(email, address);
    await pool.query("UPDATE ispae_2027.email_outbox SET next_attempt_at=now() WHERE status='queued' AND attempts=0").catch(() => {});
    return answer;
  }

  async function post(body: Record<string, string>, address = '192.0.2.1') {
    const { register: handler } = await import('./registerHandler');
    let text = '';
    const res = { statusCode: 0, setHeader() {}, end(body: string) { text = body; } };
    const req = { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': address }, body };
    await handler(req as unknown as IncomingMessage, res as unknown as ServerResponse);
    return { status: res.statusCode, ...JSON.parse(text) };
  }
  const rows = async () => (await pool.query('SELECT status, attempts, last_error, provider_id FROM ispae_2027.email_outbox ORDER BY id')).rows;
  const later = (time: string) => pool.query(`
    UPDATE ispae_2027.email_outbox SET next_attempt_at=now(), first_attempt_at=first_attempt_at - $1::interval`, [time]);

  /** Let the server send, to the fake provider. */
  function sendingOn() {
    vi.stubEnv('RESEND_API_KEY', 'k');
    vi.stubEnv('EMAIL_FROM', 'a@b.test');
    vi.stubEnv('EMAIL_REPLY_TO', 'office@b.test');
    const real = fetch;
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => real(settings.endpoint, init));
  }
  const fast = { pauseMs: 0 };

  it('emails someone who has not paid once, in the first run after 30 minutes', async () => {
    sendingOn();
    const first = await start('one@example.org');
    expect(first).toMatchObject({ status: 201, registration: { emailing: true, registered: false } });
    expect(first.registration.id).toBeUndefined();
    await Promise.all(background);
    const wait = (time: string) => pool.query('UPDATE ispae_2027.email_outbox SET next_attempt_at=next_attempt_at - $1::interval', [time]);
    await wait('29 minutes');
    expect([await deliver(pool, settings), calls.length]).toEqual([0, 0]);
    await wait('1 minute');
    expect(await deliver(pool, emailSettings()!)).toBe(1);
    expect(calls[0]).toMatchObject({ authorization: 'Bearer k', body: { from: 'a@b.test', reply_to: 'office@b.test', to: ['one@example.org'] } });
    expect(calls[0].body.html).toContain(first.registration.referenceCode);
    for (let run = 0; run < 2; run++) expect(await deliver(pool, settings)).toBe(0);
    expect((await start('one@example.org')).status).toBe(409);
    await Promise.all(background);
    await wait('2 days');
    expect(await deliver(pool, settings)).toBe(0);
    expect(calls).toHaveLength(1);
  });

  it('sends that email at once when the same email tries again, and says nothing of what is saved', async () => {
    sendingOn();
    const { registration } = await start('one@example.org');
    const again = await start('ONE@example.org');
    expect(again).toEqual({ status: 409, error: expect.stringContaining('started with this email but it is not paid, so you are not registered yet') });
    expect(again.error).toContain('We will also email the reference to this address.');
    for (const saved of [registration.referenceCode, registration.name, registration.category]) expect(JSON.stringify(again)).not.toContain(saved);
    await Promise.all(background);
    expect(calls.map(call => call.body.to)).toEqual([['one@example.org']]);
    const third = await start('one@example.org');
    expect(third.error).toContain('The reference is also in the email we sent to this address.');
    await Promise.all(background);
    expect(await deliver(pool, settings)).toBe(0);
    expect(calls).toHaveLength(1);
  });

  it('keeps places in the daily limit free for receipts', async () => {
    await pool.query(`
      WITH saved AS (INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary)
        SELECT 'ISPAE27-' || n, 'Sample', n || '@example.org', '9', 'Doctor', 'H', 'K', 'ISPAE Member', 'Veg' FROM generate_series(1, $1::int) n RETURNING id)
      INSERT INTO ispae_2027.email_outbox (kind, registration_id) SELECT 'registration_received', id FROM saved`, [FINISH_DAILY_LIMIT + 5]);
    expect(await deliver(pool, settings, fast)).toBe(FINISH_DAILY_LIMIT);
    expect(await deliver(pool, settings, fast)).toBe(0);
    await pool.query("UPDATE ispae_2027.email_outbox SET first_attempt_at=now() - interval '25 hours', sent_at=now() - interval '25 hours' WHERE status='sent'");
    expect(await deliver(pool, settings, fast)).toBe(5);
  });

  it('keeps the email waiting while sending is not set up', async () => {
    expect(await register('one@example.org')).toMatchObject({ status: 201, registration: { emailing: false } });
    expect(await deliver(pool, settings)).toBe(1);
  });

  it('answers a repeated try without waiting for the provider, even when that fails', async () => {
    sendingOn();
    expect(await start('one@example.org')).toMatchObject({ status: 201, registration: { referenceCode: expect.any(String) } });
    let answer = () => {};
    vi.stubGlobal('fetch', () => new Promise((_, reject) => { answer = () => reject(new Error('down')); }));
    expect((await start('one@example.org')).status).toBe(409);
    await vi.waitFor(async () => expect((await rows())[0].status).toBe('sending'));
    vi.stubGlobal('fetch', () => Promise.reject(new Error('down')));
    answer();
    await Promise.all(background);
    expect(await rows()).toMatchObject([{ status: 'sending', last_error: 'no answer' }]);
    expect((await pool.query('SELECT 1 FROM registrations')).rowCount).toBe(1);
  });

  it('takes plain addresses only', async () => {
    for (const email of ['x1<victim@example.org>', 'a,b@example.org', '"a b"@example.org', 'a@example', 'a@example.org;b@example.org']) {
      expect((await register(email)).status).toBe(400);
    }
    expect((await register("o'neil+ispae@mail.example.org")).status).toBe(201);
  });

  it('limits registrations from one connection, without storing its address', async () => {
    for (let i = 0; i < 20; i++) expect((await register(`d${i}@example.org`)).status).toBe(201);
    expect((await register('d20@example.org')).status).toBe(429);
    expect((await pool.query('SELECT 1 FROM registrations')).rowCount).toBe(20);
    expect((await register('d20@example.org', '192.0.2.2')).status).toBe(201);
    expect(JSON.stringify((await pool.query('SELECT * FROM ispae_2027.form_use')).rows)).not.toContain('192.0.2');
  });

  it('limits versions of one mailbox, also when they arrive together', async () => {
    const versions = ['a.sha', 'asha', 'asha+1', 'asha+2', 'as.ha+3', 'asha+4', 'ash.a', 'asha+5'];
    const answers = await Promise.all(versions.map((name, i) => register(name + (i % 2 ? '@gmail.com' : '@googlemail.com'), '192.0.2.' + i)));
    expect(answers.map(answer => answer.status).sort()).toEqual([201, 201, 201, 201, 201, 429, 429, 429]);
    expect(await rows()).toHaveLength(5);
    expect((await register('asha@mail.example.org')).status).toBe(201);
    expect((await register('ashab@example.org')).status).toBe(201);
    expect((await register('+a@example.org')).status).toBe(201);
    expect((await register('+b@example.org')).status).toBe(201);
    for (const name of versions) expect((await register(name + '@example.org')).status).toBe(201);
  });

  it('finds a registration while registration is closed, but takes no new one', async () => {
    const { registration } = await register('one@example.org');
    gate.open = false;
    const found = await post({ action: 'lookup', email: 'One@example.org', ref: registration.referenceCode.toLowerCase() });
    expect(found).toMatchObject({ status: 200, registration: { referenceCode: registration.referenceCode } });
    expect((await post({ action: 'lookup', email: 'two@example.org', ref: registration.referenceCode })).status).toBe(404);
    expect((await register('two@example.org')).status).toBe(503);
    expect((await post({})).status).toBe(503);
    expect((await pool.query('SELECT 1 FROM registrations')).rowCount).toBe(1);
  });

  it('does not find imported records, whose references can be guessed', async () => {
    await register('one@example.org');
    await pool.query("UPDATE registrations SET reference_code='ISPAE27-PDF001'");
    expect((await post({ action: 'lookup', email: 'one@example.org', ref: 'ISPAE27-PDF001' })).status).toBe(404);
  });

  it('stops guessing at references, by email address and by connection', async () => {
    const { registration } = await register('one@example.org');
    const look = (email: string, ref: string, address?: string) => post({ action: 'lookup', email, ref }, address);
    for (let i = 0; i < 10; i++) expect((await look('one@example.org', 'ISPAE27-P0000' + i, '192.0.2.' + i)).status).toBe(404);
    expect((await look('one@example.org', registration.referenceCode, '192.0.2.99')).status).toBe(429);
    for (let i = 0; i < 20; i++) expect((await look(`d${i}@example.org`, 'ISPAE27-P00001', '192.0.2.50')).status).toBe(404);
    expect((await look('d20@example.org', 'ISPAE27-P00001', '192.0.2.50')).status).toBe(429);
    expect((await register('two@example.org', '192.0.2.50')).status).toBe(201);
    await pool.query('DROP TABLE ispae_2027.form_use');
    expect((await look('one@example.org', registration.referenceCode)).status).toBe(503);
  });

  it('shares the lookup limit across Gmail aliases while keeping the actual registered email exact', async () => {
    const { registration } = await register('a.sha@gmail.com');
    const look = (email: string, address: string) => post({ action: 'lookup', email, ref: registration.referenceCode }, address);
    expect((await look('a.sha@gmail.com', '192.0.2.99')).status).toBe(200);
    for (let i = 0; i < 9; i++) expect((await look(`asha+${i}@googlemail.com`, `192.0.2.${i}`)).status).toBe(404);
    expect((await look('a.sha+other@gmail.com', '192.0.2.99')).status).toBe(429);
    for (let i = 0; i < 11; i++) expect((await look(`asha+${i}@example.org`, `192.0.2.${i}`)).status).toBe(404);
  });

  it('saves the registration when the queue is missing', async () => {
    await pool.query(readFileSync('database/emails-rollback.sql', 'utf8'));
    expect((await register('one@example.org')).status).toBe(201);
    expect((await pool.query('SELECT 1 FROM registrations')).rowCount).toBe(1);
  });

  it('never emails registrations made before the queue existed', async () => {
    await register('old@example.org');
    await pool.query(readFileSync('database/emails-rollback.sql', 'utf8'));
    await pool.query(readFileSync('database/emails.sql', 'utf8'));
    expect(await deliver(pool, settings)).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it('sends each email once when several runs overlap', async () => {
    for (let i = 0; i < 6; i++) await register(`d${i}@example.org`);
    const sent = await Promise.all([1, 2, 3, 4].map(() => deliver(pool, settings)));
    expect(sent.reduce((a, b) => a + b)).toBe(6);
    expect(new Set(calls.map(call => call.key)).size).toBe(6);
    expect(calls).toHaveLength(6);
  });

  it('repeats an unanswered email with the same key', async () => {
    await register('one@example.org');
    reply = n => n === 1 ? 'hang up' : [200, { id: 'x' }];
    expect(await deliver(pool, settings)).toBe(1);
    expect(calls).toHaveLength(2);
    expect(calls[0].key).toBe(calls[1].key);
  });

  it('leaves an unclear email to a person once a repeat could be a second copy', async () => {
    await register('one@example.org');
    reply = n => n === 1 ? 'hang up' : [429, { name: 'rate_limit_exceeded' }];
    expect(await deliver(pool, settings)).toBe(0);
    expect(await rows()).toMatchObject([{ status: 'sending' }]);
    await later('24 hours');
    reply = () => [200, { id: 'x' }];
    expect(await deliver(pool, settings)).toBe(0);
    expect(await rows()).toMatchObject([{ status: 'check' }]);
    expect(calls).toHaveLength(2);
  });

  it('never gives up on, or repeats, an unclear email that is refused afterwards', async () => {
    await register('one@example.org');
    reply = n => n === 1 ? 'hang up' : [422, { name: 'validation_error' }];
    expect(await deliver(pool, settings, fast)).toBe(0);
    expect(await rows()).toMatchObject([{ status: 'sending', last_error: '422 validation_error' }]);
    await later('24 hours');
    expect(await deliver(pool, settings, fast)).toBe(0);
    expect(await rows()).toMatchObject([{ status: 'check' }]);
    expect(calls).toHaveLength(2);
  });

  it('goes on when an unclear email is refused, now and in the next run', async () => {
    await register('bad@example.org');
    await register('one@example.org');
    reply = n => n === 1 ? 'hang up' : calls.at(-1)?.body.to[0] === 'bad@example.org' ? [422, { name: 'validation_error' }] : [200, { id: 'x' }];
    expect(await deliver(pool, settings, fast)).toBe(1);
    await later('12 hours');
    await register('two@example.org');
    calls = [];
    reply = () => [200, { id: 'x' }];
    await deliver(pool, settings, fast);
    expect(calls.map(call => call.body.to[0])).toEqual(['two@example.org', 'bad@example.org']);
  });

  it('tries an unclear email again in a later run, with the same key', async () => {
    await register('one@example.org');
    reply = () => 'hang up';
    expect(await deliver(pool, settings, fast)).toBe(0);
    await later('12 hours');
    reply = () => [200, { id: 'x' }];
    expect(await deliver(pool, settings, fast)).toBe(1);
    expect(new Set(calls.map(call => call.key)).size).toBe(1);
  });

  it('stops at an outage, and leaves the other emails untouched for the next run', async () => {
    for (let i = 0; i < 5; i++) await register(`d${i}@example.org`);
    reply = () => [500, {}];
    expect(await deliver(pool, settings, fast)).toBe(0);
    expect((await rows()).map(row => row.status)).toEqual(['sending', 'queued', 'queued', 'queued', 'queued']);
    await later('12 hours');
    reply = () => [200, { id: 'x' }];
    expect(await deliver(pool, settings, fast)).toBe(5);
  });

  it('does not give up on any email because of a wrong setting', async () => {
    for (let i = 0; i < 5; i++) await register(`d${i}@example.org`);
    reply = () => [422, { name: 'validation_error' }];
    expect(await deliver(pool, settings, fast)).toBe(0);
    expect(calls).toHaveLength(3);
    expect((await rows()).every(row => row.status === 'queued')).toBe(true);
    await later('12 hours');
    reply = () => [200, { id: 'x' }];
    expect(await deliver(pool, settings, fast)).toBe(5);
  });

  it('slows down when it sends too fast, and goes on', async () => {
    for (let i = 0; i < 3; i++) await register(`d${i}@example.org`);
    reply = n => n === 2 ? [429, { name: 'rate_limit_exceeded' }] : [200, { id: 'x' }];
    expect(await deliver(pool, settings, fast)).toBe(3);
  });

  it.each([401, 403])('waits when our account is refused (%i), however often', async status => {
    await register('one@example.org');
    reply = () => [status, {}];
    for (let i = 0; i < 8; i++) { await deliver(pool, settings, fast); await later('12 hours'); }
    expect(await rows()).toMatchObject([{ status: 'queued', attempts: 0 }]);
  });

  it('leaves an email to a person when an earlier version may have gone out', async () => {
    await register('one@example.org');
    reply = () => [409, { name: 'invalid_idempotent_request' }];
    expect(await deliver(pool, settings, fast)).toBe(0);
    expect(await rows()).toMatchObject([{ status: 'check' }]);
  });

  it('sends what is waiting in the daily run, and clears old counts', async () => {
    await register('one@example.org');
    await pool.query("UPDATE ispae_2027.form_use SET hour=hour - interval '2 days'");
    sendingOn();
    vi.stubEnv('CRON_SECRET', 'right');
    const { default: cron } = await import('../api/cron/emails');
    let text = '';
    const res = { statusCode: 0, setHeader() {}, end(body: string) { text = body; } };
    await cron({ headers: { authorization: 'Bearer right' } } as unknown as IncomingMessage, res as unknown as ServerResponse);
    expect(JSON.parse(text)).toEqual({ ok: true, sent: 1, passes: 0, waiting: [] });
    expect((await pool.query('SELECT 1 FROM ispae_2027.form_use')).rowCount).toBe(0);
  });

  it('sends the emails even when old counts cannot be cleared', async () => {
    await register('one@example.org');
    await pool.query('DROP TABLE ispae_2027.form_use');
    sendingOn();
    vi.stubEnv('CRON_SECRET', 'right');
    const { default: cron } = await import('../api/cron/emails');
    const res = { statusCode: 0, setHeader() {}, end() {} };
    await cron({ headers: { authorization: 'Bearer right' } } as unknown as IncomingMessage, res as unknown as ServerResponse);
    expect(res.statusCode).toBe(200);
    expect(await rows()).toMatchObject([{ status: 'sent' }]);
  });

  it('waits when the quota is full, then sends', async () => {
    await register('one@example.org');
    await register('two@example.org');
    reply = () => [429, { name: 'daily_quota_exceeded', message: 'one@example.org' }];
    expect(await deliver(pool, settings)).toBe(0);
    expect(calls).toHaveLength(1);
    expect((await rows())[0]).toMatchObject({ status: 'queued', last_error: '429 daily_quota_exceeded' });
    await later('48 hours');
    reply = () => [200, { id: 'x' }];
    expect(await deliver(pool, settings)).toBe(2);
  });

  it('sends other emails before those refused earlier', async () => {
    for (let i = 0; i < 4; i++) await register(`bad${i}@example.org`);
    reply = () => [422, { name: 'validation_error' }];
    for (let i = 0; i < 2; i++) { await deliver(pool, settings, fast); await later('12 hours'); }
    for (let i = 0; i < 3; i++) await register(`good${i}@example.org`);
    calls = [];
    reply = () => calls.at(-1)?.body.to[0].startsWith('bad') ? [422, { name: 'validation_error' }] : [200, { id: 'x' }];
    expect(await deliver(pool, settings, fast)).toBe(3);
    expect(calls.slice(0, 3).every(call => call.body.to[0].startsWith('good'))).toBe(true);
  });

  it('sends refused emails again on request, and leaves the others alone', async () => {
    for (const name of ['failed', 'check', 'sent']) await register(name + '@example.org');
    await pool.query(`UPDATE ispae_2027.email_outbox o SET status=split_part(r.email, '@', 1), attempts=6, first_attempt_at=now()
      FROM registrations r WHERE r.id=o.registration_id`);
    // The address is given here, so a .env file on this computer is not used.
    execFileSync(process.execPath, ['node_modules/vite-node/vite-node.mjs', '--config', 'vitest.config.ts', 'scripts/email.ts', '--', 'retry', 'failed'],
      { env: { ...process.env, DATABASE_URL: databaseUrl }, stdio: 'pipe' });
    expect((await rows()).map(row => [row.status, row.attempts])).toEqual([['queued', 0], ['check', 6], ['sent', 6]]);
    expect(await deliver(pool, settings, fast)).toBe(1);
    expect(calls.map(call => call.body.to[0])).toEqual(['failed@example.org']);
  }, 30_000);

  it('goes on after a refused address, and gives up on it after six runs', async () => {
    await register('one@example.org');
    await register('two@example.org');
    reply = n => n === 1 ? [422, { name: 'validation_error' }] : [200, { id: 'x' }];
    expect(await deliver(pool, settings)).toBe(1);
    expect((await rows()).map(row => row.status)).toEqual(['queued', 'sent']);
    reply = () => [422, { name: 'validation_error' }];
    for (let i = 0; i < 7; i++) { await later('12 hours'); await deliver(pool, settings, fast); }
    expect((await rows())[0]).toMatchObject({ status: 'failed', attempts: 6 });
    expect(calls).toHaveLength(7);
  });
});
