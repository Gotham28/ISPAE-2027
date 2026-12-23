import { createHash, randomBytes } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { RequestError, type Staff } from '../database/reviewerAuth.js';
import type {
  AbstractEvent, CoordinatorAbstract, CoordinatorRow, Decision, FacultyAbstract, FacultyMember, FacultyRow, HistoryEntry,
  Role, Status, Submission,
} from '../src/data/abstracts.js';

// ---------- What each person may read ----------

const authorColumns = `id, title, authors, institution, email, category, preferred_format, body, status, feedback,
  format, version, updated_at`;
// Blinding: never add author, institution, email or attachment details to these two lists.
const facultyRow = 'a.id, a.title, a.category, a.preferred_format, a.status, a.version, a.assigned_at, a.updated_at';
const facultyAbstract = facultyRow + ', a.body, a.feedback';
const coordinatorRow = `a.id, a.title, a.authors, a.institution, a.email, a.category, a.preferred_format, a.status,
  a.format, a.version, a.updated_at, a.assignee_id, a.assigned_at,
  coalesce(nullif(f.name, ''), f.email) AS assignee_name, f.active AND f.role='faculty' AS assignee_active`;

// ---------- Saving changes ----------

async function transaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => { broken = true; });
    throw error;
  } finally {
    client.release(broken);
  }
}

interface Recorded {
  abstractId: number;
  event: AbstractEvent;
  /** Null: the author. */
  actorId: number | null;
  note?: string;
  /** The author sent this version, so keep its text. */
  content?: boolean;
  newDocument?: boolean;
}

/**
 * Every submission, assignment and decision passes through here, inside the transaction that saves it.
 * Round 3 queues the emails for `event` here, on the same client.
 */
async function recordEvent(client: PoolClient, { abstractId, event, actorId, note = '', content = false, newDocument = false }: Recorded) {
  await client.query(`
    INSERT INTO ispae_2027.abstract_history (abstract_id, version, event, status, actor_id, assignee_id, note,
      title, authors, institution, body, category, preferred_format, document, format)
    SELECT id, version, $2, status, $3, assignee_id, $4,
      CASE WHEN $5 THEN title END, CASE WHEN $5 THEN authors END, CASE WHEN $5 THEN institution END,
      CASE WHEN $5 THEN body END, CASE WHEN $5 THEN category END, CASE WHEN $5 THEN preferred_format END,
      CASE WHEN $6 THEN document END, CASE WHEN $6 THEN format END
    FROM ispae_2027.abstracts WHERE id=$1`,
    [abstractId, event, actorId, note, content, newDocument]);
}

// ---------- Author ----------

export interface AbstractContent {
  title: string;
  authors: string;
  institution: string;
  category: string;
  preferredFormat: string;
  body: string;
  document: Buffer | null;
  format: string | null;
}

/**
 * Who may submit: anyone holding a registration reference together with its registered email.
 * The only place this is decided. A payment condition would go into this query.
 */
async function eligibleRegistration(client: PoolClient, reference: string, email: string) {
  const result = await client.query<{ id: string; email: string }>(
    'SELECT id, email FROM public.registrations WHERE reference_code=$1 AND lower(email)=$2',
    [reference.toUpperCase(), email.toLowerCase()]);
  if (!result.rowCount) {
    throw new RequestError('No registration matches this reference and email. Use both exactly as in your registration.', 403);
  }
  return result.rows[0];
}

export function submitAbstract(pool: Pool, codeHash: string, reference: string, email: string, content: AbstractContent) {
  return transaction(pool, async client => {
    const registration = await eligibleRegistration(client, reference, email);
    const values = [
      codeHash, registration.id, content.title, content.authors, content.institution, registration.email,
      content.category, content.preferredFormat, content.body, content.document, content.format,
    ];
    const inserted = await client.query<Submission>(`
      INSERT INTO ispae_2027.abstracts (code_hash, registration_id, title, authors, institution, email, category,
        preferred_format, body, document, format)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT (code_hash) DO NOTHING RETURNING ${authorColumns}`, values);
    if (inserted.rowCount) {
      const saved = inserted.rows[0];
      await recordEvent(client, {
        abstractId: saved.id, event: 'submitted', actorId: null, content: true, newDocument: Boolean(content.document),
      });
      return saved;
    }
    // A retry with the same tracking code and content returns the previous receipt.
    const existing = await client.query<Submission>(`
      SELECT ${authorColumns} FROM ispae_2027.abstracts WHERE code_hash=$1 AND registration_id=$2 AND title=$3
      AND authors=$4 AND institution=$5 AND email=$6 AND category=$7 AND preferred_format=$8 AND body=$9
      AND document IS NOT DISTINCT FROM $10 AND format IS NOT DISTINCT FROM $11`, values);
    if (!existing.rowCount) throw new RequestError('This code already has a submission. Check its status.', 409);
    return existing.rows[0];
  });
}

