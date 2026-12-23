import { randomUUID } from 'node:crypto';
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
  payment_status: string;
  paid_at: Date | null;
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
async function recordPayment(client: PoolClient, order: Order, payment: GatewayPayment) {
  paymentId(payment.id);
  if (!['created', 'authorized', 'captured', 'refunded', 'failed'].includes(payment.status)
    || payment.order_id !== order.razorpay_order_id || payment.amount !== Number(order.amount_minor)
    || payment.currency !== order.currency || !Number.isSafeInteger(payment.amount_refunded)
    || payment.amount_refunded < 0 || payment.amount_refunded > payment.amount) {
    throw new PaymentError('Payment details do not match the registration order.', 409);
  }
  const captured = payment.status === 'captured' || payment.status === 'refunded';
  if (captured && payment.captured !== true) throw new PaymentError('Capture is still pending.', 409);

  const saved = await client.query(`
    INSERT INTO payment_transactions AS previous
      (razorpay_payment_id, order_id, amount_minor, currency, status, method, error_code, captured_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7, CASE WHEN $8 THEN now() END)
    ON CONFLICT (razorpay_payment_id) DO UPDATE
    SET status = CASE
          WHEN previous.status='refunded' THEN previous.status
          WHEN previous.status='captured' AND NOT $8 THEN previous.status
          WHEN previous.status='failed' AND NOT $8 THEN previous.status
          WHEN previous.status='authorized' AND excluded.status='created' THEN previous.status
          ELSE excluded.status END,
        captured_at=coalesce(previous.captured_at, excluded.captured_at),
        method=coalesce(excluded.method,previous.method), error_code=excluded.error_code, updated_at=now()
    WHERE previous.order_id=excluded.order_id`,
    [payment.id, order.id, payment.amount, payment.currency, payment.status, payment.method, payment.error_code, captured]);
  if (!saved.rowCount) throw new PaymentError('Payment is already linked to a different order.', 409);
  if (!captured) return;

  let status = 'paid';
  if (payment.amount_refunded === payment.amount || payment.status === 'refunded') status = 'refunded';
  else if (payment.amount_refunded > 0) status = 'partially_refunded';

  await client.query("UPDATE payment_orders SET status='paid' WHERE id=$1", [order.id]);
  await client.query(`
    UPDATE registrations SET paid_at=coalesce(paid_at, now()),
      payment_status=CASE
        WHEN payment_status='refunded' THEN payment_status
        WHEN payment_status='partially_refunded' AND $2='paid' THEN payment_status
        ELSE $2 END
    WHERE id=$1`, [order.registration_id, status]);
  await syncAbstractAccess(client, order.registration_id);
}

// Only live captures grant abstract access. Leave manual confirmations alone.
async function syncAbstractAccess(client: PoolClient, registrationId: string) {
  if (paymentMode() !== 'live') return;
  await client.query(`
    INSERT INTO ispae_2027.paid_registrations (registration_id, paid_at, source)
    SELECT id, paid_at, 'razorpay' FROM registrations WHERE id=$1 AND payment_status='paid'
    ON CONFLICT (registration_id) DO NOTHING`, [registrationId]);
  await client.query(`
    DELETE FROM ispae_2027.paid_registrations p USING registrations r
    WHERE p.registration_id=r.id AND r.id=$1 AND p.source='razorpay'
      AND r.payment_status='refunded'`, [registrationId]);
}

async function reconcile(client: PoolClient, order: Order) {
  const payments = await orderPayments(order.razorpay_order_id);
  for (const payment of payments) await recordPayment(client, order, payment);
}

