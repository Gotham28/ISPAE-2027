import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkoutEnabled } from './razorpay.js';
import { feesOpen, paymentPreview, registrationOpen } from './paymentPolicy.js';
import { registrationQuote } from './registrationQuote.js';
import { handlePayment } from './paymentHandler.js';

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
