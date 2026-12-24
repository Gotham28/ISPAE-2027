import { EVENT_GATES } from '../src/config/event.js';
import { checkoutEnabled, paymentMode, publicOrigin, webhookConfigured } from './razorpay.js';

/** Only opt-in localhost or a dedicated Vercel Preview with test keys. */
export function paymentPreview() {
  if (process.env.PAYMENT_TEST_PREVIEW !== 'true' || paymentMode() !== 'test' || !checkoutEnabled()) return false;
  if (process.env.VERCEL_ENV === 'preview') return publicOrigin() && webhookConfigured();
  return !process.env.VERCEL && !process.env.VERCEL_ENV &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(process.env.ISPAE_ORIGIN ?? '');
}

export function registrationOpen() {
  return EVENT_GATES.registrationOpen || paymentPreview();
}

export function feesOpen() {
  if (process.env.PAYMENT_ORDERS_PAUSED === 'true') return false;
  if (paymentPreview()) return true;
  return EVENT_GATES.registrationOpen && EVENT_GATES.tariffsPublished &&
    (paymentMode() !== 'live' || EVENT_GATES.termsPublished);
}

export function paymentReference(ref: string) {
  return /^ISPAE27-[0-9A-F]{24}$/.test(ref) ||
    (process.env.PAYMENT_MODE === 'test' && /^ISPAE27-[0-9A-F]{32}$/.test(ref));
}