/** Back to the same faculty member, or to the coordinators if that person is no longer active. */
export function reviseAbstract(pool: Pool, codeHash: string, version: number, content: AbstractContent) {
  return transaction(pool, async client => {
    const result = await client.query<Submission>(`
      UPDATE ispae_2027.abstracts a
      SET title=$3, authors=$4, institution=$5, category=$6, preferred_format=$7, body=$8,
          document=coalesce($9, a.document), format=coalesce($10, a.format),
          status=CASE WHEN same.id IS NULL THEN 'Submitted' ELSE 'With faculty' END,
          assignee_id=same.id, assigned_at=CASE WHEN same.id IS NULL THEN NULL ELSE now() END,
          version=a.version+1, updated_at=now()
      FROM ispae_2027.abstracts current
      LEFT JOIN ispae_2027.reviewers same ON same.id=current.assignee_id AND same.active AND same.role='faculty'
      WHERE current.id=a.id AND a.code_hash=$1 AND a.version=$2 AND a.status='Returned'
      RETURNING ${authorColumns.split(',').map(name => 'a.' + name.trim()).join(', ')}`,
      [codeHash, version, content.title, content.authors, content.institution, content.category,
        content.preferredFormat, content.body, content.document, content.format]);
    if (!result.rowCount) throw new RequestError('Check the latest status before revising.', 409);
    const saved = result.rows[0];
    await recordEvent(client, {
      abstractId: saved.id, event: 'resubmitted', actorId: null, content: true, newDocument: Boolean(content.document),
    });
    return saved;
  });
}

export async function abstractByCode(pool: Pool, codeHash: string) {
  const result = await pool.query<Submission>(
    `SELECT ${authorColumns} FROM ispae_2027.abstracts WHERE code_hash=$1`, [codeHash]);
  if (!result.rowCount) throw new RequestError('No submission found for this tracking code.', 404);
  return result.rows[0];
}

// ---------- Staff: the only allowed status changes ----------

interface Step {
  role: Role;
  from: readonly Status[];
  /** Missing: the status is the decision itself. */
  to?: Status;
  /** Who has the abstract afterwards. */
  assignee: 'chosen' | 'same' | 'nobody';
}
const steps = {
  assign: { role: 'coordinator', from: ['Submitted'], to: 'With faculty', assignee: 'chosen' },
  reassign: { role: 'coordinator', from: ['With faculty'], to: 'With faculty', assignee: 'chosen' },
  reopen: { role: 'coordinator', from: ['Accepted (oral)', 'Accepted (e-poster)'], to: 'With faculty', assignee: 'same' },
  decide: { role: 'faculty', from: ['With faculty'], assignee: 'same' },
  handBack: { role: 'faculty', from: ['With faculty'], to: 'Submitted', assignee: 'nobody' },
} as const satisfies Record<string, Step>;

interface Change {
  id: number;
  version: number;
  event: AbstractEvent;
  to?: Decision;
  facultyId?: number;
  note?: string;
  /** New remarks for the author. Missing: keep the present ones. */
  feedback?: string;
}

/**
 * One statement checks version, status, assignee and both people's active roles, so whoever is
 * second gets 409. The share locks make a deactivation wait, or make this change see it.
 */
