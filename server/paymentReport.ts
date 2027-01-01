import { createHash, timingSafeEqual } from 'node:crypto';
import { LIVE_TEST } from '../src/config/registration.js';
import { database } from './payments.js';
import { registeredSql } from './registered.js';
import type { PaymentEntry } from '../src/data/exports.js';
import { organiserConfigured, paymentMode, PaymentError } from './razorpay.js';

const hash = (value: string) => createHash('sha256').update(value).digest();

export function requireOrganiser(authorization?: string) {
  const token = process.env.PAYMENT_ADMIN_TOKEN;
  if (!organiserConfigured()) throw new PaymentError('Organiser access has not been configured.', 503);
  if (!authorization || !timingSafeEqual(hash(authorization), hash('Bearer ' + token))) {
    throw new PaymentError('Invalid organiser access key.', 401);
  }
}

export async function paymentReport(authorization?: string) {
  requireOrganiser(authorization);
  const mode = paymentMode();
  // Local test databases may predate the optional live email migration.
  const emailEnabled = mode === 'live' && process.env.PAYMENT_EMAILS_ENABLED === 'true';
  const receiptStatus = emailEnabled ? `CASE
    WHEN r.category = $2 THEN NULL
    WHEN p.receipt_sent_at IS NOT NULL THEN 'accepted'
    WHEN p.status IS DISTINCT FROM 'captured' OR NOT ${registeredSql('r')} OR extra.capture THEN NULL
    WHEN p.receipt_attempts >= 6 OR p.captured_at <= now() - interval '23 hours' THEN 'needs review'
    WHEN p.receipt_attempts > 0 THEN 'retry pending'
    ELSE 'queued' END` : 'NULL::text';
  // No name, email or other personal detail (AGENTS.md §5.6): the merchant dashboard has the person behind a payment ID.
  // The type lists every field that may be answered. Tests compare the exact list.
  const result = await database().query<PaymentEntry>(`
    SELECT r.reference_code AS "reference", r.category, r.created_at AS "registeredAt", ${registeredSql('r')} AS registered,
      CASE WHEN o.id IS NULL AND $1='live' AND r.payment_status='paid' AND r.manual_payment_confirmed_at IS NOT NULL
        THEN 'manually_paid'
        WHEN o.id IS NULL AND r.payment_status NOT IN ('pending','unverified')
        THEN 'unverified' ELSE r.payment_status END AS status,
      o.razorpay_order_id AS "orderId", o.currency, o.amount_minor::int AS "orderAmount",
      p.razorpay_payment_id AS "paymentId", p.method, p.status AS attempt,
      p.captured_at AS "capturedAt", p.error_code AS "errorCode",
      CASE WHEN p.captured_at IS NULL THEN 0 ELSE p.amount_minor::int END AS captured,
      coalesce(p.refunded_minor, 0)::int AS refunded, f.state AS "refundState",
      extra.capture AS "extraCapture",
      ${receiptStatus} AS "receiptStatus"
    FROM registrations r
    LEFT JOIN payment_orders o ON o.registration_id=r.id AND o.mode=$1
    LEFT JOIN payment_transactions p ON p.order_id=o.id
    LEFT JOIN LATERAL (
      SELECT p.captured_at IS NOT NULL AND EXISTS (
        SELECT 1 FROM payment_orders prior_order JOIN payment_transactions prior ON prior.order_id=prior_order.id
        WHERE prior_order.registration_id=r.id AND prior_order.mode=$1
          AND (prior.captured_at, prior.razorpay_payment_id) < (p.captured_at, p.razorpay_payment_id)
      ) AS capture
    ) extra ON true
    LEFT JOIN LATERAL (
      SELECT string_agg(status, ', ' ORDER BY status) AS state FROM (
        SELECT status FROM payment_refunds WHERE razorpay_payment_id=p.razorpay_payment_id
        UNION SELECT 'processed' WHERE p.refunded_minor>0
      ) refund_states
    ) f ON true
    WHERE o.id IS NOT NULL OR NOT EXISTS (
      SELECT 1 FROM payment_orders other WHERE other.registration_id=r.id
    )
    ORDER BY r.created_at DESC, p.created_at DESC`, emailEnabled ? [mode, LIVE_TEST] : [mode]);
  return { mode, emailEnabled, rows: result.rows };
}
