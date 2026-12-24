-- Lets the email queue hold emails about abstracts and faculty accounts too. Apply after emails.sql and abstract-workflow.sql.
-- Safe to rerun, also over the first version of this file, from before presenter reminders. Existing emails stay as they
-- are. Undo with abstract-emails-rollback.sql.
--
-- Safe with the server version from before abstract emails, also while abstract emails are waiting:
-- that version takes the oldest row with next_attempt_at in the past and expects a registration.
-- A row of the new kinds therefore never has a next_attempt_at in the past. The trigger moves the time to due_at.
BEGIN;
SET LOCAL lock_timeout = '5s'; -- Give up rather than hold up registrations.

ALTER TABLE ispae_2027.email_outbox
  ALTER COLUMN registration_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS history_id bigint REFERENCES ispae_2027.abstract_history(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS account_event_id bigint REFERENCES ispae_2027.account_events(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS reviewer_id integer REFERENCES ispae_2027.reviewers(id), -- Empty: the author.
  -- Only for a reminder, which belongs to a date and not to a step in the history.
  ADD COLUMN IF NOT EXISTS abstract_id integer REFERENCES ispae_2027.abstracts(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS remind_on date,
  ADD COLUMN IF NOT EXISTS due_at timestamptz,
  ADD COLUMN IF NOT EXISTS resends integer NOT NULL DEFAULT 0;

ALTER TABLE ispae_2027.email_outbox
  DROP CONSTRAINT IF EXISTS email_outbox_kind_check,
  DROP CONSTRAINT IF EXISTS email_outbox_status_check,
  DROP CONSTRAINT IF EXISTS email_outbox_subject_check;
ALTER TABLE ispae_2027.email_outbox
  ADD CONSTRAINT email_outbox_kind_check
    CHECK (kind IN ('registration_received', 'abstract_author', 'abstract_faculty', 'abstract_coordinator',
      'abstract_reminder', 'account_invited', 'account_enrolled')),
  -- dropped: out of date before it was sent, such as an assignment that has since moved to someone else.
  ADD CONSTRAINT email_outbox_status_check
    CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'check', 'dropped')),
  ADD CONSTRAINT email_outbox_subject_check CHECK (
    CASE WHEN kind='registration_received'
      THEN registration_id IS NOT NULL AND history_id IS NULL AND account_event_id IS NULL AND reviewer_id IS NULL
      ELSE registration_id IS NULL AND due_at IS NOT NULL AND next_attempt_at='infinity'
        AND (reviewer_id IS NULL) = (kind IN ('abstract_author', 'abstract_reminder'))
        AND (history_id IS NULL) = (kind='abstract_reminder' OR kind LIKE 'account%')
        AND (account_event_id IS NULL) = (kind LIKE 'abstract%') END
    AND (abstract_id IS NOT NULL) = (kind='abstract_reminder') AND (remind_on IS NOT NULL) = (kind='abstract_reminder'));

-- One email for each event and person.
CREATE UNIQUE INDEX IF NOT EXISTS email_outbox_abstract_once
  ON ispae_2027.email_outbox (history_id, coalesce(reviewer_id, 0)) WHERE history_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS email_outbox_account_once
  ON ispae_2027.email_outbox (account_event_id) WHERE account_event_id IS NOT NULL;
-- One reminder for each abstract and date.
CREATE UNIQUE INDEX IF NOT EXISTS email_outbox_reminder_once
  ON ispae_2027.email_outbox (abstract_id, remind_on) WHERE abstract_id IS NOT NULL;

CREATE OR REPLACE FUNCTION ispae_2027.abstract_email_due() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.next_attempt_at <> 'infinity' THEN
    NEW.due_at := NEW.next_attempt_at;
    NEW.next_attempt_at := 'infinity';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS abstract_email_due ON ispae_2027.email_outbox;
CREATE TRIGGER abstract_email_due BEFORE INSERT OR UPDATE ON ispae_2027.email_outbox
  FOR EACH ROW WHEN (NEW.kind <> 'registration_received') EXECUTE FUNCTION ispae_2027.abstract_email_due();

COMMIT;
