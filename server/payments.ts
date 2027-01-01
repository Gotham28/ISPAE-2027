import { randomUUID } from 'node:crypto';
import { LIVE_TEST } from '../src/config/registration.js';
import { issuePass, passFor } from './pass.js';
import { isRegistered, registeredSql, unfinishedSql } from './registered.js';
import { Pool, type PoolClient } from 'pg';
import { feesOpen, paymentReference } from './paymentPolicy.js';
import { registrationQuote } from './registrationQuote.js';
import {
  checkoutEnabled, createOrder, fetchPayment, orderPayments, paymentId, paymentMode,
  PaymentError, requireCheckout, verifySignature, webhookConfigured, type GatewayPayment,
} from './razorpay.js';

let pool: Pool | undefined;

export function database() {
  if (!process.env.DATABASE_URL) throw new PaymentError('Database connection is unavailable.', 503);
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 10000 });
    pool.on('error', () => console.error('Registration database connection lost.'));
  }
  return pool;
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export type Fields = Record<string, unknown>;

interface Registration {
  id: string;
  name: string;
  email: string;
  category: string;
}

interface Order {
  id: string;
  registration_id: string;
  razorpay_order_id: string;
  amount_minor: string;
  currency: string;
  status: string;
  tariff_period: string;
  category: string;
  reconcile_after: Date | null;
}

async function activeOrder(client: PoolClient, registrationId: string) {
  const result = await client.query<Order>(`
    SELECT * FROM payment_orders
    WHERE registration_id=$1 AND mode=$2 AND status IN ('open','paid','creating')
    ORDER BY (status='paid') DESC, created_at DESC LIMIT 1`, [registrationId, paymentMode()]);
  return result.rows[0] as Order | undefined;
}

// All checkout paths lock the registration first. A late failure cannot reverse
// another attempt's capture, and a delayed capture cannot undo a refund.
async function recordPayment(client: PoolClient, order: Order, payment: GatewayPayment, captureEventTime: number | null = null) {
  paymentId(payment.id);
  if (!['created', 'authorized', 'captured', 'refunded', 'failed'].includes(payment.status)
    || payment.order_id !== order.razorpay_order_id || payment.amount !== Number(order.amount_minor)
    || payment.currency !== order.currency || !Number.isSafeInteger(payment.amount_refunded)
    || payment.amount_refunded < 0 || payment.amount_refunded > payment.amount) {
    throw new PaymentError('Payment details do not match the registration order.', 409);
  }
  const captured = payment.status === 'captured' || payment.status === 'refunded';
  if (captured && payment.captured !== true) throw new PaymentError('Capture is still pending.', 409);

  const refunded = payment.status === 'refunded' ? payment.amount : payment.amount_refunded;
  const saved = await client.query(`
    INSERT INTO payment_transactions AS previous
      (razorpay_payment_id, order_id, amount_minor, currency, status, method, error_code, captured_at, refunded_minor)
    VALUES ($1,$2,$3,$4,CASE WHEN $9::bigint=$3::bigint THEN 'refunded' ELSE $5 END,$6,$7,CASE WHEN $8 THEN least(clock_timestamp(), to_timestamp($10::double precision)) END,$9)
    ON CONFLICT (razorpay_payment_id) DO UPDATE
    SET status = CASE
          WHEN greatest(previous.refunded_minor, excluded.refunded_minor)=previous.amount_minor THEN 'refunded'
          WHEN previous.status='captured' AND NOT $8 THEN previous.status
          WHEN previous.status='failed' AND NOT $8 THEN previous.status
          WHEN previous.status='authorized' AND excluded.status='created' THEN previous.status
          ELSE excluded.status END,
        refunded_minor=greatest(previous.refunded_minor, excluded.refunded_minor),
        captured_at=least(previous.captured_at, excluded.captured_at),
        method=coalesce(excluded.method,previous.method), error_code=excluded.error_code, updated_at=now()
    WHERE previous.order_id=excluded.order_id`,
    [payment.id, order.id, payment.amount, payment.currency, payment.status, payment.method, payment.error_code,
      captured, captured ? refunded : 0, captureEventTime]);
  if (!saved.rowCount) throw new PaymentError('Payment is already linked to a different order.', 409);
}

