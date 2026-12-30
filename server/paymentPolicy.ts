import { timingSafeEqual } from 'node:crypto';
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
    /^ISPAE27-TEST-[0-9A-F]{24}$/.test(ref) ||
    (process.env.PAYMENT_MODE === 'test' && /^ISPAE27-[0-9A-F]{32}$/.test(ref));
}

/** A separate temporary secret enables one real, non-delegate payment. */
export function liveTestEnabled() {
  const code = process.env.PAYMENT_LIVE_TEST_CODE;
  return !!code && /^[a-f0-9]{32}$/.test(code)
    && ![process.env.RAZORPAY_KEY_SECRET, process.env.RAZORPAY_WEBHOOK_SECRET,
      process.env.PAYMENT_ADMIN_TOKEN, process.env.CRON_SECRET].includes(code)
    && paymentMode() === 'live' && checkoutEnabled() && feesOpen();
}

export function validLiveTestCode(value: unknown) {
  return liveTestEnabled() && typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
    && timingSafeEqual(Buffer.from(value), Buffer.from(process.env.PAYMENT_LIVE_TEST_CODE!));
}
