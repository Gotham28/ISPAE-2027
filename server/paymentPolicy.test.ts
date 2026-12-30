import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkoutEnabled } from './razorpay.js';
import { feesOpen, paymentPreview, registrationOpen, validLiveTestCode } from './paymentPolicy.js';
import { registrationQuote } from './registrationQuote.js';
import { handlePayment } from './paymentHandler.js';
import { categories, LIVE_TEST } from '../src/config/registration.js';

const gates = vi.hoisted(() => ({ registrationOpen: false, tariffsPublished: false, termsPublished: false }));
vi.mock('../src/config/event.js', async original => ({
  ...await original<typeof import('../src/config/event.js')>(), EVENT_GATES: gates,
}));

const quote = () => registrationQuote('ISPAE Member', new Date('2026-12-23T00:00:00Z'));
const order = () => handlePayment(new Request('https://example.org/api/payments/create-order', { method: 'POST' }));

beforeEach(() => {
  Object.assign(gates, { registrationOpen: false, tariffsPublished: false, termsPublished: false });
  vi.stubEnv('PAYMENT_MODE', 'test');
  vi.stubEnv('PAYMENT_TEST_PREVIEW', 'true');
  vi.stubEnv('PAYMENT_ORDERS_PAUSED', 'false');
  vi.stubEnv('VERCEL', undefined);
  vi.stubEnv('VERCEL_ENV', undefined);
  vi.stubEnv('ISPAE_ORIGIN', 'http://localhost:4187');
  vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_fixture');
  vi.stubEnv('RAZORPAY_KEY_SECRET', 'fixture');
  vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', 'fixture2');
  vi.stubEnv('DATABASE_URL', undefined);
});
afterEach(() => { vi.unstubAllEnvs(); });

function production() {
  vi.stubEnv('VERCEL', '1');
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('ISPAE_ORIGIN', 'https://example.org');
  vi.stubEnv('PAYMENT_MODE', 'live');
  vi.stubEnv('PAYMENT_TEST_PREVIEW', 'false');
  vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_live_fixture');
}

it('isolates the organiser check from previews, pauses and normal tariffs', () => {
  const code = 'a'.repeat(32);
  vi.stubEnv('PAYMENT_LIVE_TEST_CODE', code);
  expect(validLiveTestCode(code)).toBe(false);
  production();
  expect(validLiveTestCode(code)).toBe(false);
  Object.assign(gates, { registrationOpen: true, tariffsPublished: true, termsPublished: true });
  expect(categories).not.toContain(LIVE_TEST);
  expect(validLiveTestCode(code)).toBe(true);
  expect(validLiveTestCode('b'.repeat(32))).toBe(false);
  expect(registrationQuote(LIVE_TEST)).toMatchObject({ available: true, amountPaise: 1000, currency: 'INR' });
  vi.stubEnv('PAYMENT_ORDERS_PAUSED', 'true');
  expect(registrationQuote(LIVE_TEST).available).toBe(false);
  vi.stubEnv('PAYMENT_ORDERS_PAUSED', 'false');
  vi.stubEnv('PAYMENT_LIVE_TEST_CODE', undefined);
  expect(registrationQuote(LIVE_TEST).available).toBe(false);
});

describe('early bird fees', () => {
  const at = (category: string, time: string) => registrationQuote(category, new Date(time));
  const now = '2026-12-29T06:00:00Z';
  it('charges the client\'s table of 2026-12-29', () => {
    for (const [category, rupees] of [['ISPAE Member', 9500], ['Non ISPAE Member', 10500], ['Trainees / PGs', 7500],
      ['Pediatricians and Physicians (1-day)', 3000], ['Accompanying Person', 7500]] as const) {
      expect([category, at(category, now)]).toEqual([category, expect.objectContaining(
        { available: true, period: 'early', amountPaise: rupees * 100, currency: 'INR', gstIncluded: true })]);
    }
  });
  it('names the dollar fee but takes no online payment for it, nor for a category it does not know', () => {
    expect(at('International Delegates', now)).toEqual({
      available: false, reason: 'currency_pending', category: 'International Delegates', period: 'early',
      amountMinor: 20000, currency: 'USD', gstIncluded: true,
    });
    // Removed at the client's request.
    expect(at('Allied HCPs', now)).toEqual({ available: false, reason: 'unknown_category' });
  });
  it('knows every category of the form', () => {
    for (const category of categories) expect([category, at(category, now)]).not.toEqual([category, { available: false, reason: 'unknown_category' }]);
  });
  it('ends with 31 March 2027 in India, and then waits for the next fee', () => {
    expect(at('ISPAE Member', '2027-03-31T18:29:59Z')).toMatchObject({ amountPaise: 950000 });
    for (const category of categories) expect(at(category, '2027-03-31T18:30:00Z')).toEqual({ available: false, reason: 'fee_pending' });
  });
});