/**
 * Someone who is registered needs no "Finish your registration" email. One that was never tried is removed: the first
 * version of the queue has no state for an email that is set aside. A fault here never stops a payment, and
 * deliver() checks again before it sends.
 */
async function removeFinishEmail(client: PoolClient, registrationId: string) {
  await client.query('SAVEPOINT finish_email');
  try {
    const { rows: [{ previous }] } = await client.query<{ previous: string }>(
      "SELECT current_setting('lock_timeout') AS previous");
    await client.query("SELECT set_config('lock_timeout', '500ms', true)");
    await client.query(`
      DELETE FROM ispae_2027.email_outbox WHERE kind='registration_received' AND registration_id=$1
        AND status='queued' AND first_attempt_at IS NULL`, [registrationId]);
    await client.query("SELECT set_config('lock_timeout', $1, true)", [previous]);
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT finish_email');
    console.error('Payment saved, but a waiting email could not be removed.');
  }
  await client.query('RELEASE SAVEPOINT finish_email');
}

async function refreshSettlement(client: PoolClient, order: Order) {
  await client.query(`
    UPDATE payment_orders SET status='paid', reconcile_after=now() + interval '10 hours'
    WHERE id=$1 AND status <> 'paid' AND EXISTS (
      SELECT 1 FROM payment_transactions WHERE order_id=$1 AND captured_at IS NOT NULL)`, [order.id]);
  const result = await client.query<{ changed: boolean; category: string; payment_status: string }>(`
    WITH totals AS (
      SELECT min(p.captured_at) FILTER (WHERE p.refunded_minor < p.amount_minor) AS first_capture,
        CASE WHEN bool_and(p.refunded_minor=p.amount_minor) THEN 'refunded'
             WHEN bool_or(p.refunded_minor>0) THEN 'partially_refunded'
             ELSE 'paid' END AS status
      FROM payment_orders o JOIN payment_transactions p ON p.order_id=o.id
      WHERE o.registration_id=$1 AND o.mode=$2 AND p.captured_at IS NOT NULL
      HAVING count(*) > 0
    ), wanted AS (
      -- The organisers confirmed this person's own payment. A second payment online, or its refund, never undoes that.
      SELECT r.id, totals.first_capture,
        CASE WHEN r.manual_payment_confirmed_at IS NOT NULL AND r.payment_status='paid' THEN 'paid' ELSE totals.status END AS status
      FROM registrations r CROSS JOIN totals WHERE r.id=$1
    ), changed AS (
      SELECT (r.payment_status IS DISTINCT FROM wanted.status OR r.paid_at IS DISTINCT FROM wanted.first_capture) AS changed, wanted.*
      FROM registrations r JOIN wanted ON wanted.id=r.id
    )
    UPDATE registrations r SET paid_at=changed.first_capture, payment_status=changed.status,
      -- The organisers gave their own payment back, so from here on only the payments online count.
      manual_payment_confirmed_at=CASE WHEN r.payment_status <> 'refunded' THEN r.manual_payment_confirmed_at END
    FROM changed WHERE r.id=$1 RETURNING changed.changed, r.category, r.payment_status`, [order.registration_id, paymentMode()]);
  if (result.rowCount && isRegistered(result.rows[0])) {
    await removeFinishEmail(client, order.registration_id);
    await issuePass(client, order.registration_id);
  }
  if (!result.rowCount || paymentMode() !== 'live' || result.rows[0].category === LIVE_TEST) return;

  const queued = await client.query(`
    INSERT INTO payment_access_sync (registration_id) VALUES ($1)
    ON CONFLICT (registration_id) DO UPDATE SET retry_at=now()
    WHERE $2 OR payment_access_sync.retry_at <= now()
    RETURNING registration_id`, [order.registration_id, result.rows[0].changed]);
  if (queued.rowCount) await syncAbstractAccess(client, order.registration_id);
}

