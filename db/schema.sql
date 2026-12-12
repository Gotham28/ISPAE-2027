-- ISPAE 2027 Biennial Meeting — Delegate Registration Schema (Lakebase Postgres on Neon)

CREATE TABLE IF NOT EXISTS registrations (
  id              BIGSERIAL PRIMARY KEY,
  reference_code  TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  email           TEXT NOT NULL,
  contact_no      TEXT NOT NULL,
  designation     TEXT NOT NULL,
  institution     TEXT NOT NULL,
  state_city      TEXT NOT NULL,
  other_specify   TEXT,
  category        TEXT NOT NULL,
  is_member       BOOLEAN NOT NULL DEFAULT FALSE,
  membership_no   TEXT,
  dietary         TEXT NOT NULL CHECK (dietary IN ('Veg', 'Non Veg')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_registrations_email ON registrations (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_registrations_created_at ON registrations (created_at DESC);
