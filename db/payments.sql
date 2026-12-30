-- Apply after db/schema.sql. Never infer settlement from a registration alone.
BEGIN;

ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unverified'
    CHECK (payment_status IN ('unverified', 'pending', 'paid', 'partially_refunded', 'refunded')),
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS manual_payment_confirmed_at timestamptz;

-- Reserve an order locally before contacting Razorpay. Retain the quoted price
-- even if the published tariff changes before the payment is confirmed.
CREATE TABLE IF NOT EXISTS public.payment_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id bigint NOT NULL REFERENCES public.registrations(id),
  mode text NOT NULL CHECK (mode IN ('test', 'live')),
  razorpay_order_id text,
  category text NOT NULL,
  tariff_period text NOT NULL,
  currency text NOT NULL CHECK (currency IN ('INR', 'USD')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  status text NOT NULL DEFAULT 'creating'
    CHECK (status IN ('creating', 'open', 'paid', 'closed', 'creation_failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mode, razorpay_order_id),
  CHECK (status NOT IN ('open', 'paid') OR razorpay_order_id IS NOT NULL)
);

-- A retry can reuse the open order. An interrupted creation must be reconciled
-- before another request can reserve a second order.
CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_one_active
  ON public.payment_orders (registration_id, mode)
  WHERE status IN ('creating', 'open');
CREATE INDEX IF NOT EXISTS payment_orders_registration
  ON public.payment_orders (registration_id, created_at DESC);
ALTER TABLE public.payment_orders
  ADD COLUMN IF NOT EXISTS reconcile_after timestamptz;
CREATE INDEX IF NOT EXISTS payment_orders_reconcile
  ON public.payment_orders (mode, reconcile_after NULLS FIRST, created_at, id)
  WHERE status IN ('open', 'paid');

-- Keep each payment attempt, including failed attempts and any extra captures.
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  razorpay_payment_id text PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.payment_orders(id),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL CHECK (currency IN ('INR', 'USD')),
  status text NOT NULL CHECK (status IN ('created', 'authorized', 'captured', 'failed', 'refunded')),
  method text,
  error_code text,
  captured_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_transactions_order
  ON public.payment_transactions (order_id);

-- Only used when the hosted server is configured to deliver live receipts.
ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS receipt_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS receipt_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS receipt_retry_at timestamptz,
  ADD COLUMN IF NOT EXISTS receipt_first_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS refunded_minor bigint NOT NULL DEFAULT 0
    CHECK (refunded_minor BETWEEN 0 AND amount_minor);

-- Insert the event ID and apply its effects in the same transaction.
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  mode text NOT NULL CHECK (mode IN ('test', 'live')),
  event_id text NOT NULL,
  event_type text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (mode, event_id)
);

CREATE TABLE IF NOT EXISTS public.payment_refunds (
  razorpay_refund_id text PRIMARY KEY,
  razorpay_payment_id text NOT NULL REFERENCES public.payment_transactions(razorpay_payment_id),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  status text NOT NULL CHECK (status IN ('pending', 'processed', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_refunds_payment
  ON public.payment_refunds (razorpay_payment_id);

-- Recover the totals retained by earlier versions. API-only partial refunds
-- without signed refund rows are recovered by reconciliation.
WITH recorded AS (
  SELECT p.razorpay_payment_id, greatest(p.refunded_minor,
    CASE WHEN p.status='refunded' THEN p.amount_minor ELSE 0 END,
    coalesce(sum(f.amount_minor) FILTER (WHERE f.status='processed'), 0)) AS total
  FROM public.payment_transactions p
  LEFT JOIN public.payment_refunds f USING (razorpay_payment_id)
  GROUP BY p.razorpay_payment_id
)
UPDATE public.payment_transactions p SET refunded_minor=recorded.total
FROM recorded WHERE p.razorpay_payment_id=recorded.razorpay_payment_id AND p.refunded_minor < recorded.total;

CREATE TABLE IF NOT EXISTS public.payment_access_sync (
  registration_id bigint PRIMARY KEY REFERENCES public.registrations(id),
  retry_at timestamptz NOT NULL DEFAULT now()
);

-- The certificate from the Head of Department, uploaded by a trainee with the registration. It names a person:
-- only holders of the organiser key can open it. Deleted together with its registration.
CREATE TABLE IF NOT EXISTS public.registration_certificates (
  registration_id bigint PRIMARY KEY REFERENCES public.registrations(id) ON DELETE CASCADE,
  document bytea NOT NULL CHECK (octet_length(document) BETWEEN 1 AND 2097152),
  format text NOT NULL CHECK (format IN ('pdf', 'jpg', 'png')),
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.registration_certificates FROM PUBLIC;

REVOKE ALL ON public.payment_orders, public.payment_transactions,
  public.payment_webhook_events, public.payment_refunds, public.payment_access_sync FROM PUBLIC;

COMMIT;
