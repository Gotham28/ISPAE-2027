import { exec, execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { Client } from 'pg';
import QRCode from 'qrcode';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { categories, LIVE_TEST } from '../src/config/registration';
import { localTestDatabase } from './localTestDatabase';
import { emailSettings, PASS_DAILY_LIMIT, SHARED_DAILY_LIMIT } from './email';
import { runEmailJobs } from './emailJobs';
import { passEmail, registeredEmail } from './emailTemplates';
import { deliverPasses, passDates, passEmailsFrom, catchUpGroups, qrPicture, qrText, requestCatchUp, requestPassEmail } from './pass';
import { deliverReceipt } from './paymentJobs';
import { database, paymentAction } from './payments';

const CODE = '0123456789ABCDEF0123456789ABCDEF';

describe('the QR of a pass', () => {
  it('holds the code and nothing else, in the compact form', () => {
    expect(qrText(CODE)).toBe('ISPAE27-PASS:' + CODE);
    const { version, segments } = QRCode.create(qrText(CODE), { errorCorrectionLevel: 'Q' }) as unknown as { version: number; segments: { mode: { id: string } }[] };
    expect([version, segments.map(segment => segment.mode.id)]).toEqual([3, ['Alphanumeric']]);
  });

  it('is the same picture every time, and another one for another code', async () => {
    const [one, same, other] = await Promise.all([CODE, CODE, CODE.replace('0', 'F')].map(qrPicture));
    expect(one.equals(same)).toBe(true);
    expect(one.equals(other)).toBe(false);
    expect(one.readUInt32BE(16)).toBe((29 + 8) * 20); // Width: 29 squares and a margin of four on each side.
  });

  it('gives the one-day category its day, and everyone else the whole meeting', () => {
    expect(passDates('Pediatricians and Physicians (1-day)')).toBe('Sunday 17 October 2027 only');
    expect(new Date('2027-10-17T12:00:00Z').getUTCDay()).toBe(0);
    // Renaming the category must not silently give these delegates the whole meeting.
    expect(categories.filter(category => passDates(category) !== '15–17 October 2027')).toEqual(['Pediatricians and Physicians (1-day)']);
    for (const category of ['ISPAE Member', 'Accompanying Person']) expect(passDates(category)).toBe('15–17 October 2027');
  });
});

/** So that nobody thinks the button is a step they still have to take. */
const ALREADY = /You are already registered\. You don(?:'|&#39;|&#x27;|&apos;)t need to do anything else\./;
const BUTTON = /<a href="https:\/\/site\.test\/register#registration-form"[^>]*>View my pass<\/a>/;

describe('the pass email', () => {
  it('shows the QR, attaches it too, and has neither the code in words nor anything private', async () => {
    const qr = await qrPicture(CODE);
    const message = passEmail({ qr, category: 'Pediatricians and Physicians (1-day)', dates: passDates('Pediatricians and Physicians (1-day)') }, 'https://site.test', true);
    expect(message.html).toContain('src="cid:conference-pass"');
    expect(message.attachments?.map(file => [file.content_id, file.content_type, Buffer.from(file.content, 'base64').equals(qr)]))
      .toEqual([['conference-pass', 'image/png', true], [undefined, 'image/png', true]]);
    for (const part of [message.html, message.text]) {
      for (const fact of ['Pediatricians and Physicians (1-day)', 'Sunday 17 October 2027 only', 'Hotel Udayasamudra, Kovalam', 'View my pass', 'https://site.test/register#registration-form']) expect(part).toContain(fact);
      expect(part).toMatch(ALREADY);
      expect(part).not.toMatch(/ISPAE27-|0123456789ABCDEF|Georgia|Times/);
    }
    expect(message.html).toContain('heading-pass.png" alt="Your conference pass"');
    expect(message.html).toMatch(BUTTON);
    expect(message.text).toContain('View my pass: https://site.test/register#registration-form');
  });

  it.each([true, false])('of a catch-up says "You are registered" with the reference, away from the QR (added by the organisers: %s)', async added => {
    const qr = await qrPicture(CODE);
    const referenceCode = 'ISPAE27-MADEUPREFERENCE';
    const message = registeredEmail({ qr, category: 'International Delegates', dates: passDates('International Delegates'), referenceCode, added }, 'https://site.test', true);
    for (const part of [message.html, message.text]) {
      for (const fact of ['You are registered', referenceCode, 'International Delegates', '15–17 October 2027', 'Hotel Udayasamudra, Kovalam', 'View my pass', 'https://site.test/register#registration-form']) expect(part).toContain(fact);
      expect(part).toMatch(ALREADY);
      expect(part).not.toMatch(/receipt|amount|₹|INR|USD|fee|0123456789ABCDEF|Georgia|Times/i);
      expect(part.includes('it no longer works')).toBe(added);
    }
    expect(message.html).toMatch(BUTTON);
    expect(message.text).toContain('View my pass: https://site.test/register#registration-form');
    expect(message.html.indexOf(referenceCode)).toBeLessThan(message.html.indexOf('Your conference pass"'));
    expect(message.html.indexOf('Your conference pass"')).toBeLessThan(message.html.indexOf('cid:conference-pass'));
    expect(JSON.stringify([message.subject, message.attachments?.map(file => file.filename)])).not.toMatch(/ISPAE27-|MADEUP/);
    expect(message.attachments?.map(file => Buffer.from(file.content, 'base64').equals(qr))).toEqual([true, true]);
  });

  it('is off unless the switch is a full date with a time zone', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect([undefined, ''].map(passEmailsFrom)).toEqual([null, null]);
    expect(said).not.toHaveBeenCalled();
    expect(['true', '2027-01-10', '2027-01-10T09:00', '2027-13-40T09:00:00Z'].map(value => passEmailsFrom(value))).toEqual([null, null, null, null]);
    expect(said).toHaveBeenCalledTimes(4);
    expect(passEmailsFrom('2027-01-10T09:00:00+05:30')?.toISOString()).toBe('2027-01-10T03:30:00.000Z');
    said.mockRestore();
  });
});

const adminUrl = localTestDatabase(process.env.TEST_DATABASE_URL);

describe.skipIf(!adminUrl)('passes in the database', () => {
  const name = 'ispae_pass_test_' + randomUUID().replaceAll('-', '');
  let admin: Client;
  let db: Client;
  const sql = (path: string) => db.query(readFileSync(path, 'utf8'));

  beforeAll(async () => {
    admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    const target = new URL(adminUrl!);
    target.pathname = '/' + name;
    process.env.DATABASE_URL = target.href;
    db = new Client({ connectionString: target.href });
    await db.connect();
    for (const path of ['db/schema.sql', 'db/payments.sql', 'database/emails.sql']) await sql(path);
  });
  afterAll(async () => {
    await database().end();
    await db.end();
    await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.end();
  });
  beforeEach(async () => {
    await db.query('TRUNCATE registrations CASCADE');
    await sql('database/passes-rollback.sql');
    await sql('database/passes.sql');
    vi.stubEnv('PAYMENT_MODE', 'live');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function person(status: string, { category = 'ISPAE Member', added = false } = {}) {
    const lookup = { ref: 'ISPAE27-' + randomUUID().replaceAll('-', '').slice(0, 24).toUpperCase(), email: randomUUID() + '@example.org' };
    if (category === LIVE_TEST) lookup.ref = lookup.ref.replace('ISPAE27-', 'ISPAE27-TEST-');
    const { rows: [{ id }] } = await db.query(`
      INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary, payment_status, manual_payment_confirmed_at)
      VALUES ($1, 'Made-up Person', $2, '9', 'Doctor', 'Hospital', 'Kochi', $3, 'Veg', $4, CASE WHEN $5 THEN now() END) RETURNING id`,
    [lookup.ref, lookup.email, category, status, added]);
    return { id, lookup };
  }
  const look = async (lookup: object) => (await paymentAction('status', lookup as Record<string, unknown>) as { payment: { pass?: { qr: string; dates: string } } }).payment.pass;
  const codes = async () => (await db.query('SELECT registration_id, code FROM ispae_2027.delegate_passes ORDER BY registration_id')).rows;

  it.each([
    ['paid', {}, true], ['partially_refunded', {}, true], ['paid', { added: true }, true], ['paid', { category: 'Accompanying Person' }, true],
    ['pending', {}, false], ['unverified', {}, false], ['refunded', {}, false], ['paid', { category: LIVE_TEST }, false],
  ])('%s %o: a pass %s', async (status, options, expected) => {
    const { id, lookup } = await person(status, options);
    const pass = await look(lookup);
    const saved = await codes();
    expect([Boolean(pass), saved.length]).toEqual([expected, expected ? 1 : 0]);
    if (!pass) return;
    expect(saved[0].registration_id).toBe(id);
    expect(pass.qr).toBe('data:image/png;base64,' + (await qrPicture(saved[0].code)).toString('base64'));
    expect(JSON.stringify(pass)).not.toContain(saved[0].code);
  });

  it('gives none in test mode', async () => {
    const { lookup } = await person('paid');
    vi.stubEnv('PAYMENT_MODE', 'test');
    expect(await look(lookup)).toBeUndefined();
    expect(await codes()).toEqual([]);
  });

  it('makes one code when ten requests arrive at once, and keeps it', async () => {
    const { lookup } = await person('paid');
    const passes = await Promise.all(Array.from({ length: 10 }, () => look(lookup)));
    expect(new Set(passes.map(pass => pass?.qr)).size).toBe(1);
    const saved = await codes();
    expect(saved).toHaveLength(1);
    expect((await look(lookup))?.qr).toBe(passes[0]?.qr);
    expect(await codes()).toEqual(saved);
  });

  it('refuses a second code for one person, and one code for two people', async () => {
    const [one, two] = [await person('paid'), await person('paid')];
    await look(one.lookup);
    const [{ code }] = await codes();
    const add = (id: string, code: string) => db.query('INSERT INTO ispae_2027.delegate_passes (registration_id, code) VALUES ($1, $2)', [id, code]);
    await expect(add(one.id, CODE)).rejects.toMatchObject({ code: '23505' });
    await expect(add(two.id, code)).rejects.toMatchObject({ code: '23505' });
    await expect(add(two.id, 'GUESS')).rejects.toMatchObject({ code: '23514' });
  });

  it('gives a wrong reference or email the same answer, whether or not there is a pass', async () => {
    const [has, none] = [await person('paid'), await person('pending')];
    await look(has.lookup);
    const answers = [];
    for (const wrong of [{ ...has.lookup, email: 'other@example.org' }, { ...has.lookup, ref: none.lookup.ref }, { ...none.lookup, email: 'other@example.org' }, { ...none.lookup, ref: has.lookup.ref }]) {
      answers.push(await paymentAction('status', wrong).then(() => 'found', error => error.status + ' ' + error.message));
    }
    expect(new Set(answers)).toEqual(new Set(['404 No matching registration found.']));
  });

  it('is gone after a full refund, and the same code is back if the person is registered again', async () => {
    const { id, lookup } = await person('paid');
    const first = await look(lookup);
    await db.query("UPDATE registrations SET payment_status='refunded' WHERE id=$1", [id]);
    expect(await look(lookup)).toBeUndefined();
    await db.query("UPDATE registrations SET payment_status='paid' WHERE id=$1", [id]);
    expect(await look(lookup)).toEqual(first);
  });

  it.each(['the table is missing', 'the table is locked'])('answers the lookup without a pass when %s', async fault => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { lookup } = await person('paid', { added: true });
    if (fault.endsWith('missing')) await sql('database/passes-rollback.sql');
    else await db.query('BEGIN; LOCK TABLE ispae_2027.delegate_passes');
    try {
      const { payment } = await paymentAction('status', lookup) as { payment: { status: string; registered: boolean; pass?: unknown } };
      expect([payment.status, payment.registered, payment.pass]).toEqual(['manually_paid', true, undefined]);
      expect(said.mock.calls).toEqual([['A pass could not be made. Payments and lookups go on without it.']]);
    } finally {
      if (fault.endsWith('locked')) await db.query('ROLLBACK');
    }
  });

  it('answers the lookup without a pass when the QR cannot be drawn', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(QRCode, 'toBuffer').mockImplementation(() => { throw new Error('no drawing'); });
    const { lookup } = await person('paid');
    expect(await look(lookup)).toBeUndefined();
    expect(said.mock.calls).toEqual([['The QR of a pass could not be drawn.']]);
  });

  describe('by email', () => {
    let mail: { to: string; key: string; qr: string; subject: string; text: string }[];
    let answer: () => Response;
    const pool = () => database();
    const run = () => deliverPasses(pool(), emailSettings()!, { pauseMs: 1, gapMs: 1 });
    const to = () => mail.map(entry => entry.to);
    const state = async (id: string) => (await db.query(
      'SELECT email_status AS status, email_attempts AS attempts, email_error AS error FROM ispae_2027.delegate_passes WHERE registration_id=$1', [id])).rows[0];
    const due = () => db.query('UPDATE ispae_2027.delegate_passes SET email_next_attempt_at=now()');

    beforeEach(() => {
      mail = [];
      answer = () => Response.json({ id: 'fake' });
      for (const [name, value] of Object.entries({
        PASS_EMAILS_FROM: new Date(Date.now() - 3600_000).toISOString().replace(/\.\d+/, ''), RESEND_API_KEY: 'k', EMAIL_FROM: 'a@b.test',
        RAZORPAY_KEY_ID: 'rzp_live_x', RAZORPAY_KEY_SECRET: 'one', RAZORPAY_WEBHOOK_SECRET: 'two', ISPAE_ORIGIN: 'https://conference.example.org',
      })) vi.stubEnv(name, value);
      vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        expect(url).toBe('https://api.resend.com/emails');
        const body = JSON.parse(String(init.body));
        mail.push({ to: body.to[0], key: (init.headers as Record<string, string>)['Idempotency-Key'], qr: body.attachments?.[0].content, subject: body.subject, text: body.text });
        return answer();
      });
    });
    afterEach(() => { vi.unstubAllGlobals(); });

    /** Paid online `hours` ago, with the pass that the payment makes. */
    async function payer(hours = 0) {
      const { id, lookup } = await person('paid');
      const { rows: [order] } = await db.query(`INSERT INTO payment_orders (registration_id, mode, razorpay_order_id, category, tariff_period, currency, amount_minor, status, reconcile_after)
        VALUES ($1, 'live', $2, 'ISPAE Member', 'early', 'INR', 950000, 'paid', now() + interval '9 hours') RETURNING id`, [id, 'order_' + id]);
      await db.query(`INSERT INTO payment_transactions (razorpay_payment_id, order_id, amount_minor, currency, status, captured_at)
        VALUES ($1, $2, 950000, 'INR', 'captured', now() - $3 * interval '1 hour')`, ['pay_' + id, order.id, hours]);
      await look(lookup);
      return { id, lookup };
    }
    /** So many other emails that went out today. */
    const sentToday = (count: number) => db.query(`
      WITH people AS (INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary)
        SELECT gen_random_uuid()::text, 'M', gen_random_uuid() || '@example.org', '9', 'D', 'H', 'K', 'ISPAE Member', 'Veg' FROM generate_series(1, $1) RETURNING id)
      INSERT INTO ispae_2027.email_outbox (kind, registration_id, status, first_attempt_at, sent_at) SELECT 'registration_received', id, 'sent', now(), now() FROM people`, [count]);

    it('sends one email when ten requests arrive at once, with the QR of the website', async () => {
      const { id, lookup } = await payer();
      await Promise.all(Array.from({ length: 10 }, async () => { await look(lookup); await run(); }));
      await run();
      expect(to()).toEqual([lookup.email]);
      expect('data:image/png;base64,' + mail[0].qr).toBe((await look(lookup))?.qr);
      expect((await state(id)).status).toBe('sent');
    }, 20000);

    it('sends nothing by itself to people the organisers added or who paid before the switch, and one to whoever is named', async () => {
      const added = [];
      for (let n = 0; n < 15; n++) added.push(await person('paid', { added: true }));
      const early = await payer(2);
      for (const { lookup } of added) await look(lookup);
      // Added by the organisers, and paid online too, by mistake.
      const both = await payer();
      await db.query('UPDATE registrations SET manual_payment_confirmed_at=now() WHERE id=$1', [both.id]);
      await runEmailJobs(pool(), emailSettings()!);
      await run();
      expect(mail).toEqual([]);

      expect(await requestPassEmail(pool(), added[3].id, false)).toBe(true);
      expect(await requestPassEmail(pool(), early.id, false)).toBe(true);
      vi.stubEnv('PASS_EMAILS_FROM', '');
      expect([await run(), mail]).toEqual([0, []]); // The switch stops these too.
      vi.stubEnv('PASS_EMAILS_FROM', '2099-01-01T00:00:00Z');
      await runEmailJobs(pool(), emailSettings()!);
      await run();
      expect(to().sort()).toEqual([added[3].lookup.email, early.lookup.email].sort());

      // Once. A second copy only when it is asked for as such: the same QR, as a new email.
      expect(await requestPassEmail(pool(), early.id, false)).toBe(false);
      await run();
      expect(mail).toHaveLength(2);
      expect(await requestPassEmail(pool(), early.id, true)).toBe(true);
      await run();
      const copies = mail.filter(entry => entry.to === early.lookup.email);
      expect([copies.length, new Set(copies.map(copy => copy.qr)).size, new Set(copies.map(copy => copy.key)).size]).toEqual([2, 1, 2]);
    }, 20000);

    it.each(['pending', 'unverified', 'refunded'])('gives no pass email to a %s person who is named', async status => {
      const { id } = await person(status);
      expect(await requestPassEmail(pool(), id, true)).toBe(false);
      await run();
      expect([mail, await codes()]).toEqual([[], []]);
    });

    it('drops a waiting email after a full refund', async () => {
      const [one, two] = [await payer(), await payer()];
      await requestPassEmail(pool(), two.id, false);
      await db.query("UPDATE registrations SET payment_status='refunded'");
      await run();
      expect([mail, (await state(one.id)).status]).toEqual([[], 'waiting']);
      // Registered again: what the organisers asked for before the refund does not come back by itself.
      await db.query("UPDATE registrations SET payment_status='paid', manual_payment_confirmed_at=now()");
      await run();
      expect(mail).toEqual([]);
    });

    it('treats someone who was refunded in full and pays again after the switch as new', async () => {
      const { id, lookup } = await payer(2);
      await db.query("UPDATE payment_transactions SET status='refunded'");
      await db.query(`INSERT INTO payment_transactions (razorpay_payment_id, order_id, amount_minor, currency, status, captured_at)
        SELECT 'pay_again', id, 950000, 'INR', 'captured', now() FROM payment_orders WHERE registration_id=$1`, [id]);
      await run();
      expect(to()).toEqual([lookup.email]);
    });

    it('makes the pass that could not be made at the payment, and sends it', async () => {
      const { lookup } = await payer();
      await db.query('DELETE FROM ispae_2027.delegate_passes');
      await runEmailJobs(pool(), emailSettings()!);
      expect(to()).toEqual([lookup.email]);
      expect('data:image/png;base64,' + mail[0].qr).toBe((await look(lookup))?.qr);
    });

    it('catches up with everyone registered, once each, with the reference of that moment', async () => {
      const added = [];
      for (let n = 0; n < 15; n++) added.push(await person('paid', { added: true }));
      const early = [await payer(2), await payer(3)];
      for (const status of ['pending', 'unverified', 'refunded']) await person(status);
      await person('paid', { category: LIVE_TEST });
      await requestCatchUp(pool(), 16); // Not the number shown.
      await run();
      expect(mail).toEqual([]);
      expect((await catchUpGroups(pool())).map(({ gets, people, count }) => [gets, people, count])).toEqual([
        [true, 'added by the organisers', 15], [true, 'paid online', 2], [false, 'not paid', 2], [false, 'organiser test payment', 1], [false, 'refunded', 1]]);

      expect(await requestCatchUp(pool(), 17)).toBe(17);
      // The reference is read when the email goes out.
      await db.query("UPDATE registrations SET reference_code='ISPAE27-AAAABBBBCCCCDDDDEEEEFFFF' WHERE id=$1", [added[0].id]);
      added[0].lookup.ref = 'ISPAE27-AAAABBBBCCCCDDDDEEEEFFFF';
      expect(await run()).toBe(17);
      for (const { lookup } of [...added, ...early]) {
        const mine = mail.filter(entry => entry.to === lookup.email);
        expect(mine.map(entry => entry.subject)).toEqual(['You are registered for ISPAE 2027: your conference pass']);
        expect(mine[0].text).toContain('Registration reference: ' + lookup.ref);
        expect('data:image/png;base64,' + mine[0].qr).toBe((await look(lookup))?.qr);
      }
      expect(mail.filter(entry => entry.text.includes('it no longer works'))).toHaveLength(15);

      expect(await requestCatchUp(pool(), 17)).toBeNull();
      expect(await requestCatchUp(pool(), 0)).toBe(0);
      await runEmailJobs(pool(), emailSettings()!);
      expect(mail).toHaveLength(17);
    }, 20000);

    it('holds up nothing for long while the passes are locked', async () => {
      const { lookup } = await payer();
      const said = vi.spyOn(console, 'error').mockImplementation(() => {});
      await db.query('BEGIN; LOCK ispae_2027.delegate_passes IN ACCESS EXCLUSIVE MODE');
      const started = Date.now();
      try {
        // More runs than the pool has connections, and the daily run with them.
        const runs = await Promise.allSettled([...Array.from({ length: 6 }, run), runEmailJobs(pool(), emailSettings()!)]);
        expect(runs.slice(0, 6).map(result => result.status)).toEqual(Array(6).fill('rejected'));
        expect(runs[6]).toMatchObject({ value: { ok: true, passes: 0 } });
        expect(Date.now() - started).toBeLessThan(9000);
        expect(await look(lookup)).toBeUndefined();
      } finally {
        await db.query('ROLLBACK');
      }
      expect(JSON.stringify(said.mock.calls)).not.toMatch(/@example|ISPAE27-/);
      await run();
      expect(to()).toEqual([lookup.email]);
    }, 20000);

    it('sends no second email when the passes are locked just after the provider took the first', async () => {
      const { id, lookup } = await payer();
      const fake = globalThis.fetch;
      vi.stubGlobal('fetch', async (...call: Parameters<typeof fetch>) => {
        const taken = await fake(...call);
        await db.query('BEGIN; LOCK ispae_2027.delegate_passes IN ACCESS EXCLUSIVE MODE');
        return taken;
      });
      try {
        await expect(run()).rejects.toThrow('lock timeout');
      } finally {
        await db.query('ROLLBACK');
        vi.stubGlobal('fetch', fake);
      }
      expect((await state(id)).status).toBe('sending');
      expect(await requestPassEmail(pool(), id, true)).toBe(false);
      await run(); // Not due yet.
      expect(mail).toHaveLength(1);
      await due();
      await run();
      // The same key: the provider answers for the first email and sends no other.
      expect([to(), new Set(mail.map(entry => entry.key)).size, (await state(id)).status]).toEqual([[lookup.email, lookup.email], 1, 'sent']);
    }, 20000);

    it('gives up after two seconds when the passes are locked between two emails', async () => {
      await payer();
      await payer();
      // gapMs is the pause after the first email: the lock comes in that pause.
      const running = deliverPasses(pool(), emailSettings()!, { pauseMs: 1, gapMs: 1500 });
      const outcome = expect(running).rejects.toThrow('lock timeout');
      while (!(await db.query("SELECT 1 FROM ispae_2027.delegate_passes WHERE email_status='sent'")).rowCount) await new Promise(done => setTimeout(done, 20));
      await db.query('BEGIN; LOCK ispae_2027.delegate_passes IN ACCESS EXCLUSIVE MODE');
      vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        await outcome;
      } finally {
        await db.query('ROLLBACK');
      }
      expect(mail).toHaveLength(1);
      await run();
      expect(new Set(to()).size).toBe(2);
    }, 20000);

    it('sends the pass of someone who has just paid before a catch-up', async () => {
      const old = await person('paid', { added: true });
      await requestCatchUp(pool(), 1);
      const { lookup } = await payer();
      await run();
      expect(to()).toEqual([lookup.email, old.lookup.email]);
    });

    it('leaves out people whose reference cannot be looked up', async () => {
      const { id } = await person('paid', { added: true });
      await db.query("UPDATE registrations SET reference_code='ISPAE-7' WHERE id=$1", [id]);
      expect(await catchUpGroups(pool())).toEqual([{ gets: false, people: 'registered, but the reference needs replacing first', count: 1 }]);
      expect([await requestCatchUp(pool(), 0), await requestPassEmail(pool(), id, true), await run()]).toEqual([0, false, 0]);
    });

    it('asks once when two people confirm the catch-up at the same time', async () => {
      for (let n = 0; n < 4; n++) await person('paid', { added: true });
      await Promise.all([requestCatchUp(pool(), 4), requestCatchUp(pool(), 4), run()]);
      await Promise.all([run(), run()]);
      expect([mail.length, new Set(to()).size]).toEqual([4, 4]);
    });

    it('sends one email on either side of the switch, whatever the order of switch, payment and catch-up', async () => {
      const moment = new Date(Math.floor(Date.now() / 1000) * 1000 - 3600_000);
      vi.stubEnv('PASS_EMAILS_FROM', moment.toISOString().replace('.000', ''));
      const people: Record<string, Awaited<ReturnType<typeof payer>>> = {};
      for (const [who, seconds] of Object.entries({ before: -1, at: 0, after: 1 })) {
        people[who] = await payer();
        await db.query(`UPDATE payment_transactions SET captured_at=$2 WHERE razorpay_payment_id=$1`, ['pay_' + people[who].id, new Date(moment.getTime() + seconds * 1000)]);
      }
      await run();
      expect(to().sort()).toEqual([people.at.lookup.email, people.after.lookup.email].sort());
      expect(await requestCatchUp(pool(), 1)).toBe(1);
      await run();
      expect(to()).toHaveLength(3);
      expect(mail[2]).toMatchObject({ to: people.before.lookup.email, subject: 'You are registered for ISPAE 2027: your conference pass' });

      // Catch-up first, while the automatic email of someone who has just paid still waits: one email, not two.
      const late = await payer();
      expect(await requestCatchUp(pool(), 1)).toBe(1);
      await Promise.all([run(), run()]);
      // While an automatic email is on its way, its answer unknown, catch-up leaves it alone.
      answer = () => new Response(null, { status: 503 });
      await payer();
      await run();
      expect(await requestCatchUp(pool(), 0)).toBe(0);
      expect(mail.filter(entry => entry.to === late.lookup.email)).toHaveLength(1);
    });

    it('leaves places for the receipts still to come, and continues the next day', async () => {
      for (let n = 0; n < PASS_DAILY_LIMIT + 3; n++) await person('paid', { added: true });
      expect(await requestCatchUp(pool(), PASS_DAILY_LIMIT + 3)).toBe(PASS_DAILY_LIMIT + 3);
      expect([await run(), await run()]).toEqual([PASS_DAILY_LIMIT, 0]);
      await sentToday(SHARED_DAILY_LIMIT - PASS_DAILY_LIMIT - 1);
      await payer();
      vi.stubEnv('PAYMENT_EMAILS_ENABLED', 'true');
      vi.stubEnv('PAYMENT_RECEIPTS_FROM', 'a@b.test');
      expect(await deliverReceipt()).toBe(true);
      await db.query(`UPDATE ispae_2027.delegate_passes SET email_first_attempt_at=now() - interval '25 hours', email_sent_at=now() - interval '25 hours' WHERE email_status='sent'`);
      await db.query("UPDATE ispae_2027.email_outbox SET first_attempt_at=now() - interval '25 hours', sent_at=now() - interval '25 hours'");
      expect(await run()).toBe(4); // Three of the catch-up, and the new payer.
      expect(new Set(to()).size).toBe(PASS_DAILY_LIMIT + 4);
    }, 20000);

    it('never stops a receipt while the passes cannot be counted', async () => {
      await payer();
      vi.stubEnv('PAYMENT_EMAILS_ENABLED', 'true');
      vi.stubEnv('PAYMENT_RECEIPTS_FROM', 'a@b.test');
      const said = vi.spyOn(console, 'error').mockImplementation(() => {});
      await db.query('BEGIN; LOCK ispae_2027.delegate_passes IN ACCESS EXCLUSIVE MODE');
      try {
        expect(await deliverReceipt()).toBe(true);
      } finally {
        await db.query('ROLLBACK');
      }
      expect([mail.length, said.mock.calls]).toEqual([1, [['The pass emails of today could not be counted.']]]);
    });

    it('sends nothing in test mode, or from a preview of the site', async () => {
      await payer();
      vi.stubEnv('PAYMENT_MODE', 'test');
      await run();
      vi.stubEnv('PAYMENT_MODE', 'live');
      vi.stubEnv('VERCEL_ENV', 'preview');
      await run();
      expect(mail).toEqual([]);
    });

    it('shares the daily limit, lets a waiting receipt go first, and sends the pass the next day', async () => {
      const { lookup } = await payer();
      await sentToday(SHARED_DAILY_LIMIT - 1);
      vi.stubEnv('PAYMENT_EMAILS_ENABLED', 'true');
      vi.stubEnv('PAYMENT_RECEIPTS_FROM', 'a@b.test');
      await run();
      expect(mail).toEqual([]); // One place is left, and the receipt has it.
      expect(await deliverReceipt()).toBe(true);
      expect(mail.map(entry => entry.key.startsWith('ispae-receipt/'))).toEqual([true]);
      await run();
      expect(mail).toHaveLength(1);
      await db.query("UPDATE ispae_2027.email_outbox SET first_attempt_at=now() - interval '25 hours', sent_at=now() - interval '25 hours'");
      await runEmailJobs(pool(), emailSettings()!);
      expect([to(), mail[1].key.startsWith('ispae-2027-pass-')]).toEqual([[lookup.email, lookup.email], true]);
    });

    it('takes its own place in the daily limit', async () => {
      await payer();
      const second = await payer();
      await sentToday(SHARED_DAILY_LIMIT - 1);
      await run(); // Receipts are off here, so they keep no place.
      expect(mail).toHaveLength(1);
      vi.stubEnv('PAYMENT_EMAILS_ENABLED', 'true');
      vi.stubEnv('PAYMENT_RECEIPTS_FROM', 'a@b.test');
      expect(await deliverReceipt()).toBe(false);
      expect([mail.length, (await state(second.id)).status]).toEqual([1, 'waiting']);
    });

    it('repeats an unclear email with the same key, and leaves it to a person after 23 hours', async () => {
      const { id } = await payer();
      answer = () => new Response(null, { status: 503 });
      await run();
      expect(await state(id)).toEqual({ status: 'sending', attempts: 1, error: '503' });
      await due();
      await run();
      expect([mail.length, new Set(mail.map(entry => entry.key)).size]).toEqual([4, 1]);
      await db.query("UPDATE ispae_2027.delegate_passes SET email_next_attempt_at=now(), email_first_attempt_at=now() - interval '24 hours'");
      answer = () => Response.json({ id: 'fake' });
      await run();
      expect([mail.length, (await state(id)).status]).toEqual([4, 'check']);
    });

    it('gives up on a refused address after six runs, and on none while our account is at fault', async () => {
      const { id } = await payer();
      answer = () => Response.json({ name: 'daily_quota_exceeded' }, { status: 429 });
      for (let n = 0; n < 8; n++) { await due(); await run(); }
      expect(await state(id)).toEqual({ status: 'waiting', attempts: 0, error: '429 daily_quota_exceeded' });
      answer = () => Response.json({ name: 'validation_error' }, { status: 422 });
      for (let n = 0; n < 8; n++) { await due(); await run(); }
      expect([mail.length, await state(id)]).toEqual([14, { status: 'failed', attempts: 6, error: '422 validation_error' }]);
    });

    it('never stops the other emails when the table is missing', async () => {
      await sql('database/passes-rollback.sql');
      expect(await runEmailJobs(pool(), emailSettings()!)).toMatchObject({ ok: true, passes: 0 });
    });

    it('has a command that shows first, asks for the named person only, and prints nothing personal', async () => {
      const [one, two, unpaid] = [await person('paid', { added: true }), await person('paid', { added: true }), await person('pending')];
      const command = async (...words: string[]) => (await promisify(execFile)(process.execPath,
        ['node_modules/vite-node/vite-node.mjs', '--config', 'vitest.config.ts', 'scripts/email.ts', '--', ...words], { env: { ...process.env, PAYMENT_MODE: '' } })).stdout;
      // As documented, through npm: without --silent npm prints what was typed.
      const { stdout: shown } = await promisify(exec)(`npm run --silent email -- pass ${one.lookup.email} ${unpaid.lookup.ref} nobody@example.org`, { env: { ...process.env, PAYMENT_MODE: '' } });
      expect(shown).toMatch(/1\. .*would get the pass email \(added by the organisers\)[^]*2\. .*not registered, so no pass[^]*3\. nobody has[^]*Nothing was changed or sent\./);
      expect(await codes()).toEqual([]);
      const asked = await command('pass', 'confirm', one.lookup.email.toUpperCase());
      expect(asked).toMatch(/1\. .*asked for\./);
      await run();
      expect(to()).toEqual([one.lookup.email]);
      const after = await command('pass', 'confirm', one.lookup.email);
      expect(after).toMatch(/already sent/);
      const counts = await command('status');
      const groups = await command('catch-up');
      expect(groups).toMatch(/no pass email yet: 1\n {2}added by the organisers: 1\nLeft out:\n {2}already emailed: 1\n {2}not paid: 1\nNothing was changed or sent\./);
      await expect(command('catch-up', 'confirm', '2')).rejects.toThrow('Nothing was changed');
      await expect(command('catch-up', 'confirm')).rejects.toThrow('Usage');
      const confirmed = await command('catch-up', 'confirm', '1');
      expect(confirmed).toContain('1 asked for.');
      await run();
      expect(to()).toEqual([one.lookup.email, two.lookup.email]);
      for (const text of [shown, asked, after, counts, groups, confirmed]) expect(text).not.toMatch(/@example|ISPAE27-|Made-up|[0-9A-F]{32}/);
      expect(counts).toMatch(/pass email[^]*sent/);
    }, 90000);

    it('sends every finished email to one test inbox, with made-up details and no database', async () => {
      const fake = "globalThis.fetch=async(url,init)=>{const m=JSON.parse(init.body);console.log('SENT '+JSON.stringify([url,m.to,m.subject,(m.attachments??[]).length,(m.html+m.text).match(/ISPAE27-[A-Z0-9-]+|[\\w.]+@[\\w.]+/g)??[]]));return Response.json({id:'x'})}";
      const { stdout } = await promisify(execFile)(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(fake),
        'node_modules/vite-node/vite-node.mjs', '--config', 'vitest.config.ts', 'scripts/email.ts', '--', 'test', 'all', 'inbox@example.org'], { env: { ...process.env, DATABASE_URL: '' } });
      const sent = stdout.split('\n').filter(line => line.startsWith('SENT ')).map(line => JSON.parse(line.slice(5)));
      // The only reference or address in any of them is the made-up one.
      expect(new Set(sent.flatMap(entry => entry.pop()))).toEqual(new Set(['ISPAE27-SAMPLE-NOT-A-REAL-REFERENCE']));
      expect(sent).toEqual([
        ['Finish your ISPAE 2027 registration', 0], ['You are registered for ISPAE 2027: payment receipt', 0],
        ['Your ISPAE 2027 conference pass', 2], ['Your ISPAE 2027 conference pass', 2],
        ['You are registered for ISPAE 2027: your conference pass', 2], ['You are registered for ISPAE 2027: your conference pass', 2],
      ].map(([subject, files]) => ['https://api.resend.com/emails', ['inbox@example.org'], 'Test: ' + subject, files]));
      expect(stdout.match(/: sent$/gm)).toHaveLength(6);
    }, 20000);
  });

  it.each(['first', 'full'])('can be added twice and taken away, on the %s version of the email table', async version => {
    await sql('database/passes-rollback.sql'); // As production is now: this table has never been there.
    if (version === 'full') for (const file of ['abstracts', 'reviewers', 'abstract-workflow', 'abstract-emails']) await sql(`database/${file}.sql`);
    const { id, lookup } = await person('paid');
    await db.query("INSERT INTO ispae_2027.email_outbox (kind, registration_id) VALUES ('registration_received', $1)", [id]);
    const rest = async () => (await db.query(`
      SELECT (SELECT json_agg(r ORDER BY id) FROM registrations r) AS people, (SELECT json_agg(o ORDER BY id) FROM ispae_2027.email_outbox o) AS emails,
        (SELECT json_agg(json_build_array(table_name, column_name, data_type, column_default, is_nullable) ORDER BY table_name, ordinal_position)
          FROM information_schema.columns WHERE table_schema IN ('public', 'ispae_2027') AND table_name <> 'delegate_passes') AS columns,
        (SELECT json_agg(json_build_array(conrelid::regclass::text, conname, pg_get_constraintdef(oid)) ORDER BY conrelid::regclass::text, conname)
          FROM pg_constraint WHERE conrelid::regclass::text !~ 'delegate_passes' AND contype <> 't') AS constraints`)).rows[0];
    const before = await rest();
    await sql('database/passes.sql');
    await look(lookup);
    const saved = await codes();
    await sql('database/passes.sql');
    expect([saved.length, await codes()]).toEqual([1, saved]);
    expect(await rest()).toEqual(before);
    await sql('database/passes-rollback.sql');
    expect((await db.query("SELECT to_regclass('ispae_2027.delegate_passes') AS left")).rows).toEqual([{ left: null }]);
    expect(await rest()).toEqual(before);
  });
});