async function change(pool: Pool, staff: Staff, name: keyof typeof steps, { id, version, event, to, facultyId, note, feedback }: Change) {
  const step: Step = steps[name];
  return transaction(pool, async client => {
    const result = await client.query<{ id: number; version: number; status: Status }>(`
      WITH actor AS (
        SELECT id, origin FROM ispae_2027.reviewers WHERE id=$1 AND active AND role=$2 FOR SHARE
      ), chosen AS (
        SELECT id, origin FROM ispae_2027.reviewers WHERE id=$3 AND active AND role='faculty' FOR SHARE
      )
      UPDATE ispae_2027.abstracts a
      SET status=$4, feedback=coalesce($5, a.feedback), version=a.version+1, updated_at=now(),
          assignee_id=CASE $6 WHEN 'chosen' THEN (SELECT id FROM chosen) WHEN 'same' THEN a.assignee_id END,
          assigned_at=CASE WHEN $6='nobody' THEN NULL WHEN $4='With faculty' THEN now() ELSE a.assigned_at END
      FROM actor
      WHERE a.id=$7 AND a.version=$8 AND a.status=ANY($9)
        AND ($2='coordinator' OR a.assignee_id=actor.id)
        AND ($6<>'chosen' OR EXISTS (
          SELECT 1 FROM chosen WHERE chosen.origin=actor.origin AND chosen.id IS DISTINCT FROM a.assignee_id))
      RETURNING a.id, a.version, a.status`,
      [staff.id, step.role, facultyId ?? null, step.to ?? to, feedback ?? null, step.assignee, id, version, step.from]);
    if (!result.rowCount) throw new RequestError('This abstract has changed or is no longer yours to change. Refresh the list.', 409);
    await recordEvent(client, { abstractId: id, event, actorId: staff.id, note });
    return result.rows[0];
  });
}

export const assignAbstract = (pool: Pool, staff: Staff, id: number, version: number, facultyId: number, reassign: boolean) =>
  change(pool, staff, reassign ? 'reassign' : 'assign', { id, version, facultyId, event: reassign ? 'reassigned' : 'assigned' });

export const reopenAbstract = (pool: Pool, staff: Staff, id: number, version: number, reason: string) =>
  change(pool, staff, 'reopen', { id, version, note: reason, feedback: '', event: 'reopened' });

export const decideAbstract = (pool: Pool, staff: Staff, id: number, version: number, decision: Decision, feedback: string) =>
  change(pool, staff, 'decide', {
    id, version, to: decision, note: feedback, feedback, event: decision === 'Returned' ? 'returned' : 'accepted',
  });

/** "Cannot review". The reason is for the coordinators only. */
export const handBackAbstract = (pool: Pool, staff: Staff, id: number, version: number, reason: string) =>
  change(pool, staff, 'handBack', { id, version, note: reason, event: 'handed back' });

// ---------- Faculty reading ----------

export async function facultyList(pool: Pool, staff: Staff) {
  const result = await pool.query<FacultyRow>(`
    SELECT ${facultyRow} FROM ispae_2027.abstracts a JOIN ispae_2027.reviewers me ON me.id=a.assignee_id
    WHERE me.id=$1 AND me.active AND me.role='faculty' ORDER BY a.assigned_at, a.id`, [staff.id]);
  return result.rows;
}

export async function facultyOpen(pool: Pool, staff: Staff, id: number) {
  const result = await pool.query<FacultyAbstract>(`
    SELECT ${facultyAbstract} FROM ispae_2027.abstracts a JOIN ispae_2027.reviewers me ON me.id=a.assignee_id
    WHERE a.id=$2 AND me.id=$1 AND me.active AND me.role='faculty'`, [staff.id, id]);
  if (!result.rowCount) throw new RequestError('This abstract is not assigned to you. Refresh the list.', 404);
  return result.rows[0];
}

// ---------- Coordinator reading ----------

export async function coordinatorList(pool: Pool) {
  const result = await pool.query<CoordinatorRow>(`
    SELECT ${coordinatorRow} FROM ispae_2027.abstracts a LEFT JOIN ispae_2027.reviewers f ON f.id=a.assignee_id
    ORDER BY a.updated_at DESC, a.id DESC`);
  return result.rows;
}

