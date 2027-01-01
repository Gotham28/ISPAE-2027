-- Delegate sign-in and coordinator updates. Apply after db/schema.sql and emails.sql. Safe to rerun.
-- Adds four tables, and the schema if it is missing. No existing table is changed or locked.
-- It works without the abstract tables, so nothing here refers to them. Undo with delegates-rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE SCHEMA IF NOT EXISTS ispae_2027;

-- One row for each sign-in email that was sent, or may have been. The token itself is only in the email.
-- Rows stay for a day, because they also count towards the daily email limit (server/email.ts).
CREATE TABLE IF NOT EXISTS ispae_2027.delegate_links (
  token_hash text PRIMARY KEY,
  email text NOT NULL,
  registered boolean NOT NULL, -- Paid or partly refunded when asked for. All others share a smaller daily limit.
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  used_at timestamptz
);
CREATE INDEX IF NOT EXISTS delegate_links_created ON ispae_2027.delegate_links (created_at);

-- A session only says whose mailbox it is. Registrations and payment are read again on every request.
CREATE TABLE IF NOT EXISTS ispae_2027.delegate_sessions (
  token_hash text PRIMARY KEY,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days'
);
CREATE INDEX IF NOT EXISTS delegate_sessions_expiry ON ispae_2027.delegate_sessions (expires_at);

-- What coordinators tell delegates. Removed posts keep their row and file.
CREATE TABLE IF NOT EXISTS ispae_2027.updates (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id uuid NOT NULL UNIQUE, -- Made by the page, so that a repeated request publishes once.
  label text NOT NULL CHECK (label IN ('Update', 'Promotion')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 150),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
  file bytea CHECK (octet_length(file) BETWEEN 1 AND 2097152),
  format text CHECK (format IN ('pdf', 'jpg', 'png', 'webp')),
  version integer NOT NULL DEFAULT 1,
  published_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  removed_at timestamptz,
  CHECK ((file IS NULL) = (format IS NULL))
);

-- Who did what and when, with the text as it was then. Rows are only ever added.
-- The coordinator is kept by number and name, without a link to the reviewers table: that table may be missing, and
-- abstract-workflow-rollback.sql must still be able to delete its rows.
CREATE TABLE IF NOT EXISTS ispae_2027.update_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  update_id integer NOT NULL REFERENCES ispae_2027.updates(id),
  version integer NOT NULL,
  event text NOT NULL CHECK (event IN ('published', 'edited', 'removed')),
  actor_id integer NOT NULL,
  actor_name text NOT NULL,
  label text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  format text,
  file_sha256 text, -- Tells whether the file changed. An earlier file is not kept.
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (update_id, version)
);

REVOKE ALL ON ispae_2027.delegate_links, ispae_2027.delegate_sessions, ispae_2027.updates, ispae_2027.update_events FROM PUBLIC;
COMMIT;