// The registration row is locked by the caller. Optional abstract tables can
// fail independently and the durable queue retains the latest desired state.
async function syncAbstractAccess(client: PoolClient, registrationId: string) {
  await client.query('SAVEPOINT payment_abstract_access');
  try {
    const { rows: [{ previous }] } = await client.query<{ previous: string }>(
      "SELECT current_setting('lock_timeout') AS previous");
    await client.query("SELECT set_config('lock_timeout', '500ms', true)");
    await client.query(`
      INSERT INTO ispae_2027.paid_registrations (registration_id, paid_at, source)
      SELECT id, coalesce(paid_at, manual_payment_confirmed_at), 'razorpay' FROM registrations WHERE id=$1 AND category <> $2 AND payment_status IN ('paid','partially_refunded')
      ON CONFLICT (registration_id) DO UPDATE SET paid_at=excluded.paid_at
        WHERE paid_registrations.source='razorpay' AND paid_registrations.paid_at IS DISTINCT FROM excluded.paid_at`, [registrationId, LIVE_TEST]);
    await client.query(`
      DELETE FROM ispae_2027.paid_registrations p USING registrations r
      WHERE p.registration_id=r.id AND r.id=$1 AND p.source='razorpay'
        AND r.payment_status='refunded'`, [registrationId]);
    await client.query("SELECT set_config('lock_timeout', $1, true)", [previous]);
    await client.query('DELETE FROM payment_access_sync WHERE registration_id=$1', [registrationId]);
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT payment_abstract_access');
    await client.query(`
      UPDATE payment_access_sync SET retry_at=now() + interval '5 minutes' WHERE registration_id=$1`, [registrationId]);
    console.error('Abstract access update deferred for a settled payment.');
  }
  await client.query('RELEASE SAVEPOINT payment_abstract_access');
}

export async function retryPaymentAccess() {
  if (paymentMode() !== 'live') return;
  await transaction(async client => {
    const due = await client.query<{ registration_id: string }>(`
      SELECT q.registration_id FROM payment_access_sync q JOIN registrations r ON r.id=q.registration_id
      WHERE q.retry_at <= now() ORDER BY q.retry_at, q.registration_id LIMIT 20 FOR UPDATE OF r SKIP LOCKED`);
    for (const row of due.rows) await syncAbstractAccess(client, row.registration_id);
  });
}

async function reconcile(client: PoolClient, order: Order) {
  if (!order.razorpay_order_id) return;
  const payments = await orderPayments(order.razorpay_order_id);
  for (const payment of payments) await recordPayment(client, order, payment);
  await refreshSettlement(client, order);
  await client.query(`
    UPDATE payment_orders SET reconcile_after=now() +
      CASE status WHEN 'paid' THEN interval '10 hours' ELSE interval '1 minute' END WHERE id=$1`, [order.id]);
}

/** An order that Checkout can still use. Any other needs the Secretariat. */
const usable = (order: Order, quote: { period: string; amountPaise: number; currency: string }, category: string) =>
  order.status === 'open' && order.tariff_period === quote.period && Number(order.amount_minor) === quote.amountPaise &&
  order.currency === quote.currency && order.category === category;

/** A database from before db/payments.sql takes no payments, and has nothing to ask about. */
async function hasOrders(client: PoolClient) {
  const { rows: [table] } = await client.query<{ present: boolean }>("SELECT to_regclass('payment_orders') IS NOT NULL AS present");
  return table.present;
}

/** Whether an unpaid person would find a Pay button that works, by the same rules as checkout(). */
export async function canPayNow(client: PoolClient, registrationId: string) {
  if (!await hasOrders(client)) return true;
  const { rows: [{ category }] } = await client.query<{ category: string }>('SELECT category FROM registrations WHERE id=$1', [registrationId]);
  const quote = registrationQuote(category);
  const order = await activeOrder(client, registrationId);
  return checkoutEnabled() && quote.available && (!order || usable(order, quote, category));
}

/**
 * Before someone is told to pay. Asks Razorpay once more: a payment can be captured after the browser closed, and no
 * webhook may have come. 'settled': paid, or paid and refunded. 'unpayable': no Pay button would work. 'unclear': the
 * bank still has a payment. 'closed': nobody can pay or be asked about now. An outage throws.
 */