// Return only the local receipt for the configured environment.
async function snapshot(client: PoolClient, registration: Registration) {
  const { rows } = await client.query(`
    SELECT r.payment_status, r.paid_at, p.razorpay_payment_id, p.method, p.status AS attempt,
      p.amount_minor, p.currency, o.status AS order_status,
      (SELECT coalesce(sum(amount_minor), 0) FROM payment_refunds
        WHERE razorpay_payment_id=p.razorpay_payment_id AND status='processed') AS refunded
    FROM registrations r
    LEFT JOIN payment_orders o ON o.registration_id=r.id AND o.mode=$2
    LEFT JOIN payment_transactions p ON p.order_id=o.id
    WHERE r.id=$1
    ORDER BY p.captured_at ASC NULLS LAST, (p.status='authorized') DESC NULLS LAST,
             p.updated_at DESC NULLS LAST, o.created_at DESC LIMIT 1`, [registration.id, paymentMode()]);
  const row = rows[0];
  const verified = row.order_status === 'paid' && ['captured','refunded'].includes(row.attempt);
  const pending = row.payment_status === 'pending';
  return {
    mode: paymentMode(),
    enabled: checkoutEnabled() && feesOpen(),
    status: verified ? row.payment_status : pending ? 'pending' : 'unverified',
    attempt: row.attempt,
    quote: pending ? registrationQuote(registration.category) : undefined,
    receipt: verified ? {
      id: row.razorpay_payment_id, method: row.method, paidAt: row.paid_at,
      amountMinor: Number(row.amount_minor), currency: row.currency, refundedMinor: Number(row.refunded),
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
  if (order && (order.status !== 'open' || order.tariff_period !== quote.period ||
      Number(order.amount_minor) !== quote.amountPaise || order.currency !== quote.currency ||
      order.category !== registration.category)) {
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
    const order = await activeOrder(client, registration.id);
    if (action === 'verify') {
      requireCheckout();
      if (!order || order.razorpay_order_id !== fields.razorpay_order_id) {
        throw new PaymentError('This order does not match your registration.', 409);
      }
      const id = paymentId(fields.razorpay_payment_id);
      verifySignature(order.razorpay_order_id + '|' + id, fields.razorpay_signature, process.env.RAZORPAY_KEY_SECRET);
      await recordPayment(client, order, await fetchPayment(id));
    } else if (order?.status === 'open' && checkoutEnabled()) {
      await reconcile(client, order);
    }
    if (action === 'create-order') return checkout(client, registration, order, fields);
    return { payment: await snapshot(client, registration) };
  });
}

export async function webhook(raw: Buffer, signature: unknown, eventId: string | undefined) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookConfigured() || !checkoutEnabled()) throw new PaymentError('Webhook is not configured.', 503);
  verifySignature(raw, signature, secret);
  if (!eventId?.trim() || eventId.length > 200) throw new PaymentError('Missing event identifier.');
  const { event, payload } = JSON.parse(raw.toString()) ?? {};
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
    await recordPayment(client, order, payment);
    if (refundEvent) {
      if ((refund.currency && refund.currency !== order.currency) || refund.amount > payment.amount ||
          !['captured','refunded'].includes(payment.status)) throw new PaymentError('Refund does not match payment.', 409);
      const saved = await client.query(`
        INSERT INTO payment_refunds AS prior (razorpay_refund_id,razorpay_payment_id,amount_minor,status)
        VALUES ($1,$2,$3,$4)
        ON CONFLICT (razorpay_refund_id) DO UPDATE SET
          status=CASE WHEN prior.status='pending' THEN excluded.status ELSE prior.status END, updated_at=now()
        WHERE prior.razorpay_payment_id=excluded.razorpay_payment_id AND prior.amount_minor=excluded.amount_minor`,
        [refund.id, id, refund.amount, refund.status]);
      if (!saved.rowCount) throw new PaymentError('Refund identifier already used.', 409);
      const totals = await client.query(`
        SELECT coalesce(sum(amount_minor),0) AS total FROM payment_refunds
        WHERE razorpay_payment_id=$1 AND status='processed'`, [id]);
      const processed = Number(totals.rows[0].total);
      if (processed > payment.amount) throw new PaymentError('Refund total exceeds payment.', 409);
      // A signed refund may arrive before the payment API reflects the new total.
      if (processed > 0) {
        await client.query(`
          UPDATE registrations SET payment_status=CASE
            WHEN payment_status='refunded' OR $2 THEN 'refunded' ELSE 'partially_refunded' END
          WHERE id=$1`, [order.registration_id, processed === payment.amount]);
        await syncAbstractAccess(client, order.registration_id);
      }
    }
  });
}
