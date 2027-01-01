import { LIVE_TEST } from '../src/config/registration.js';
import { registeredSql } from './registered.js';
import { emailQuotaUse, lockEmailQuota, remainingDecisionReserve, SHARED_DAILY_LIMIT } from './email.js';
import { checkPayments } from './paymentCheck.js';
import { database, reconcileScheduledOrder, retryPaymentAccess, transaction } from './payments.js';
import { checkoutEnabled, paymentMode, publicOrigin } from './razorpay.js';

// Paid orders remain due for reconciliation so a missed refund is recoverable.
// The database schedule survives host restarts and advances failed orders as well.
export async function reconcileOpenOrders(limit = 10, forMs = 20000) {
  const until = Date.now() + forMs;
  const result = await database().query<{ id: string }>(`
    SELECT id FROM payment_orders
    WHERE mode=$1 AND (status='paid' OR (status='open' AND created_at > now() - interval '3 days'))
      AND (reconcile_after IS NULL OR reconcile_after <= now())
    ORDER BY reconcile_after NULLS FIRST, created_at, id LIMIT $2`, [paymentMode(), limit]);
  for (let index = 0; index < result.rows.length && Date.now() < until; index += 4) {
    await Promise.all(result.rows.slice(index, index + 4).map(async ({ id }) => {
      try {
        await reconcileScheduledOrder(id);
      } catch {
        await database().query(`
          UPDATE payment_orders SET reconcile_after=now() + interval '5 minutes'
          WHERE id=$1 AND (reconcile_after IS NULL OR reconcile_after <= now())`, [id]);
        console.error('Payment reconciliation deferred for local order', id);
      }
    }));
  }
}

// Payment commits independently of delivery. Reuse a single provider idempotency
// key for retries within the 24-hour provider window, even after a server restart.
export async function deliverReceipt() {
  if (!checkoutEnabled() || paymentMode() !== 'live' || process.env.PAYMENT_EMAILS_ENABLED !== 'true') return false;
  const from = process.env.PAYMENT_RECEIPTS_FROM;
  const apiKey = process.env.RESEND_API_KEY;
  if (!from || !apiKey || !publicOrigin()) throw new Error('Missing receipt mail configuration.');

  const row = await transaction(async client => {
    await lockEmailQuota(client);
    const usage = await emailQuotaUse(client);
    const result = await client.query<{
      razorpay_payment_id: string;
      amount_minor: string;
      currency: string;
      captured_at: Date;
      reference_code: string;
      email: string;
      category: string;
    }>(`
      SELECT p.razorpay_payment_id, p.amount_minor, p.currency, p.captured_at, r.reference_code, r.email, o.category
      FROM payment_transactions p
      JOIN payment_orders o ON o.id=p.order_id
      JOIN registrations r ON r.id=o.registration_id
      WHERE o.mode='live' AND o.status='paid' AND p.status='captured' AND ${registeredSql('r')}
        AND o.category <> $2
        AND p.captured_at > now() - interval '23 hours'
        AND p.receipt_sent_at IS NULL AND p.receipt_attempts < 6
        AND (p.receipt_retry_at IS NULL OR p.receipt_retry_at <= now())
        AND (p.receipt_first_attempt_at IS NOT NULL OR p.receipt_attempts>0 OR $1)
        AND NOT EXISTS (
          SELECT 1 FROM payment_orders prior_order JOIN payment_transactions prior ON prior.order_id=prior_order.id
          WHERE prior_order.registration_id=r.id AND prior_order.mode=o.mode
            -- A payment that was sent back before its receipt went out leaves the receipt to the next one.
            AND (prior.status <> 'refunded' OR prior.receipt_attempts > 0)
            AND (prior.captured_at, prior.razorpay_payment_id) < (p.captured_at, p.razorpay_payment_id))
      ORDER BY p.captured_at, p.razorpay_payment_id LIMIT 1 FOR UPDATE OF p SKIP LOCKED`,
    [usage.everything + await remainingDecisionReserve(client) < SHARED_DAILY_LIMIT, LIVE_TEST]);
    const candidate = result.rows[0];
    if (!candidate) return undefined;
    const claimed = await client.query<{ receipt_attempts: number }>(`
      UPDATE payment_transactions SET receipt_attempts=receipt_attempts+1,
        receipt_first_attempt_at=coalesce(receipt_first_attempt_at, now()),
        receipt_retry_at=now() + interval '2 minutes' * power(2, receipt_attempts)
      WHERE razorpay_payment_id=$1 RETURNING receipt_attempts`, [candidate.razorpay_payment_id]);
    return { ...candidate, attempts: claimed.rows[0].receipt_attempts };
  });
  if (!row) return false;

  const amount = (Number(row.amount_minor) / 100).toFixed(2);
  // DRAFT wording, for the Organising Committee to approve or change. Only a registered person gets this (see the query).
  const text = [
    'ISPAE 2027 · 15–17 October · Kovalam',
    '',
    'You are registered for the 10th ISPAE Biennial Meeting 2027. Your payment is confirmed.',
    '',
    `KAPE received your registration payment of ${row.currency} ${amount}.`,
    `Category: ${row.category}`,
    `Payment recorded: ${new Date(row.captured_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
    `Registration reference: ${row.reference_code}`,
    `Payment ID: ${row.razorpay_payment_id}`,
    '',
    'Keep this reference private. Use it with this email address to check your registration and print your receipt.',
    process.env.ISPAE_ORIGIN + '/register#registration-form',
  ].join('\n');
  let sent = false;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(7000),
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'ispae-receipt/' + row.razorpay_payment_id,
      },
      body: JSON.stringify({ from, to: [row.email], subject: 'You are registered for ISPAE 2027: payment receipt', text }),
    });
    const result = response.ok ? await response.json() : null;
    sent = !!result && typeof result === 'object' && 'id' in result &&
      typeof result.id === 'string' && result.id.length > 0;
  } catch {
    // Retry on the next eligible pass after a network failure.
  }
  if (sent) {
    await database().query(`
      UPDATE payment_transactions SET receipt_sent_at=coalesce(receipt_sent_at,now())
      WHERE razorpay_payment_id=$1 AND receipt_attempts=$2`, [row.razorpay_payment_id, row.attempts]);
  } else {
    console.error('Payment receipt delivery failed. Check the mail provider.');
  }
  return true;
}

export async function runPaymentJobs(hosted = false) {
  if (!checkoutEnabled() || !process.env.DATABASE_URL) return;
  if (hosted && !await checkPayments(true, false)) return;
  const started = Date.now();
  const outcomes = await Promise.allSettled([reconcileOpenOrders(hosted ? 80 : 10), retryPaymentAccess()]);
  // After the orders, so that a payment found by this run gets its receipt in this run.
  outcomes.push(...await Promise.allSettled([(async () => {
    for (let count = 0; count < 10 && Date.now() < started + 40000; count++) {
      if (!await deliverReceipt()) break;
    }
  })()]));
  if (outcomes.some(outcome => outcome.status === 'rejected')) {
    console.error('A scheduled payment job could not finish. Check the payment database and receipt configuration.');
  }
}

/** Returns a stop, done when the current run has ended. */
export function startPaymentJobs(): () => Promise<void> {
  if (!checkoutEnabled() || !process.env.DATABASE_URL) return async () => {};
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  let current = Promise.resolve();
  async function tick() {
    try {
      await runPaymentJobs();
    } catch {
      console.error('Payment jobs could not run.');
    }
    if (!stopped) timer = setTimeout(() => { current = tick(); }, 60000).unref();
  }
  current = tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
    return current;
  };
}
