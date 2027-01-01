import type { RegistrationSummary as Registration } from './config/registration';
import type { registrationQuote } from '../server/registrationQuote';

export type Quote = ReturnType<typeof registrationQuote>;
export type Mode = 'test' | 'live';

export type { RegistrationSummary as Registration } from './config/registration';

export interface Payment {
  mode: Mode;
  enabled: boolean;
  /** The one answer to "is this person registered?". Never work it out from the status. */
  /** Missing from a server of before this rule: read it with showsRegistered(). */
  registered?: boolean;
  status: 'unverified' | 'pending' | 'paid' | 'manually_paid' | 'partially_refunded' | 'refunded';
  attempt?: string;
  quote?: Quote;
  receipt?: {
    id: string;
    amountMinor: number;
    refundedMinor: number;
    currency: string;
    method: string | null;
    paidAt: string;
    extraCapture: boolean;
    capturedMinor: number;
    totalRefundedMinor: number;
  };
}

interface Checkout {
  orderId: string;
  key: string;
  amount: number;
  currency: string;
}

interface PaymentResult {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface CheckoutOptions {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name: string; email: string };
  theme: { color: string };
  handler: (result: PaymentResult) => void;
  modal: { ondismiss: () => void };
}

type RazorpayConstructor = new (options: CheckoutOptions) => { open: () => void };

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

export async function post<T>(path: string, fields: object): Promise<T> {
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The registration service is unavailable. Please try again later.');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The request failed. Please try again.');
  return data;
}

export function message(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError || error instanceof DOMException)
    ? error.message : 'Connection interrupted. Check your payment status before you try again.';
}

function loadCheckout(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const failed = () => {
      window.clearTimeout(timer);
      script.remove();
      reject(new Error('Razorpay Checkout could not load. Please check your connection and try again.'));
    };
    const timer = window.setTimeout(failed, 15000);
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => {
      window.clearTimeout(timer);
      if (window.Razorpay) resolve(window.Razorpay);
      else failed();
    };
    script.onerror = failed;
    document.head.appendChild(script);
  });
}

export function statusFor(registration: Registration) {
  return post<{ payment: Payment }>('payments/status', {
    ref: registration.referenceCode, email: registration.email,
  });
}

export async function pay(registration: Registration, quote: Extract<Quote, { available: true }>) {
  const details = { ref: registration.referenceCode, email: registration.email };
  const Razorpay = await loadCheckout();
  const { checkout, payment } = await post<{ checkout?: Checkout; payment: Payment }>(
    'payments/create-order', { ...details, period: quote.period, amountPaise: quote.amountPaise },
  );
  // A previous attempt may have completed while this tab was open.
  if (!checkout) return payment;
  const result = await new Promise<PaymentResult | null>(resolve => {
    const windowOptions: CheckoutOptions = {
      key: checkout.key,
      order_id: checkout.orderId,
      amount: checkout.amount,
      currency: checkout.currency,
      name: 'ISPAE 2027',
      description: 'KAPE · ' + registration.category,
      prefill: { name: registration.name, email: registration.email },
      theme: { color: '#731628' },
      handler: resolve,
      modal: { ondismiss: () => resolve(null) },
    };
    new Razorpay(windowOptions).open();
  });
  if (!result) return (await statusFor(registration)).payment;
  const verified = await post<{ payment: Payment }>('payments/verify', { ...details, ...result });
  return verified.payment;
}
