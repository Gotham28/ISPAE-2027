import { createHmac, timingSafeEqual } from 'node:crypto';

export class PaymentError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function paymentMode() {
  return process.env.PAYMENT_MODE === 'live' ? 'live' : 'test';
}

export function publicOrigin() {
  const value = process.env.ISPAE_ORIGIN;
  if (!value || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && url.origin === value &&
    !/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/i.test(url.hostname);
}

export function webhookConfigured() {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  return !!secret?.trim() && secret !== process.env.RAZORPAY_KEY_SECRET &&
    secret !== process.env.PAYMENT_ADMIN_TOKEN;
}

export function organiserConfigured() {
  const token = process.env.PAYMENT_ADMIN_TOKEN;
  return !!token && token.trim().length >= 32 && token !== process.env.RAZORPAY_KEY_SECRET &&
    token !== process.env.RAZORPAY_WEBHOOK_SECRET && token !== process.env.RESEND_API_KEY;
}

/** A Vercel branch preview must never use a live key, even if it inherited one. */
export function deploymentMatchesMode() {
  const { VERCEL, VERCEL_ENV, PAYMENT_MODE, PAYMENT_TEST_PREVIEW } = process.env;
  if (PAYMENT_MODE === 'live' && PAYMENT_TEST_PREVIEW === 'true') return false;
  if (!VERCEL && !VERCEL_ENV) return true;
  if (VERCEL_ENV === 'production') return PAYMENT_MODE === 'live';
  return (VERCEL_ENV === 'preview' || VERCEL_ENV === 'development') && PAYMENT_MODE === 'test';
}

export function checkoutEnabled() {
  const mode = paymentMode();
  const key = process.env.RAZORPAY_KEY_ID;
  return deploymentMatchesMode() && process.env.PAYMENT_MODE === mode &&
    !!key && new RegExp('^rzp_' + mode + '_[a-zA-Z0-9]+$').test(key)
    && !!process.env.RAZORPAY_KEY_SECRET?.trim()
    && (mode === 'test' || (webhookConfigured() && publicOrigin()));
}

export function requireCheckout() {
  if (!checkoutEnabled()) {
    throw new PaymentError('Online checkout is unavailable. Please check your registration again later.', 503);
  }
}

export function verifySignature(payload: string | Buffer, signature: unknown, secret?: string) {
  if (!secret || typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) {
    throw new PaymentError('Invalid payment signature.', 401);
  }
  const expected = createHmac('sha256', secret).update(payload).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) {
    throw new PaymentError('Invalid payment signature.', 401);
  }
}

export interface GatewayPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'failed' | 'refunded';
  captured: boolean;
  amount_refunded: number;
  method: string | null;
  error_code?: string;
}

export function paymentId(value: unknown) {
  if (typeof value !== 'string' || !/^pay_[a-zA-Z0-9]{1,64}$/.test(value)) {
    throw new PaymentError('Invalid payment identifier.');
  }
  return value;
}

async function gateway<T>(path: string, body?: object): Promise<T> {
  requireCheckout();
  const credentials = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`);
  try {
    const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: 'Basic ' + credentials.toString('base64'),
        'Content-Type': 'application/json',
      },
      redirect: 'error',
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Gateway request failed');
    return await response.json() as T;
  } catch {
    throw new PaymentError('Razorpay could not confirm the request. Check your payment status before retrying.', 502);
  }
}

export async function createOrder(receipt: string, amount: number, currency: string) {
  const order = await gateway<{ id: string; amount: number; currency: string; receipt: string }>(
    'orders', { amount, currency, receipt, partial_payment: false },
  );
  if (!/^order_[a-zA-Z0-9]+$/.test(order.id) || order.amount !== amount ||
      order.currency !== currency || order.receipt !== receipt) {
    throw new PaymentError('Razorpay returned an inconsistent order.', 502);
  }
  return order.id;
}

export async function fetchPayment(id: string) {
  const payment = await gateway<GatewayPayment>('payments/' + paymentId(id));
  if (payment.id !== id) throw new PaymentError('Razorpay returned a different payment.', 502);
  return payment;
}

export async function orderPayments(orderId: string) {
  const result = await gateway<{ items: GatewayPayment[] }>(`orders/${encodeURIComponent(orderId)}/payments`);
  if (!Array.isArray(result.items)) throw new PaymentError('Payment status is unavailable.', 502);
  return result.items;
}
