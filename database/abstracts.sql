BEGIN;

CREATE SCHEMA IF NOT EXISTS ispae_2027;
REVOKE ALL ON SCHEMA ispae_2027 FROM PUBLIC;

CREATE TABLE IF NOT EXISTS ispae_2027.abstracts (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code_hash text NOT NULL UNIQUE,
  title text NOT NULL,
  authors text NOT NULL,
  institution text NOT NULL,
  email text NOT NULL,
  body text NOT NULL,
  document bytea CHECK (octet_length(document) <= 2097152),
  format text CHECK (format IN ('pdf', 'docx')),
  status text NOT NULL DEFAULT 'Submitted'
    CHECK (status IN ('Submitted', 'Revision requested', 'Accepted', 'Rejected')),
  feedback text NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((document IS NULL) = (format IS NULL))
);

REVOKE ALL ON ispae_2027.abstracts FROM PUBLIC;
COMMIT;
