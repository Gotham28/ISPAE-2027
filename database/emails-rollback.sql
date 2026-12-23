-- Removes the email queue and the count of form use. Registrations stay as they are. The
-- sending history and every email still waiting are lost, and lookup stops until emails.sql is applied again. The schema stays, because the abstract tables share it.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TABLE IF EXISTS ispae_2027.form_use;
DROP TABLE IF EXISTS ispae_2027.email_outbox;
COMMIT;