export async function checkUnfinished(client: PoolClient, registrationId: string): Promise<'unfinished' | 'settled' | 'unpayable' | 'unclear' | 'closed'> {
  if (!await hasOrders(client)) return 'unfinished';
  if (!checkoutEnabled() || !feesOpen()) return 'closed';
  await client.query('SELECT 1 FROM registrations WHERE id=$1 FOR UPDATE', [registrationId]);
  const order = await activeOrder(client, registrationId);
  if (order?.status === 'open') await reconcile(client, order);
  const { rows: [now] } = await client.query<{ unfinished: boolean; authorized: boolean }>(`
    SELECT ${unfinishedSql('r')} AS unfinished, EXISTS (
      SELECT 1 FROM payment_orders o JOIN payment_transactions p ON p.order_id=o.id
      WHERE o.registration_id=r.id AND p.status='authorized') AS authorized
    FROM registrations r WHERE r.id=$1`, [registrationId]);
  if (!now.unfinished) return 'settled';
  if (now.authorized) return 'unclear';
  return await canPayNow(client, registrationId) ? 'unfinished' : 'unpayable';
}

export async function reconcileScheduledOrder(orderId: string) {
  await transaction(async client => {
    const result = await client.query<Order>(`
      SELECT o.* FROM payment_orders o JOIN registrations r ON r.id=o.registration_id
      WHERE o.id=$1 AND o.mode=$2 AND o.status IN ('open','paid')
        AND (o.reconcile_after IS NULL OR o.reconcile_after <= now())
      FOR UPDATE OF r SKIP LOCKED`, [orderId, paymentMode()]);
    const order = result.rows[0];
    if (order) await reconcile(client, order);
  });
}

// Return only the local receipt for the configured environment.
async function snapshot(client: PoolClient, registration: Registration) {
  const { rows } = await client.query(`
    SELECT r.payment_status, ${registeredSql('r')} AS registered, r.manual_payment_confirmed_at, p.captured_at AS paid_at, p.razorpay_payment_id, p.method, p.status AS attempt,
      p.amount_minor, p.currency, o.status AS order_status, p.refunded_minor,
      totals.captures, totals.captured_minor, totals.refunded_minor AS total_refunded_minor
    FROM registrations r
    LEFT JOIN payment_orders o ON o.registration_id=r.id AND o.mode=$2
    LEFT JOIN payment_transactions p ON p.order_id=o.id
    LEFT JOIN LATERAL (
      SELECT count(*) AS captures,
        sum(settled.amount_minor) FILTER (WHERE settled.currency=p.currency) AS captured_minor,
        sum(settled.refunded_minor) FILTER (WHERE settled.currency=p.currency) AS refunded_minor
      FROM payment_orders own JOIN payment_transactions settled ON settled.order_id=own.id
      WHERE own.registration_id=r.id AND own.mode=$2 AND settled.captured_at IS NOT NULL
    ) totals ON p.captured_at IS NOT NULL
    WHERE r.id=$1
    ORDER BY p.captured_at ASC NULLS LAST, CASE WHEN p.captured_at IS NOT NULL THEN p.razorpay_payment_id END,
             (p.status='authorized') DESC NULLS LAST,
             p.updated_at DESC NULLS LAST, o.created_at DESC LIMIT 1`, [registration.id, paymentMode()]);
  const row = rows[0];
  // Manual confirmation is separate from a gateway capture. Never offer a
  // new quote or manufacture a Razorpay receipt for a reconciled delegate.
  const sentBack = Number(row.captured_minor) > 0 && Number(row.total_refunded_minor) === Number(row.captured_minor);
  const manual = paymentMode() === 'live' && row.payment_status === 'paid'
    && !!row.manual_payment_confirmed_at && (row.order_status !== 'paid' || sentBack);
  const verified = row.order_status === 'paid' && ['captured','refunded'].includes(row.attempt);
  const pending = row.payment_status === 'pending' && !row.manual_payment_confirmed_at;
  return {
    mode: paymentMode(),
    registered: row.registered as boolean,
    enabled: !row.manual_payment_confirmed_at && checkoutEnabled() && feesOpen(),
    status: manual ? 'manually_paid' : verified ? row.payment_status : pending ? 'pending' : 'unverified',
    attempt: row.attempt ?? undefined,
    quote: pending ? registrationQuote(registration.category) : undefined,
    pass: row.registered ? await passFor(client, registration) : undefined,
    receipt: verified ? {
      id: row.razorpay_payment_id, method: row.method, paidAt: row.paid_at,
      amountMinor: Number(row.amount_minor), currency: row.currency, refundedMinor: Number(row.refunded_minor),
      extraCapture: Number(row.captures) > 1,
      capturedMinor: Number(row.captured_minor), totalRefundedMinor: Number(row.total_refunded_minor),
    } : undefined,
  };
}

