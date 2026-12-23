-- Abstract workflow: coordinators, faculty, assignment, decisions and history.
-- Apply after db/schema.sql, abstracts.sql and reviewers.sql. Safe to rerun.
-- Undo with abstract-workflow-rollback.sql.
BEGIN;

LOCK TABLE ispae_2027.abstracts, ispae_2027.reviewers IN ACCESS EXCLUSIVE MODE;

-- An old "Accepted" does not say oral or e-poster, and "Rejected" no longer exists. A person must decide.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM ispae_2027.abstracts WHERE status IN ('Accepted', 'Rejected')) THEN
    RAISE EXCEPTION 'Old accepted or rejected abstracts found. Nothing was changed. Decide their new status first.';
  END IF;
END $$;

-- People. Accounts that existed before this file keep added_at empty and get the lesser role.
ALTER TABLE ispae_2027.reviewers
  ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'faculty',
  ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS added_at timestamptz;
ALTER TABLE ispae_2027.reviewers ALTER COLUMN added_at SET DEFAULT now();
ALTER TABLE ispae_2027.reviewers
  DROP CONSTRAINT IF EXISTS reviewers_role_check,
  DROP CONSTRAINT IF EXISTS reviewers_check1,
  DROP CONSTRAINT IF EXISTS reviewers_access_check;
ALTER TABLE ispae_2027.reviewers
  ADD CONSTRAINT reviewers_role_check CHECK (role IN ('coordinator', 'faculty')),
  -- Active: a passkey or an open invitation. Deactivated: neither.
  ADD CONSTRAINT reviewers_access_check CHECK (
    CASE WHEN active THEN (credential_id IS NULL) = (invite_hash IS NOT NULL)
    ELSE credential_id IS NULL AND invite_hash IS NULL END);

-- Abstracts.
ALTER TABLE ispae_2027.abstracts
  ADD COLUMN IF NOT EXISTS registration_id bigint REFERENCES public.registrations(id),
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS preferred_format text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS assignee_id integer REFERENCES ispae_2027.reviewers(id),
  ADD COLUMN IF NOT EXISTS assigned_at timestamptz;
ALTER TABLE ispae_2027.abstracts
  DROP CONSTRAINT IF EXISTS abstracts_status_check,
  DROP CONSTRAINT IF EXISTS abstracts_preferred_format_check,
  DROP CONSTRAINT IF EXISTS abstracts_assignee_check;

UPDATE ispae_2027.abstracts SET status='Returned' WHERE status='Revision requested';

-- Category and preferred format used to be the first line of the text.
UPDATE ispae_2027.abstracts a
SET category=m.part[1],
    preferred_format=CASE m.part[2] WHEN 'Poster' THEN 'E-poster' WHEN 'Oral or poster' THEN 'Oral or e-poster' ELSE 'Oral' END,
    body=regexp_replace(a.body, '^Category: [^|\n]+ \| Preferred presentation: (?:Oral or poster|Oral|Poster)\n\n', '')
FROM (
  SELECT id, regexp_match(body, '^Category: ([^|\n]+) \| Preferred presentation: (Oral or poster|Oral|Poster)\n\n') AS part
  FROM ispae_2027.abstracts WHERE category=''
) m
WHERE m.id=a.id AND m.part IS NOT NULL;

ALTER TABLE ispae_2027.abstracts
  ADD CONSTRAINT abstracts_status_check
    CHECK (status IN ('Submitted', 'With faculty', 'Returned', 'Accepted (oral)', 'Accepted (e-poster)')),
  ADD CONSTRAINT abstracts_preferred_format_check
    CHECK (preferred_format IN ('', 'Oral or e-poster', 'Oral', 'E-poster')),
  -- A returned abstract from before this file has no faculty member.
  ADD CONSTRAINT abstracts_assignee_check CHECK (
    CASE status WHEN 'Submitted' THEN assignee_id IS NULL WHEN 'Returned' THEN true ELSE assignee_id IS NOT NULL END);
CREATE INDEX IF NOT EXISTS abstracts_assignee ON ispae_2027.abstracts (assignee_id);

-- One row for every version of every abstract. Rows are only ever added.
CREATE TABLE IF NOT EXISTS ispae_2027.abstract_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  abstract_id integer NOT NULL REFERENCES ispae_2027.abstracts(id),
  version integer NOT NULL,
  event text NOT NULL CHECK (event IN ('imported', 'submitted', 'resubmitted', 'assigned', 'reassigned',
    'returned', 'accepted', 'handed back', 'reopened')),
  status text NOT NULL,
  actor_id integer REFERENCES ispae_2027.reviewers(id), -- Empty: the author.
  assignee_id integer REFERENCES ispae_2027.reviewers(id),
  note text NOT NULL DEFAULT '',
  -- What the author sent. Filled for imported, submitted and resubmitted.
  title text, authors text, institution text, body text, category text, preferred_format text,
  document bytea, format text, -- Only when a new attachment came with this version.
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (abstract_id, version)
);

INSERT INTO ispae_2027.abstract_history
  (abstract_id, version, event, status, note, title, authors, institution, body, category, preferred_format, document, format, created_at)
SELECT id, version, 'imported', status, feedback, title, authors, institution, body, category, preferred_format, document, format, updated_at
FROM ispae_2027.abstracts a
WHERE NOT EXISTS (SELECT 1 FROM ispae_2027.abstract_history h WHERE h.abstract_id=a.id);

REVOKE ALL ON ispae_2027.abstract_history FROM PUBLIC;
COMMIT;
