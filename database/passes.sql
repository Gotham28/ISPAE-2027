-- One QR pass for each registered person. Apply after db/payments.sql. Sending also needs emails.sql. Safe to rerun.
-- Adds one table. Registrations, payments and the email queue stay as they are. Undo with passes-rollback.sql.
-- The server works without this table: nobody has a pass then.
BEGIN;
SET LOCAL lock_timeout = '5s'; -- Give up rather than hold up registrations.

CREATE SCHEMA IF NOT EXISTS ispae_2027;

CREATE TABLE IF NOT EXISTS ispae_2027.delegate_passes (
  registration_id bigint PRIMARY KEY REFERENCES public.registrations(id) ON DELETE CASCADE,
  -- Random, 128 bits. In the QR on the website, in the email and on the printed ID, so it is never changed.
  code text NOT NULL UNIQUE CHECK (code ~ '^[0-9A-F]{32}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- waiting: not sent. That alone sends nothing: server/pass.ts decides who is emailed. sending: handed over, answer
  -- not known yet. sent: accepted by the provider. failed: refused for good. check: may have been sent, a person decides.
  email_status text NOT NULL DEFAULT 'waiting' CHECK (email_status IN ('waiting', 'sending', 'sent', 'failed', 'check')),
  -- The organisers asked for this email by name or for everyone who had none (npm run email -- pass, catch-up). Empty: only the automatic rule applies.
  email_requested_at timestamptz,
  email_attempts integer NOT NULL DEFAULT 0,
  email_first_attempt_at timestamptz,
  email_next_attempt_at timestamptz NOT NULL DEFAULT now(),
  email_sent_at timestamptz,
  email_resends integer NOT NULL DEFAULT 0,
  email_provider_id text,
  email_error text
);
REVOKE ALL ON ispae_2027.delegate_passes FROM PUBLIC;

COMMIT;
