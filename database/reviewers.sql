BEGIN;

CREATE TABLE IF NOT EXISTS ispae_2027.reviewers (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  origin text NOT NULL,
  email text NOT NULL,
  invite_hash text UNIQUE,
  invite_until timestamptz,
  credential_id text UNIQUE,
  public_key bytea,
  counter bigint NOT NULL DEFAULT 0,
  UNIQUE (origin, email),
  CHECK ((credential_id IS NULL) = (public_key IS NULL)),
  CHECK ((credential_id IS NULL) = (invite_hash IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS ispae_2027.review_challenges (
  token_hash text PRIMARY KEY,
  origin text NOT NULL,
  challenge text NOT NULL,
  invite_hash text,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '3 minutes'
);

CREATE TABLE IF NOT EXISTS ispae_2027.review_sessions (
  token_hash text PRIMARY KEY,
  reviewer_id integer NOT NULL REFERENCES ispae_2027.reviewers(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 minutes'
);

CREATE INDEX IF NOT EXISTS challenges_expiry ON ispae_2027.review_challenges (expires_at);
CREATE INDEX IF NOT EXISTS sessions_expiry ON ispae_2027.review_sessions (expires_at);
REVOKE ALL ON ispae_2027.reviewers, ispae_2027.review_challenges, ispae_2027.review_sessions FROM PUBLIC;
COMMIT;