export async function coordinatorOpen(pool: Pool, id: number): Promise<CoordinatorAbstract> {
  const result = await pool.query<CoordinatorRow & { body: string; feedback: string }>(`
    SELECT ${coordinatorRow}, a.body, a.feedback
    FROM ispae_2027.abstracts a LEFT JOIN ispae_2027.reviewers f ON f.id=a.assignee_id WHERE a.id=$1`, [id]);
  if (!result.rowCount) throw new RequestError('Abstract not found. Refresh the list.', 404);
  const history = await pool.query<HistoryEntry>(`
    SELECT h.version, h.event, h.status, coalesce(nullif(p.name, ''), p.email) AS actor,
      coalesce(nullif(f.name, ''), f.email) AS assignee, h.note, h.title, h.authors, h.institution, h.body,
      h.category, h.preferred_format, h.format, h.created_at
    FROM ispae_2027.abstract_history h
    LEFT JOIN ispae_2027.reviewers p ON p.id=h.actor_id LEFT JOIN ispae_2027.reviewers f ON f.id=h.assignee_id
    WHERE h.abstract_id=$1 ORDER BY h.version DESC`, [id]);
  return { ...result.rows[0], history: history.rows };
}

/** The attachment sent with `sentWith`, or the present one. Never for faculty: it can name the authors. */
export async function abstractDocument(pool: Pool, staff: Staff, id: number, version: number, sentWith?: number) {
  const result = await pool.query<{ document: Buffer }>(`
    SELECT CASE WHEN $4::integer IS NULL THEN a.document ELSE h.document END AS document
    FROM ispae_2027.reviewers me, ispae_2027.abstracts a
    LEFT JOIN ispae_2027.abstract_history h ON h.abstract_id=a.id AND h.version=$4
    WHERE me.id=$1 AND me.active AND me.role='coordinator' AND a.id=$2 AND a.version=$3`,
    [staff.id, id, version, sentWith ?? null]);
  if (!result.rows[0]?.document) throw new RequestError('Refresh the list to get the current document.', 409);
  return { document: result.rows[0].document.toString('base64') };
}

// ---------- Coordinators manage faculty ----------

export async function facultyMembers(pool: Pool, staff: Staff) {
  const result = await pool.query<FacultyMember>(`
    SELECT r.id, r.name, r.email, r.active, r.credential_id IS NOT NULL AS enrolled, r.invite_until,
      count(a.id) FILTER (WHERE a.status='With faculty')::integer AS open
    FROM ispae_2027.reviewers r LEFT JOIN ispae_2027.abstracts a ON a.assignee_id=r.id
    WHERE r.origin=$1 AND r.role='faculty' GROUP BY r.id ORDER BY r.active DESC, lower(r.name), r.id`, [staff.origin]);
  return result.rows;
}

/** New faculty member, a fresh code for an unused invitation, or a return after deactivation. */
export async function inviteFaculty(pool: Pool, staff: Staff, name: string, email: string) {
  const invite = randomBytes(24).toString('base64url');
  const result = await pool.query<{ id: number; invite_until: string }>(`
    INSERT INTO ispae_2027.reviewers AS person (origin, email, name, role, invite_hash, invite_until)
    VALUES ($1, $2, $3, 'faculty', $4, now() + interval '7 days')
    ON CONFLICT (origin, email) DO UPDATE SET
      name=excluded.name, active=true, invite_hash=excluded.invite_hash, invite_until=excluded.invite_until
    WHERE person.role='faculty' AND person.credential_id IS NULL
    RETURNING id, invite_until`,
    [staff.origin, email.toLowerCase(), name, createHash('sha256').update(invite).digest('hex')]);
  if (!result.rowCount) {
    throw new RequestError('This email already has an account. To replace a lost passkey, deactivate the person first, then invite again.', 409);
  }
  return { ...result.rows[0], invite };
}

/** Ends sessions, passkey and invitation at once. The person stays in the history. */
export function deactivateFaculty(pool: Pool, staff: Staff, id: number) {
  return transaction(pool, async client => {
    const result = await client.query<{ id: number }>(`
      UPDATE ispae_2027.reviewers
      SET active=false, credential_id=NULL, public_key=NULL, counter=0, invite_hash=NULL, invite_until=NULL
      WHERE id=$1 AND origin=$2 AND role='faculty' AND active RETURNING id`, [id, staff.origin]);
    if (!result.rowCount) throw new RequestError('This person is already deactivated. Refresh the list.', 409);
    await client.query('DELETE FROM ispae_2027.review_sessions WHERE reviewer_id=$1', [id]);
    return result.rows[0];
  });
}
