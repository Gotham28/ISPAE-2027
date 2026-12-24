import { EVENT_GATES } from '../src/config/event.js';
import { categories as REGISTRATION_CATEGORIES } from '../src/config/registration.js';
import { TERMS } from '../src/data/landing.js';
import { database } from './payments.js';
import { registrationQuote } from './registrationQuote.js';
import { checkoutEnabled, deploymentMatchesMode, organiserConfigured, paymentMode, publicOrigin, webhookConfigured } from './razorpay.js';

// Runs before live startup and on demand. No registration, order, payment or email is created.
export async function checkPayments(hosted: boolean, verbose = true, launch = false) {
  let passed = true;
  function check(ok: boolean, label: string, required = true) {
    if (!ok && required) passed = false;
    if (verbose || (!ok && required)) console.log(ok ? 'OK   ' : required ? 'FAIL ' : 'NOTE ', label);
  }
  const env = process.env;
  const mode = paymentMode();
  const live = mode === 'live';
  const email = env.PAYMENT_EMAILS_ENABLED === 'true';
  if (verbose) console.log('ISPAE payment checks in', mode, 'mode. No transactions or emails will be sent.');
  check(env.PAYMENT_MODE === mode, 'PAYMENT_MODE must be test or live.');
  check(deploymentMatchesMode(), 'Payment mode matches the deployment environment and preview setting.');
  check(new RegExp('^rzp_' + mode + '_[a-zA-Z0-9]+$').test(env.RAZORPAY_KEY_ID || '') &&
    !!env.RAZORPAY_KEY_SECRET?.trim(), 'Razorpay key pair present for this mode (format only).');
  check(publicOrigin(), 'Public HTTPS origin without a trailing slash.', live || hosted);
  check(webhookConfigured(), 'Separate Razorpay webhook secret.', live || hosted);
  check(organiserConfigured(), 'Separate organiser report key (optional).', !!env.PAYMENT_ADMIN_TOKEN);
  check(!email || (live && !!env.RESEND_API_KEY?.trim() && !!env.PAYMENT_RECEIPTS_FROM?.trim()),
    'If email is enabled, use live mode, a Resend key and a verified sender.');
  if (verbose && !email) console.log('NOTE  Automatic receipt emails are off.');
  check(!!env.DATABASE_URL, 'Database connection string present.');
  if (env.DATABASE_URL && deploymentMatchesMode()) {
    try {
      const db = database();
      await db.query(`
        SELECT reference_code, email, paid_at, payment_status FROM registrations LIMIT 0;
        SELECT id, mode, registration_id, razorpay_order_id, tariff_period, amount_minor, currency, status FROM payment_orders LIMIT 0;
        SELECT razorpay_payment_id, order_id, amount_minor, captured_at, status FROM payment_transactions LIMIT 0;
        SELECT mode, event_id, event_type, processed_at FROM payment_webhook_events LIMIT 0;
        SELECT razorpay_refund_id, razorpay_payment_id, status, amount_minor FROM payment_refunds LIMIT 0;`);
      check(true, 'Registration and payment tables accessible.');
      const { rows: [row] } = await db.query(`
        SELECT EXISTS(SELECT 1 FROM payment_orders WHERE mode <> $1)
          OR EXISTS(SELECT 1 FROM payment_webhook_events WHERE mode <> $1) AS mixed,
          (SELECT max(processed_at) FROM payment_webhook_events WHERE mode=$1) AS last_event,
          (SELECT count(*) FROM payment_orders WHERE mode=$1 AND status='open'
            AND created_at < now() - interval '3 days') AS old_orders`, [mode]);
      check(!row.mixed, 'Database has no payment orders or webhook events from the other mode.');
      if (verbose) {
        console.log('Last signed event (UTC)', row.last_event?.toISOString() ?? 'none recorded');
        console.log('Open orders older than three days', row.old_orders);
      }
      if (live || env.VERCEL_ENV === 'preview') {
        await db.query('SELECT client, hour, uses FROM ispae_2027.form_use LIMIT 0');
        check(true, 'Registration and lookup rate limits available.');
      }
      if (live) {
        await db.query('SELECT id, registration_id, status FROM ispae_2027.email_outbox LIMIT 0');
        await db.query('SELECT registration_id, paid_at, source FROM ispae_2027.paid_registrations LIMIT 0');
        check(true, 'Abstract access table available.');
      }
      if (email && live) {
        await db.query('SELECT receipt_sent_at, receipt_retry_at, receipt_attempts FROM payment_transactions LIMIT 0');
        check(true, 'Receipt delivery columns available.');
      }
    } catch {
      check(false, 'Check database access and the registration, email, payment and abstract workflow migrations.');
    }
  }
  const enabled = REGISTRATION_CATEGORIES.filter(category => registrationQuote(category).available);
  // Existing payments must still settle after registration closes or orders are paused.
  if (launch && live) {
    check(EVENT_GATES.registrationOpen, 'Public registration is open.');
    check(EVENT_GATES.tariffsPublished, 'Approved registration fees are published.');
    check(EVENT_GATES.termsPublished, 'Approved terms are published.');
    check(env.PAYMENT_ORDERS_PAUSED !== 'true', 'New orders are not paused.');
  }
  check(enabled.length > 0, 'At least one registration category has a configured checkout price.', launch && live);
  if (verbose) {
    console.log('Payable today', enabled.join(', ') || 'none');
    console.log('Payment unavailable', REGISTRATION_CATEGORIES.filter(c => !enabled.includes(c)).join(', ') || 'none');
    if (TERMS.draft) console.log('NOTE  Terms are a draft. Confirm GST, charges, cancellation and refund rules with KAPE before launch.');
    if (publicOrigin()) console.log('Webhook URL', env.ISPAE_ORIGIN + '/api/payments/webhook');
  }
  return passed && checkoutEnabled();
}