async function checkout(client: PoolClient, registration: Registration, order: Order | undefined, fields: Fields) {
  requireCheckout();
  const payment = await snapshot(client, registration);
  if (payment.status !== 'pending' || payment.attempt === 'authorized') return { payment };
  const quote = payment.quote;
  if (!quote?.available || fields.amountPaise !== quote.amountPaise || fields.period !== quote.period) {
    throw new PaymentError('The fee has changed. Refresh the registration and review the new amount.', 409);
  }
  if (order && !usable(order, quote, registration.category)) {
    throw new PaymentError('Your earlier order needs review. Contact the Secretariat before paying.', 409);
  }

  // Keep the row lock through creation. Only a committed order ID can reach Checkout.
  let orderId = order?.razorpay_order_id;
  if (!orderId) {
    const id = randomUUID();
    orderId = await createOrder(id, quote.amountPaise, quote.currency);
    await client.query(`
      INSERT INTO payment_orders
        (id, registration_id, mode, razorpay_order_id, category, tariff_period, amount_minor, currency, status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'open')`,
      [id, registration.id, paymentMode(), orderId, registration.category, quote.period, quote.amountPaise, quote.currency]);
  }
  return {
    payment,
    checkout: { orderId, key: process.env.RAZORPAY_KEY_ID, amount: quote.amountPaise, currency: quote.currency },
  };
}

export async function paymentAction(action: string, fields: Fields) {
  const ref = String(fields.ref ?? '').trim().toUpperCase();
  const email = String(fields.email ?? '').trim().toLowerCase();
  if (!paymentReference(ref) || !email || email.length > 200) throw new PaymentError('Enter your registration reference and email.');
  return transaction(async client => {
    const result = await client.query<Registration>(`
      SELECT * FROM registrations WHERE reference_code=$1 AND lower(email)=$2 FOR UPDATE`, [ref, email]);
    const registration = result.rows[0];
    if (!registration) throw new PaymentError('No matching registration found.', 404);
    if (action === 'verify') {
      requireCheckout();
      const { rows: [order] } = await client.query<Order>(`
        SELECT * FROM payment_orders WHERE registration_id=$1 AND mode=$2 AND razorpay_order_id=$3
          AND status IN ('open','paid','closed')`,
      [registration.id, paymentMode(), String(fields.razorpay_order_id ?? '')]);
      if (!order) throw new PaymentError('This order does not match your registration.', 409);
      const id = paymentId(fields.razorpay_payment_id);
      verifySignature(order.razorpay_order_id + '|' + id, fields.razorpay_signature, process.env.RAZORPAY_KEY_SECRET);
      await recordPayment(client, order, await fetchPayment(id));
      await refreshSettlement(client, order);
    } else {
      const order = await activeOrder(client, registration.id);
      if (order && checkoutEnabled()) {
        if (order.status === 'open') await reconcile(client, order);
        if (action === 'status' && order.status === 'paid' &&
          order.reconcile_after && order.reconcile_after.getTime() <= Date.now()) {
          try {
            await reconcile(client, order);
          } catch (error) {
            // A provider outage does not hide a receipt already verified locally.
            if (!(error instanceof PaymentError) || error.status !== 502) throw error;
          }
        }
      }
      if (action === 'create-order') return checkout(client, registration, order, fields);
    }
    return { payment: await snapshot(client, registration) };
  });
}

