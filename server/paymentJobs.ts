import { database, paymentAction, transaction } from './payments.js';
import { checkoutEnabled, paymentMode, publicOrigin } from './razorpay.js';

// A missed browser callback and a missed webhook should not require a second payment.
// Page through recent open orders; older ones can still be reconciled at lookup.
let cursor: string | null = null;
export async function reconcileOpenOrders() {
  const result = await database().query(`
    SELECT o.id, r.reference_code, r.email FROM payment_orders o
    JOIN registrations r ON r.id=o.registration_id
    WHERE o.mode=$1 AND o.status='open' AND r.payment_status='pending'
      AND o.created_at > now() - interval '3 days' AND ($2::uuid IS NULL OR o.id > $2)
    ORDER BY o.id LIMIT 10`, [paymentMode(), cursor]);
  for (const row of result.rows) {
    try {
      await paymentAction('status', { ref: row.reference_code, email: row.email });
    } catch {
      console.error('Payment reconciliation failed for local order', row.id);
    }
  }
  cursor = result.rows.length === 10 ? result.rows[9].id : null;
}

// Payment commits independently of delivery. Reuse a single provider idempotency
// key for retries within the 24-hour provider window, even after a server restart.
export async function deliverReceipt() {
  if (!checkoutEnabled() || paymentMode() !== 'live' || process.env.PAYMENT_EMAILS_ENABLED !== 'true') return false;
  const from = process.env.PAYMENT_RECEIPTS_FROM;
  const apiKey = process.env.RESEND_API_KEY;
  if (!from || !apiKey || !publicOrigin()) throw new Error('Missing receipt mail configuration.');

  return transaction(async client => {
    const result = await client.query(`
      SELECT p.razorpay_payment_id, p.amount_minor, p.currency, p.captured_at, r.reference_code, r.email, o.category
      FROM payment_transactions p
      JOIN payment_orders o ON o.id=p.order_id
      JOIN registrations r ON r.id=o.registration_id
      WHERE o.mode='live' AND o.status='paid' AND p.status='captured' AND r.payment_status='paid'
        AND p.captured_at > now() - interval '23 hours'
        AND p.receipt_sent_at IS NULL AND p.receipt_attempts < 6
        AND (p.receipt_retry_at IS NULL OR p.receipt_retry_at <= now())
      ORDER BY p.captured_at LIMIT 1 FOR UPDATE OF p SKIP LOCKED`);
    if (!result.rowCount) return false;
    const row = result.rows[0];
    const amount = (Number(row.amount_minor) / 100).toFixed(2);
    const text = [
      'ISPAE 2027 · 15–17 October · Kovalam',
      '',
      `KAPE received your registration payment of ${row.currency} ${amount}.`,
      `Category: ${row.category}`,
      `Payment recorded: ${new Date(row.captured_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
      `Registration reference: ${row.reference_code}`,
      `Payment ID: ${row.razorpay_payment_id}`,
      '',
      'Keep this reference private. Use it with your registered email to check your registration and print your receipt.',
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
        body: JSON.stringify({ from, to: [row.email], subject: 'ISPAE 2027 payment receipt', text }),
      });
      const result = response.ok ? await response.json() : null;
      sent = !!result && typeof result === 'object' && 'id' in result &&
        typeof result.id === 'string' && result.id.length > 0;
    } catch {
      // Retry on the next eligible pass after a network failure.
    }
    if (!sent) console.error('Payment receipt delivery failed. Check the mail provider.');
    await client.query(`
      UPDATE payment_transactions SET receipt_attempts=receipt_attempts+1,
        receipt_sent_at=CASE WHEN $2 THEN now() END,
        receipt_retry_at=now() + interval '2 minutes' * power(2, receipt_attempts)
      WHERE razorpay_payment_id=$1`, [row.razorpay_payment_id, sent]);
    return true;
  });
}

export function startPaymentJobs() {
  if (!checkoutEnabled() || !process.env.DATABASE_URL) return;
  async function tick() {
    try {
      await reconcileOpenOrders();
      for (let count = 0; count < 10; count++) {
        if (!await deliverReceipt()) break;
      }
    } catch {
      console.error('Payment jobs interrupted. Check database and receipt configuration.');
    } finally {
      setTimeout(tick, 60000).unref();
    }
  }
  void tick();
}
