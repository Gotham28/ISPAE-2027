-- Return to the structure of abstracts.sql and reviewers.sql. Close both abstract switches and restore
-- the previous application first.
-- LOST: assignments, the whole history, the account log, presenter links, extended dates, withdrawals (they become
-- "Rejected"), oral or e-poster outcomes, the list of paid registrations (the payments themselves are not here), and
-- every account added, invited, deactivated, given a passkey, given an abstract or used for a change since the migration.
-- Export abstracts, abstract_history, account_events, paid_registrations and reviewers first.
-- Kept: every abstract with its latest text and remarks, and accounts from before the migration that were never used in it.
-- Apply abstract-emails-rollback.sql first if abstract-emails.sql was applied.
-- Both kinds of acceptance become "Accepted", and abstract-workflow.sql stops at those. To migrate again, first take
-- each outcome from the exported history, set those rows to "Submitted" and let faculty record the decision again.
-- Also undoes the first version of abstract-workflow.sql. Running it twice fails without changing anything.
BEGIN;
SET LOCAL lock_timeout = '5s';

LOCK TABLE ispae_2027.abstracts, ispae_2027.reviewers IN ACCESS EXCLUSIVE MODE;

-- The previous application shows every abstract, with names, to every account. Nobody who worked under the
-- new rules may gain that access, and deactivated accounts must not return.
CREATE TEMP TABLE leaving ON COMMIT DROP AS
  SELECT id FROM ispae_2027.reviewers WHERE added_at IS NOT NULL OR NOT active
  UNION SELECT assignee_id FROM ispae_2027.abstracts
  UNION SELECT assignee_id FROM ispae_2027.abstract_history
  UNION SELECT actor_id FROM ispae_2027.abstract_history
  UNION SELECT actor_id FROM ispae_2027.account_events WHERE event <> 'enrolled'
  UNION SELECT reviewer_id FROM ispae_2027.account_events;

DROP TABLE ispae_2027.abstract_history, ispae_2027.account_events, ispae_2027.paid_registrations;

ALTER TABLE ispae_2027.abstracts
  DROP CONSTRAINT abstracts_status_check,
  DROP CONSTRAINT abstracts_preferred_format_check,
  DROP CONSTRAINT abstracts_assignee_check;
UPDATE ispae_2027.abstracts SET
  status=CASE status WHEN 'With faculty' THEN 'Submitted' WHEN 'Returned' THEN 'Revision requested'
    WHEN 'Submitted' THEN 'Submitted' WHEN 'Rejected' THEN 'Rejected' WHEN 'Withdrawn' THEN 'Rejected' ELSE 'Accepted' END,
  body=CASE WHEN category='' THEN body ELSE
    'Category: ' || category || ' | Preferred presentation: ' ||
    CASE preferred_format WHEN 'E-poster' THEN 'Poster' WHEN 'Oral' THEN 'Oral' ELSE 'Oral or poster' END ||
    E'\n\n' || body END;
ALTER TABLE ispae_2027.abstracts
  DROP COLUMN registration_id,
  DROP COLUMN IF EXISTS present_by,
  DROP COLUMN IF EXISTS presenter_invite_hash,
  DROP COLUMN IF EXISTS presenter_invite_version,
  DROP COLUMN category,
  DROP COLUMN preferred_format,
  DROP COLUMN assignee_id,
  DROP COLUMN assigned_at,
  ADD CONSTRAINT abstracts_status_check
    CHECK (status IN ('Submitted', 'Revision requested', 'Accepted', 'Rejected'));

DELETE FROM ispae_2027.reviewers WHERE id IN (SELECT id FROM leaving);
DELETE FROM ispae_2027.review_sessions;
ALTER TABLE ispae_2027.reviewers
  DROP CONSTRAINT reviewers_role_check,
  DROP CONSTRAINT reviewers_access_check,
  DROP COLUMN name,
  DROP COLUMN role,
  DROP COLUMN active,
  DROP COLUMN added_at,
  ADD CONSTRAINT reviewers_check1 CHECK ((credential_id IS NULL) = (invite_hash IS NOT NULL));

COMMIT;
