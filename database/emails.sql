-- Queue for automatic conference emails, and a count of form use that limits misuse. Safe to rerun.
-- Adds two tables, and the schema if it is missing. Existing rows and columns stay as they are.
-- The queue holds no address or message text: both are read from the registration when an email is sent.
BEGIN;
SET LOCAL lock_timeout = '5s'; -- Give up rather than hold up registrations.

CREATE SCHEMA IF NOT EXISTS ispae_2027;

CREATE TABLE IF NOT EXISTS ispae_2027.email_outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('registration_received')),
  registration_id bigint NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  -- queued: to be sent. sending: handed over, answer not known yet. sent: accepted by the provider.
  -- failed: refused for good. check: may or may not have been sent, so a person decides.
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'check')),
  attempts integer NOT NULL DEFAULT 0,
  first_attempt_at timestamptz,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  provider_id text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  UNIQUE (kind, registration_id)
);

CREATE INDEX IF NOT EXISTS email_outbox_due ON ispae_2027.email_outbox (next_attempt_at)
  WHERE status IN ('queued', 'sending');
REVOKE ALL ON ispae_2027.email_outbox FROM PUBLIC;

-- Registrations and lookups per hour, by connection or email address. `client` is a keyed hash. Rows are deleted after about a day.
CREATE TABLE IF NOT EXISTS ispae_2027.form_use (
  client text NOT NULL,
  hour timestamptz NOT NULL,
  uses integer NOT NULL DEFAULT 1,
  PRIMARY KEY (client, hour)
);
REVOKE ALL ON ispae_2027.form_use FROM PUBLIC;

COMMIT;
