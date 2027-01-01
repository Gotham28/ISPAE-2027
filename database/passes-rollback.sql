-- Deletes every pass. Registrations, payments and the email queue stay as they are.
-- Only before the first real pass has been sent or printed: a new table gives everyone a new code, so passes already
-- sent stop matching. After that, leave the table: empty PASS_EMAILS_FROM and release the earlier version instead.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TABLE IF EXISTS ispae_2027.delegate_passes;
COMMIT;