export async function webhook(raw: Buffer, signature: unknown, eventId: string | undefined) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookConfigured() || !checkoutEnabled()) throw new PaymentError('Webhook is not configured.', 503);
  verifySignature(raw, signature, secret);
  if (!eventId?.trim() || eventId.length > 200) throw new PaymentError('Missing event identifier.');
  const { event, payload, created_at: eventTime } = JSON.parse(raw.toString()) ?? {};
  if (typeof event !== 'string') throw new PaymentError('Missing webhook event.');
  const refundEvent = ['refund.created', 'refund.processed', 'refund.failed'].includes(event);
  if (!refundEvent && !['payment.authorized', 'payment.captured', 'payment.failed', 'order.paid'].includes(event)) return;
  const refund = refundEvent ? payload?.refund?.entity : undefined;
  const entity = payload?.payment?.entity;
  const id = paymentId(refundEvent ? refund?.payment_id : entity?.id);
  if (refundEvent && (!/^rfnd_[a-zA-Z0-9]+$/.test(refund.id) || !Number.isSafeInteger(refund.amount)
    || refund.amount <= 0 || !['pending','processed','failed'].includes(refund.status))) {
    throw new PaymentError('Invalid refund.');
  }
  if (!refundEvent) {
    const expectedStatus = event === 'order.paid' ? 'captured' : event.slice('payment.'.length);
    if (entity.status !== expectedStatus || (event === 'order.paid' && payload?.order?.entity?.id &&
        payload.order.entity.id !== entity.order_id)) throw new PaymentError('Inconsistent payment event.', 409);
  }

  await transaction(async client => {
    const eventRow = await client.query(`
      INSERT INTO payment_webhook_events (mode,event_id,event_type) VALUES ($1,$2,$3)
      ON CONFLICT DO NOTHING`, [paymentMode(), eventId, event]);
    if (!eventRow.rowCount) return;
    // Refunds can arrive before the original capture and may omit the payment entity.
    const payment = refundEvent ? await fetchPayment(id) : entity as GatewayPayment;
    const result = await client.query<Order>(`
      SELECT o.* FROM payment_orders o JOIN registrations r ON r.id=o.registration_id
      WHERE o.mode=$1 AND o.razorpay_order_id=$2 FOR UPDATE OF r`, [paymentMode(), payment.order_id]);
    const order = result.rows[0];
    if (!order) return; // The merchant can also have transactions outside ISPAE.
    // Only the signed capture event can establish an earlier capture than our first observation.
    const captureTime = event === 'payment.captured' && Number.isSafeInteger(eventTime)
      && eventTime > 0 && eventTime <= Date.now() / 1000 ? eventTime : null;
    await recordPayment(client, order, payment, captureTime);
    if (refundEvent) {
      if ((refund.currency && refund.currency !== order.currency) || refund.amount > payment.amount ||
          !['captured','refunded'].includes(payment.status)) throw new PaymentError('Refund does not match payment.', 409);
      const saved = await client.query(`
        INSERT INTO payment_refunds AS prior (razorpay_refund_id,razorpay_payment_id,amount_minor,status)
        VALUES ($1,$2,$3,$4)
        ON CONFLICT (razorpay_refund_id) DO UPDATE SET
          status=CASE WHEN excluded.status='processed' OR prior.status='pending'
            THEN excluded.status ELSE prior.status END, updated_at=now()
        WHERE prior.razorpay_payment_id=excluded.razorpay_payment_id AND prior.amount_minor=excluded.amount_minor`,
        [refund.id, id, refund.amount, refund.status]);
      if (!saved.rowCount) throw new PaymentError('Refund identifier already used.', 409);
      const totals = await client.query(`
        SELECT coalesce(sum(amount_minor),0) AS total FROM payment_refunds
        WHERE razorpay_payment_id=$1 AND status='processed'`, [id]);
      const processed = Number(totals.rows[0].total);
      if (processed > payment.amount) throw new PaymentError('Refund total exceeds payment.', 409);
      // A signed refund may arrive before the payment API reflects the new total.
      await client.query(`
        UPDATE payment_transactions SET refunded_minor=greatest(refunded_minor,$2),
          status=CASE WHEN $2=amount_minor THEN 'refunded' ELSE status END
        WHERE razorpay_payment_id=$1`, [id, processed]);
    }
    await refreshSettlement(client, order);
  });
}
