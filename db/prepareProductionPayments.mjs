// Print SQL for the first ISPAE production rollout. No connection or secrets required.
import { readFileSync } from 'node:fs';

const migration = readFileSync(new URL('./payments.sql', import.meta.url), 'utf8');
const boundaries = [...migration.matchAll(/^(BEGIN|COMMIT|ROLLBACK);[ \t]*\r?$/gm)];
if (boundaries.length !== 2 || boundaries[0][1] !== 'BEGIN' || boundaries[1][1] !== 'COMMIT'
    || migration.slice(boundaries[1].index + 'COMMIT;'.length).trim()) {
  throw new Error('Review the payment migration transaction boundaries before deployment.');
}
const schema = migration.slice(boundaries[0].index + 'BEGIN;'.length, boundaries[1].index).trim();

// Keep the comparison inside Postgres. Only totals should reach the SQL editor.
console.log(`-- First production rollout only. Confirm my-neon-project / production before running.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = pg_catalog, public;
LOCK TABLE public.registrations IN ACCESS EXCLUSIVE MODE;

DO $preflight$
BEGIN
  IF NOT (SELECT count(*) = 15
    AND count(*) FILTER (WHERE category = 'ISPAE Member' AND payment_amount = 9000
      AND payment_date = DATE '2026-10-24') = 11
    AND count(*) FILTER (WHERE category = 'ISPAE Member' AND payment_amount = 9000
      AND payment_date = DATE '2026-10-25') = 4
    AND count(nullif(btrim(transaction_id), '')) FILTER (WHERE payment_date = DATE '2026-10-24') = 10
    AND count(nullif(btrim(transaction_id), '')) FILTER (WHERE payment_date = DATE '2026-10-25') = 4
    FROM public.registrations) THEN
    RAISE EXCEPTION 'Registration totals differ from the October records. Check the branch and reconcile changes.';
  END IF;
END
$preflight$;

CREATE TEMP TABLE before_gateway ON COMMIT DROP AS
  SELECT id, to_jsonb(r) - 'payment_status' - 'paid_at' - 'manual_payment_confirmed_at' AS original
  FROM public.registrations r;

${schema}

-- Same entitlement table as database/abstract-workflow.sql. Do not install
-- unrelated abstract workflow changes or alter existing manual confirmations.
CREATE TABLE IF NOT EXISTS ispae_2027.paid_registrations (
  registration_id bigint PRIMARY KEY REFERENCES public.registrations(id),
  paid_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL CHECK (source <> '')
);
REVOKE ALL ON ispae_2027.paid_registrations FROM PUBLIC;

-- KAPE reconciled these 15 payments before online checkout. Store the time
-- confirmation was recorded. Only the original payment_date is known.
UPDATE public.registrations r
SET payment_status = 'paid', manual_payment_confirmed_at = now()
FROM pg_temp.before_gateway b
WHERE r.id = b.id AND r.payment_status = 'unverified'
  AND r.manual_payment_confirmed_at IS NULL AND r.paid_at IS NULL;

INSERT INTO ispae_2027.paid_registrations (registration_id, paid_at, source)
SELECT r.id, r.manual_payment_confirmed_at, 'manual'
FROM public.registrations r JOIN pg_temp.before_gateway b ON b.id = r.id
WHERE r.manual_payment_confirmed_at IS NOT NULL
ON CONFLICT (registration_id) DO NOTHING;

DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_temp.before_gateway b FULL JOIN public.registrations r ON r.id = b.id
    LEFT JOIN ispae_2027.paid_registrations p ON p.registration_id = r.id
    WHERE b.id IS NULL OR r.id IS NULL
       OR b.original IS DISTINCT FROM (to_jsonb(r) - 'payment_status' - 'paid_at' - 'manual_payment_confirmed_at')
       OR r.payment_status IS DISTINCT FROM 'paid' OR r.paid_at IS NOT NULL
       OR r.manual_payment_confirmed_at IS NULL OR p.source IS DISTINCT FROM 'manual'
  ) THEN
    RAISE EXCEPTION 'A registration changed or has an existing gateway status. Rolling back.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.payment_orders)
    OR EXISTS (SELECT 1 FROM public.payment_transactions)
    OR EXISTS (SELECT 1 FROM public.payment_refunds)
    OR EXISTS (SELECT 1 FROM public.payment_webhook_events)
    OR EXISTS (SELECT 1 FROM public.payment_access_sync) THEN
    RAISE EXCEPTION 'Payment activity already exists. Stop and review before installing.';
  END IF;
END
$verify$;
COMMIT;

SELECT count(*) AS registrations, sum(payment_amount) AS recorded_amount,
       count(nullif(btrim(transaction_id), '')) AS transaction_ids,
       count(*) FILTER (WHERE payment_status = 'paid' AND manual_payment_confirmed_at IS NOT NULL) AS manually_paid,
       count(*) FILTER (WHERE reference_code ~ '^ISPAE27-[0-9A-F]{24}$') AS lookup_ready,
       (SELECT count(*) FROM public.payment_orders) AS gateway_orders
FROM public.registrations;`);
