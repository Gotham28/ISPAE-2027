-- Roll back the presenter link schema after disabling link issuance and restoring a compatible release.
-- Outstanding links are invalidated. Existing presenter registrations, history and payments are retained.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE ispae_2027.abstracts
  DROP COLUMN IF EXISTS presenter_invite_hash,
  DROP COLUMN IF EXISTS presenter_invite_version;

COMMIT;