describe('Razorpay environments', () => {
  it('keeps the opt-in localhost preview working', () => {
    expect(paymentPreview()).toBe(true);
    expect(quote()).toMatchObject({ amountPaise: 950000, currency: 'INR' });
  });
  it('requires an HTTPS origin and webhook secret on a Vercel test preview', () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(paymentPreview()).toBe(false);
    vi.stubEnv('ISPAE_ORIGIN', 'https://example.org');
    expect(paymentPreview()).toBe(true);
    vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', '');
    expect(paymentPreview()).toBe(false);
  });
  const config = async () => {
    const response = await handlePayment(new Request('https://example.org/api/payments/config', { method: 'POST' }));
    return [response.status, await response.json()];
  };
  it('names the state: disabled only when no payment mode is set', async () => {
    expect(await config()).toEqual([200, { state: 'enabled', preview: true, mode: 'test' }]);
    for (const [name, value] of [['PAYMENT_MODE', 'sandbox'], ['PAYMENT_ORDERS_PAUSED', 'true'], ['RAZORPAY_KEY_ID', ''],
      ['RAZORPAY_KEY_SECRET', ''], ['PAYMENT_TEST_PREVIEW', 'false']]) {
      const before = process.env[name];
      vi.stubEnv(name, value);
      expect([name, ...await config()]).toEqual([name, 200, { state: 'unavailable', preview: false, mode: 'test' }]);
      vi.stubEnv(name, before);
    }
    vi.stubEnv('PAYMENT_MODE', undefined);
    expect(await config()).toEqual([200, { state: 'disabled', preview: false, mode: 'test' }]);
  });
  it('cannot fall back to free registration on a misconfigured production deployment', async () => {
    production();
    gates.registrationOpen = gates.tariffsPublished = gates.termsPublished = true;
    // Everything is set but the database.
    expect(await config()).toEqual([200, { state: 'unavailable', preview: false, mode: 'live' }]);
    vi.stubEnv('PAYMENT_MODE', undefined);
    expect(await config()).toEqual([200, { state: 'unavailable', preview: false, mode: 'test' }]);
  });
  it('blocks simulated checkout on production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(checkoutEnabled()).toBe(false);
    expect(registrationOpen()).toBe(false);
    expect((await order()).status).toBe(503);
  });
  it('blocks live keys on preview deployments and test overrides on production', () => {
    production();
    vi.stubEnv('PAYMENT_TEST_PREVIEW', 'true');
    expect(checkoutEnabled()).toBe(false);
    vi.stubEnv('PAYMENT_TEST_PREVIEW', 'false');
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(checkoutEnabled()).toBe(false);
  });
  it('requires all event approvals and can pause orders while keeping verification configured', async () => {
    production();
    expect((await order()).status).toBe(503);
    gates.registrationOpen = gates.tariffsPublished = true;
    expect(feesOpen()).toBe(false);
    gates.termsPublished = true;
    expect(quote().available).toBe(true);
    expect((await order()).status).toBe(503); // No database in this test.
    vi.stubEnv('PAYMENT_ORDERS_PAUSED', 'true');
    expect(checkoutEnabled()).toBe(true);
    expect(quote().available).toBe(false);
    expect((await order()).status).toBe(503);
  });
});
