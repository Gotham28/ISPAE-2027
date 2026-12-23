-- Return to the structure of abstracts.sql and reviewers.sql. Close both abstract switches and restore
-- the previous application first.
-- LOST: assignments, the whole history, registration links, oral or e-poster outcomes, and every
-- account added or deactivated since the migration. Export abstracts, abstract_history and reviewers first.
-- Kept: every abstract with its latest text and remarks, and the accounts from before the migration.
-- Running it twice fails without changing anything.
BEGIN;

LOCK TABLE ispae_2027.abstracts, ispae_2027.reviewers IN ACCESS EXCLUSIVE MODE;

DROP TABLE ispae_2027.abstract_history;

ALTER TABLE ispae_2027.abstracts
  DROP CONSTRAINT abstracts_status_check,
  DROP CONSTRAINT abstracts_preferred_format_check,
  DROP CONSTRAINT abstracts_assignee_check;
UPDATE ispae_2027.abstracts SET
  status=CASE status WHEN 'With faculty' THEN 'Submitted' WHEN 'Returned' THEN 'Revision requested'
    WHEN 'Submitted' THEN 'Submitted' ELSE 'Accepted' END,
  body=CASE WHEN category='' THEN body ELSE
    'Category: ' || category || ' | Preferred presentation: ' ||
    CASE preferred_format WHEN 'E-poster' THEN 'Poster' WHEN 'Oral' THEN 'Oral' ELSE 'Oral or poster' END ||
    E'\n\n' || body END;
ALTER TABLE ispae_2027.abstracts
  DROP COLUMN registration_id,
  DROP COLUMN category,
  DROP COLUMN preferred_format,
  DROP COLUMN assignee_id,
  DROP COLUMN assigned_at,
  ADD CONSTRAINT abstracts_status_check
    CHECK (status IN ('Submitted', 'Revision requested', 'Accepted', 'Rejected'));

-- The previous application shows every abstract, with names, to every account. Accounts added for the
-- new roles must not gain that access, and deactivated ones must not return.
DELETE FROM ispae_2027.reviewers WHERE added_at IS NOT NULL OR NOT active;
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
