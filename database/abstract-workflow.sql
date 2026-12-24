-- Abstract workflow: coordinators, faculty, assignment, decisions and history.
-- Apply after db/schema.sql, abstracts.sql and reviewers.sql. Safe to rerun. Also upgrades a database that has the
-- first version of this file, from before open submission.
-- Undo with abstract-workflow-rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s'; -- The link to registrations locks that table. Give up rather than hold up registrations.

LOCK TABLE ispae_2027.abstracts, ispae_2027.reviewers IN ACCESS EXCLUSIVE MODE;

-- An old "Accepted" does not say oral or e-poster. A person must decide. An old "Rejected" keeps its meaning.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM ispae_2027.abstracts WHERE status='Accepted') THEN
    RAISE EXCEPTION 'Old accepted abstracts found. Nothing was changed. Decide their new status first.';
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
  -- The presenter's registration, which may be a co-author's. Empty: not registered. Whether it is paid is never stored here.
  ADD COLUMN IF NOT EXISTS registration_id bigint REFERENCES public.registrations(id),
  ADD COLUMN IF NOT EXISTS present_by timestamptz, -- Later last moment for the presenter of this abstract. Empty: the date for everyone.
  ADD COLUMN IF NOT EXISTS presenter_invite_hash text,
  ADD COLUMN IF NOT EXISTS presenter_invite_version integer,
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
    CHECK (status IN ('Submitted', 'With faculty', 'Returned', 'Accepted (oral)', 'Accepted (e-poster)', 'Rejected', 'Withdrawn')),
  ADD CONSTRAINT abstracts_preferred_format_check
    CHECK (preferred_format IN ('', 'Oral or e-poster', 'Oral', 'E-poster')),
  -- A returned or rejected abstract from before this file has no faculty member. A withdrawn one keeps whom it had, for restoring.
  ADD CONSTRAINT abstracts_assignee_check CHECK (
    CASE WHEN status='Submitted' THEN assignee_id IS NULL WHEN status IN ('Returned', 'Rejected', 'Withdrawn') THEN true ELSE assignee_id IS NOT NULL END);
CREATE INDEX IF NOT EXISTS abstracts_assignee ON ispae_2027.abstracts (assignee_id);
CREATE UNIQUE INDEX IF NOT EXISTS abstracts_presenter_invite ON ispae_2027.abstracts (presenter_invite_hash)
  WHERE presenter_invite_hash IS NOT NULL;

-- One row for every version of every abstract. Rows are only ever added.
CREATE TABLE IF NOT EXISTS ispae_2027.abstract_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  abstract_id integer NOT NULL REFERENCES ispae_2027.abstracts(id),
  version integer NOT NULL,
  event text NOT NULL,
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
ALTER TABLE ispae_2027.abstract_history
  ADD COLUMN IF NOT EXISTS registration_id bigint REFERENCES public.registrations(id), -- The presenter's, at that version.
  DROP CONSTRAINT IF EXISTS abstract_history_event_check,
  ADD CONSTRAINT abstract_history_event_check CHECK (event IN ('imported', 'submitted', 'resubmitted', 'assigned', 'reassigned',
    'returned', 'accepted', 'rejected', 'handed back', 'reopened', 'presenter', 'extended', 'withdrawn', 'restored'));

INSERT INTO ispae_2027.abstract_history
  (abstract_id, version, event, status, note, title, authors, institution, body, category, preferred_format, document, format, created_at)
SELECT id, version, 'imported', status, feedback, title, authors, institution, body, category, preferred_format, document, format, updated_at
FROM ispae_2027.abstracts a
WHERE NOT EXISTS (SELECT 1 FROM ispae_2027.abstract_history h WHERE h.abstract_id=a.id);

-- Who was invited, set up a passkey or was deactivated, and by whom. Rows are only ever added.
CREATE TABLE IF NOT EXISTS ispae_2027.account_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reviewer_id integer NOT NULL REFERENCES ispae_2027.reviewers(id),
  event text NOT NULL CHECK (event IN ('invited', 'enrolled', 'deactivated')),
  actor_id integer REFERENCES ispae_2027.reviewers(id), -- Empty: the organiser's command line.
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Registrations with a confirmed payment. Anyone may submit an abstract; the presenter of an accepted one must be listed
-- here. The future payment work adds a row when a payment is confirmed and removes it if the payment is returned.
-- Until then the table is empty.
CREATE TABLE IF NOT EXISTS ispae_2027.paid_registrations (
  registration_id bigint PRIMARY KEY REFERENCES public.registrations(id),
  paid_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL CHECK (source <> '') -- Where the confirmation came from.
);

REVOKE ALL ON ispae_2027.abstract_history, ispae_2027.account_events, ispae_2027.paid_registrations FROM PUBLIC;
COMMIT;
