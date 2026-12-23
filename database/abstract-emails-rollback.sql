-- Return the email queue to the structure of emails.sql. Every registration email row is kept.
-- LOST: the abstract and account emails and their sending history, also those still waiting. Export them first if needed.
-- Works with either server version running. Apply before abstract-workflow-rollback.sql, which refuses to
-- run while the queue still points at the abstract history. Running it twice fails without changing anything.
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP TRIGGER abstract_email_due ON ispae_2027.email_outbox;
DROP FUNCTION ispae_2027.abstract_email_due();
DELETE FROM ispae_2027.email_outbox WHERE kind <> 'registration_received';

ALTER TABLE ispae_2027.email_outbox
  DROP CONSTRAINT email_outbox_kind_check,
  DROP CONSTRAINT email_outbox_status_check,
  DROP CONSTRAINT email_outbox_subject_check,
  DROP COLUMN history_id, -- Takes the index email_outbox_abstract_once with it.
  DROP COLUMN account_event_id, -- And this one email_outbox_account_once.
  DROP COLUMN reviewer_id,
  DROP COLUMN IF EXISTS abstract_id, -- And this one email_outbox_reminder_once.
  DROP COLUMN IF EXISTS remind_on,
  DROP COLUMN due_at,
  DROP COLUMN resends,
  ALTER COLUMN registration_id SET NOT NULL,
  ADD CONSTRAINT email_outbox_kind_check CHECK (kind IN ('registration_received')),
  ADD CONSTRAINT email_outbox_status_check CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'check'));

COMMIT;
