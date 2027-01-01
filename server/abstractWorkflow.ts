import { createHash, randomBytes } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { recordAccountEvent, RequestError, type Staff } from '../database/reviewerAuth.js';
import { queueAbstractEmails, requeueDecision, sendAbstractEmails, transaction } from './email.js';
import { isCounted, lockMailbox, placesTaken } from './authorLimit.js';
import { RANDOM_REFERENCE } from './registerHandler.js';
import { mayPresent, presenterPaid, presenterPaidOnTime } from './presenterPayment.js';
import { ACCOMPANYING } from '../src/config/registration.js';
import { ABSTRACTS_PER_AUTHOR } from '../src/config/event.js';
import { indianDate, isAccepted, presentBy, presenterDateOver, statuses } from '../src/data/abstracts.js';
import type {
  AbstractEvent, AccountLogEntry, CoordinatorAbstract, CoordinatorRow, Decision, FacultyAbstract, FacultyMember, FacultyOverview, FacultyRow,
  HistoryEntry, Role, Status, Submission,
} from '../src/data/abstracts.js';

// ---------- What each person may read ----------

/**
 * Live, so a returned payment or an extension shows at once. A linked registration that is not paid is not a
 * registration yet.
 */
const presenterStatus = `CASE WHEN ${presenterPaidOnTime} THEN 'Paid' WHEN ${presenterPaid} THEN 'Paid after deadline' ELSE 'Not registered' END`;

/** For the queries below, which call the abstract "a". */
const authorColumns = `a.id, a.title, a.authors, a.institution, a.email, a.category, a.preferred_format, a.body, a.status, a.feedback,
  a.format, a.version, a.updated_at, a.present_by, ${presenterStatus} AS presenter_status`;
// Blinding: never add author, institution, email, attachment, registration, payment or presenter details to these two lists.
// The version leaves out steps about the presenter, and the time of the last change is not sent: both would give them away.
const presenterSteps = `(SELECT count(*)::int FROM ispae_2027.abstract_history quiet WHERE quiet.abstract_id=a.id AND quiet.event IN ('presenter', 'extended'))`;
const facultyRow = `a.id, a.title, a.category, a.preferred_format, a.status, a.version - ${presenterSteps} AS version, a.assigned_at`;
const facultyAbstract = facultyRow + ', a.body, a.feedback';
const coordinatorRow = `a.id, a.title, a.authors, a.institution, a.category, a.preferred_format, a.status,
  a.format, a.version, a.updated_at, a.assignee_id, a.assigned_at, a.present_by,
  ${presenterStatus} AS presenter_status, p.name AS presenter_name,
  coalesce(nullif(f.name, ''), f.email) AS assignee_name, f.active AND f.role='faculty' AND f.origin=me.origin AS assignee_active`;
/** Only when one abstract is opened: casework needs these, the list does not show them. */
const coordinatorAbstract = coordinatorRow + ', a.email, p.category AS presenter_category, a.body, a.feedback';
/** "me" is the signed-in coordinator, checked again here. */
const coordinatorFrom = `FROM ispae_2027.reviewers me CROSS JOIN ispae_2027.abstracts a LEFT JOIN ispae_2027.reviewers f ON f.id=a.assignee_id
  LEFT JOIN public.registrations p ON p.id=a.registration_id
  WHERE me.id=$1 AND me.active AND me.role='coordinator'`;

// ---------- Saving changes ----------

/** One step of an abstract or account, saved with its history and emails. The emails go out after the commit. */
async function step<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const result = await transaction(pool, work);
  sendAbstractEmails(pool);
  return result;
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
 * The emails about it are queued here too, on the same client.
 */
async function recordEvent(
  client: PoolClient, { abstractId, event, actorId, note = '', content = false, newDocument = false }: Recorded,
) {
  const saved = await client.query<{ id: string }>(`
    INSERT INTO ispae_2027.abstract_history (abstract_id, version, event, status, actor_id, assignee_id, registration_id, note,
      title, authors, institution, body, category, preferred_format, document, format)
    SELECT id, version, $2, status, $3, assignee_id, registration_id, $4,
      CASE WHEN $5 THEN title END, CASE WHEN $5 THEN authors END, CASE WHEN $5 THEN institution END,
      CASE WHEN $5 THEN body END, CASE WHEN $5 THEN category END, CASE WHEN $5 THEN preferred_format END,
      CASE WHEN $6 THEN document END, CASE WHEN $6 THEN format END
    FROM ispae_2027.abstracts WHERE id=$1 RETURNING id`,
    [abstractId, event, actorId, note, content, newDocument]);
  await queueAbstractEmails(client, saved.rows[0].id);
  if (event === 'restored') await requeueDecision(client, abstractId);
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
 * The registration with this reference and this registered email. One message for every wrong pair: it never says
 * which part is wrong. Anyone may submit, so there it does not matter whether the registration is paid. A presenter
 * must be registered, and not as an accompanying person: the same rule as the status and the emails.
 */
async function registrationOf(client: PoolClient, reference: string, email: string, { ownEmail = email, asPresenter = false } = {}) {
  const result = await client.query<{ id: string; guest: boolean; allowed: boolean }>(`
    SELECT reg.id, reg.category='${ACCOMPANYING}' AS guest, ${mayPresent('reg')} AS allowed
    FROM public.registrations reg WHERE reg.reference_code=$1 AND lower(reg.email)=$2`, [reference.toUpperCase(), email.toLowerCase()]);
  // Imported registrations have numbered references that anyone could guess, so they need a new one first.
  if (!result.rowCount || !RANDOM_REFERENCE.test(reference.toUpperCase()) || ownEmail.toLowerCase() !== email.toLowerCase()) {
    throw new RequestError('No registration matches this reference and email. Use both exactly as in the registration. If the reference is not ISPAE27- followed by 24 letters and numbers, ask the secretariat for a new one.', 403);
  }
  if (asPresenter && result.rows[0].guest) {
    throw new RequestError('An accompanying person cannot present an abstract. The presenter needs a delegate registration.', 403);
  }
  if (asPresenter && !result.rows[0].allowed) {
    throw new RequestError('This registration is not paid, so the presenter is not registered yet. Pay under Check registration on the Registration page, then confirm here.', 403);
  }
  return result.rows[0].id;
}

/**
 * Anyone may submit. `reference` may be empty; if not, it must belong to a registration with this email.
 * `email` is not verified, so a refusal says nothing about the abstracts already sent with it.
 */
export function submitAbstract(pool: Pool, codeHash: string, reference: string, email: string, content: AbstractContent) {
  return step(pool, async client => {
    const registration = reference ? await registrationOf(client, reference, email) : null;
    const values = [
      codeHash, registration, content.title, content.authors, content.institution, email,
      content.category, content.preferredFormat, content.body, content.document, content.format,
    ];
    // Simultaneous submissions from one mailbox wait for each other here, or they could pass the limit together.
    await lockMailbox(client, email);
    const retry = await client.query('SELECT 1 FROM ispae_2027.abstracts WHERE code_hash=$1', [codeHash]);
    if (!retry.rowCount && await placesTaken(client, email) >= ABSTRACTS_PER_AUTHOR) {
      throw new RequestError(`No more abstracts can be sent with this email address. The limit is ${ABSTRACTS_PER_AUTHOR} for each author. If you did not send any, write to the secretariat.`, 403);
    }
    const inserted = await client.query<Submission>(`
      INSERT INTO ispae_2027.abstracts AS a (code_hash, registration_id, title, authors, institution, email, category,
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
      SELECT ${authorColumns} FROM ispae_2027.abstracts a WHERE code_hash=$1 AND registration_id IS NOT DISTINCT FROM $2 AND title=$3
      AND authors=$4 AND institution=$5 AND email=$6 AND category=$7 AND preferred_format=$8 AND body=$9
      AND document IS NOT DISTINCT FROM $10 AND format IS NOT DISTINCT FROM $11`, values);
    if (!existing.rowCount) throw new RequestError('This code already has a submission. Check its status.', 409);
    return existing.rows[0];
  });
}

/**
 * Back to the same faculty member, or to the coordinators if that person can no longer sign in. The share
 * lock makes a deactivation wait, or makes this revision see it.
 */
export function reviseAbstract(pool: Pool, codeHash: string, version: number, content: AbstractContent) {
  return step(pool, async client => {
    const result = await client.query<Submission>(`
      WITH same AS (
        SELECT r.id FROM ispae_2027.reviewers r JOIN ispae_2027.abstracts c ON c.assignee_id=r.id
        WHERE c.code_hash=$1 AND c.version=$2 AND r.active AND r.role='faculty' AND r.origin=coalesce($11, r.origin) FOR SHARE OF r
      )
      UPDATE ispae_2027.abstracts a
      SET title=$3, authors=$4, institution=$5, category=$6, preferred_format=$7, body=$8,
          document=coalesce($9, a.document), format=coalesce($10, a.format),
          status=CASE WHEN EXISTS (SELECT 1 FROM same) THEN 'With faculty' ELSE 'Submitted' END,
          assignee_id=(SELECT id FROM same), assigned_at=CASE WHEN EXISTS (SELECT 1 FROM same) THEN now() END,
          version=a.version+1, updated_at=now()
      WHERE a.code_hash=$1 AND a.version=$2 AND a.status='Returned'
      RETURNING ${authorColumns}`,
      [codeHash, version, content.title, content.authors, content.institution, content.category,
        content.preferredFormat, content.body, content.document, content.format, process.env.ISPAE_ORIGIN || null]);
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
    `SELECT ${authorColumns} FROM ispae_2027.abstracts a WHERE code_hash=$1`, [codeHash]);
  if (!result.rowCount) throw new RequestError('No submission found for this tracking code.', 404);
  return result.rows[0];
}

type PresenterAbstract = { id: number; version: number; status: Status; email: string; registration_id: string | null; present_by: Date | null };

async function presenterAbstract(client: PoolClient, hash: string, byInvite = false) {
  const predicate = byInvite ? 'presenter_invite_hash=$1 AND presenter_invite_version=version' : 'code_hash=$1';
  const found = await client.query<PresenterAbstract>(`
    SELECT id, version, status, email, registration_id, present_by FROM ispae_2027.abstracts
    WHERE ${predicate} FOR UPDATE`, [hash]);
  const current = found.rows[0];
  if (!current) {
    if (byInvite) throw new RequestError('This confirmation link is no longer valid. Ask the submitting author for a new link.', 403);
    throw new RequestError('No submission found for this tracking code.', 404);
  }
  if (!isAccepted(current.status)) throw new RequestError('A presenter can be confirmed once the abstract is accepted. Check the latest status.', 409);
  const extended = current.present_by?.toISOString() ?? null;
  if (presenterDateOver(extended)) {
    throw new RequestError(`The last day to confirm a presenter was ${indianDate(presentBy(extended))}. Write to the secretariat.`, 403);
  }
  return current;
}

async function setPresenter(client: PoolClient, current: PresenterAbstract, registration: string) {
  const changed = current.registration_id !== registration;
  await client.query(`
    UPDATE ispae_2027.abstracts SET registration_id=$2, presenter_invite_hash=NULL, presenter_invite_version=NULL,
      version=version+$3, updated_at=CASE WHEN $3 > 0 THEN now() ELSE updated_at END WHERE id=$1`,
    [current.id, registration, Number(changed)]);
  if (changed) await recordEvent(client, { abstractId: current.id, event: 'presenter', actorId: null });
}

/** The holder of the tracking code can confirm a registration under the abstract's contact email. */
export function confirmPresenter(pool: Pool, codeHash: string, version: number, reference: string, email: string) {
  return step(pool, async client => {
    const current = await presenterAbstract(client, codeHash);
    const registration = await registrationOf(client, reference, email, { ownEmail: current.email, asPresenter: true });
    if (current.registration_id !== registration && current.version !== version) {
      throw new RequestError('Check the latest status before confirming the presenter.', 409);
    }
    if (current.version === version) await setPresenter(client, current, registration);
    return (await client.query<Submission>(`SELECT ${authorColumns} FROM ispae_2027.abstracts a WHERE id=$1`, [current.id])).rows[0];
  });
}

/** Replace any previously issued link without disclosing the tracking code or changing the abstract version. */
export function invitePresenter(pool: Pool, codeHash: string, version: number) {
  const invite = randomBytes(24).toString('base64url');
  return transaction(pool, async client => {
    const current = await presenterAbstract(client, codeHash);
    if (current.version !== version) throw new RequestError('Check the latest status before inviting a presenter.', 409);
    await client.query(`UPDATE ispae_2027.abstracts SET presenter_invite_hash=$2, presenter_invite_version=version WHERE id=$1`,
      [current.id, createHash('sha256').update(invite).digest('hex')]);
    return { invite };
  });
}

/** The limited link lets its holder prove and link their registration, without access to the abstract. */
export function confirmInvitedPresenter(pool: Pool, inviteHash: string, reference: string, email: string) {
  return step(pool, async client => {
    const current = await presenterAbstract(client, inviteHash, true);
    await setPresenter(client, current, await registrationOf(client, reference, email, { asPresenter: true }));
    return { confirmed: true };
  });
}

// ---------- Staff: the only allowed status changes ----------

interface Rule {
  role: Role;
  from: readonly Status[];
  /** Missing: the status is the decision itself. 'earlier': the one before it was withdrawn. */
  to?: Status | 'earlier';
  /** Who has the abstract afterwards. 'untouched': as it is, also when nobody has it. */
  assignee: 'chosen' | 'same' | 'nobody' | 'untouched';
  /** It can bring back an abstract that did not count towards the author's limit. */
  takesPlace?: true;
}
const accepted = ['Accepted (oral)', 'Accepted (e-poster)'] as const;
const rules = {
  assign: { role: 'coordinator', from: ['Submitted'], to: 'With faculty', assignee: 'chosen' },
  reassign: { role: 'coordinator', from: ['With faculty'], to: 'With faculty', assignee: 'chosen' },
  reopen: { role: 'coordinator', from: [...accepted, 'Rejected'], to: 'With faculty', assignee: 'same', takesPlace: true },
  withdraw: { role: 'coordinator', from: statuses.filter(status => status !== 'Withdrawn'), to: 'Withdrawn', assignee: 'untouched' },
  restore: { role: 'coordinator', from: ['Withdrawn'], to: 'earlier', assignee: 'untouched', takesPlace: true },
  decide: { role: 'faculty', from: ['With faculty'], assignee: 'same' },
  handBack: { role: 'faculty', from: ['With faculty'], to: 'Submitted', assignee: 'nobody' },
} as const satisfies Record<string, Rule>;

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

const decisionEvents: Record<Decision, AbstractEvent> = {
  'Accepted (oral)': 'accepted', 'Accepted (e-poster)': 'accepted', Returned: 'returned', Rejected: 'rejected',
};

/**
 * One statement checks version, status, assignee and both people's active roles, so whoever is
 * second gets 409. The share locks make a deactivation wait, or make this change see it.
 * A change that takes a place of the author (see authorLimit.ts) is refused when there is none left, and then
 * nothing of it is saved. Between two statuses that both count, it is never refused.
 */
async function change(pool: Pool, staff: Staff, name: keyof typeof rules, { id, version, event, to, facultyId, note, feedback }: Change) {
  const rule: Rule = rules[name];
  // Faculty count versions without the steps about the presenter. None can be added while they have the abstract.
  const hidden = rule.role === 'faculty' ? presenterSteps : '0';
  return step(pool, async client => {
    let before: { email: string; status: Status } | undefined;
    if (rule.takesPlace) {
      // The address never changes, and a status that changes after this raises the version, so the update below refuses.
      before = (await client.query('SELECT email, status FROM ispae_2027.abstracts WHERE id=$1', [id])).rows[0];
      if (before) await lockMailbox(client, before.email);
    }
    const result = await client.query<{ id: number; version: number; status: Status }>(`
      WITH actor AS (
        SELECT id, origin FROM ispae_2027.reviewers WHERE id=$1 AND active AND role=$2 FOR SHARE
      ), chosen AS (
        SELECT id, origin, email FROM ispae_2027.reviewers WHERE id=$3 AND active AND role='faculty' FOR SHARE
      )
      UPDATE ispae_2027.abstracts a
      -- An abstract rejected before the migration has nobody to go back to, so reopening gives it to the coordinators.
      SET status=CASE WHEN $6='same' AND a.assignee_id IS NULL THEN 'Submitted'
            WHEN $4='earlier' THEN (SELECT h.status FROM ispae_2027.abstract_history h
              WHERE h.abstract_id=a.id AND h.status<>'Withdrawn' ORDER BY h.version DESC LIMIT 1) ELSE $4 END, feedback=coalesce($5, a.feedback), version=a.version+1, updated_at=now(),
          assignee_id=CASE $6 WHEN 'chosen' THEN (SELECT id FROM chosen) WHEN 'nobody' THEN NULL ELSE a.assignee_id END,
          assigned_at=CASE WHEN $6='untouched' THEN a.assigned_at WHEN $6='nobody' OR ($6='same' AND a.assignee_id IS NULL) THEN NULL WHEN $4='With faculty' THEN now() ELSE a.assigned_at END
      FROM actor
      WHERE a.id=$7 AND a.version - ${hidden}=$8 AND a.status=ANY($9)
        AND ($2='coordinator' OR a.assignee_id=actor.id)
        AND ($6<>'chosen' OR EXISTS (
          SELECT 1 FROM chosen WHERE chosen.origin=actor.origin AND chosen.id IS DISTINCT FROM a.assignee_id
            AND lower(chosen.email) <> lower(a.email)))
      RETURNING a.id, a.version - ${hidden} AS version, a.status`,
      [staff.id, rule.role, facultyId ?? null, rule.to ?? to, feedback ?? null, rule.assignee, id, version, rule.from]);
    if (!result.rowCount && facultyId) {
      const own = await client.query(`SELECT 1 FROM ispae_2027.abstracts a JOIN ispae_2027.reviewers r ON lower(r.email)=lower(a.email)
        WHERE a.id=$1 AND r.id=$2`, [id, facultyId]);
      if (own.rowCount) throw new RequestError('This person sent the abstract. Choose someone else.', 400);
    }
    if (!result.rowCount) throw new RequestError('This abstract has changed or is no longer yours to change. Refresh the list.', 409);
    if (before && !isCounted(before.status) && isCounted(result.rows[0].status)
      && await placesTaken(client, before.email) > ABSTRACTS_PER_AUTHOR) {
      throw new RequestError(`This author already has ${ABSTRACTS_PER_AUTHOR} abstracts, the limit for each author. Withdraw another one before you bring this one back.`, 403);
    }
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
    id, version, to: decision, note: feedback, feedback, event: decisionEvents[decision],
  });

/** "Cannot review". The reason is for the coordinators only. */
export const handBackAbstract = (pool: Pool, staff: Staff, id: number, version: number, reason: string) =>
  change(pool, staff, 'handBack', { id, version, note: reason, event: 'handed back' });

/** Out of the meeting and off the faculty list. The reason is for the coordinators only. Frees the author's place. */
export const withdrawAbstract = (pool: Pool, staff: Staff, id: number, version: number, reason: string) =>
  change(pool, staff, 'withdraw', { id, version, note: reason, event: 'withdrawn' });

/** Back to the status and faculty member it had. Refused while the author has no free place. */
export const restoreAbstract = (pool: Pool, staff: Staff, id: number, version: number) =>
  change(pool, staff, 'restore', { id, version, event: 'restored' });

/** A later last moment for the presenter of one accepted abstract. */
export function extendPresenterDate(pool: Pool, staff: Staff, id: number, version: number, until: string) {
  return step(pool, async client => {
    const result = await client.query<{ id: number; version: number; status: Status }>(`
      WITH actor AS (SELECT id FROM ispae_2027.reviewers WHERE id=$1 AND active AND role='coordinator' FOR SHARE)
      UPDATE ispae_2027.abstracts a SET present_by=$4, version=a.version+1, updated_at=now()
      FROM actor WHERE a.id=$2 AND a.version=$3 AND a.status=ANY($5) RETURNING a.id, a.version, a.status`,
      [staff.id, id, version, until, accepted]);
    if (!result.rowCount) throw new RequestError('This abstract has changed or is not accepted. Refresh the list.', 409);
    await recordEvent(client, { abstractId: id, event: 'extended', actorId: staff.id, note: `Until ${indianDate(until)}` });
    return result.rows[0];
  });
}

// ---------- Faculty reading ----------

export async function facultyList(pool: Pool, staff: Staff) {
  const result = await pool.query<FacultyRow>(`
    SELECT ${facultyRow} FROM ispae_2027.abstracts a JOIN ispae_2027.reviewers me ON me.id=a.assignee_id
    WHERE me.id=$1 AND me.active AND me.role='faculty' AND a.status<>'Withdrawn' ORDER BY a.assigned_at, a.id`, [staff.id]);
  return result.rows;
}

export async function facultyOpen(pool: Pool, staff: Staff, id: number) {
  const result = await pool.query<FacultyAbstract>(`
    SELECT ${facultyAbstract} FROM ispae_2027.abstracts a JOIN ispae_2027.reviewers me ON me.id=a.assignee_id
    WHERE a.id=$2 AND me.id=$1 AND me.active AND me.role='faculty' AND a.status<>'Withdrawn'`, [staff.id, id]);
  if (!result.rowCount) throw new RequestError('This abstract is not assigned to you. Refresh the list.', 404);
  return result.rows[0];
}

// ---------- Coordinator reading ----------

export async function coordinatorList(pool: Pool, staff: Staff) {
  const result = await pool.query<CoordinatorRow>(`
    SELECT ${coordinatorRow} ${coordinatorFrom} ORDER BY a.updated_at DESC, a.id DESC`, [staff.id]);
  return result.rows;
}

export async function coordinatorOpen(pool: Pool, staff: Staff, id: number): Promise<CoordinatorAbstract> {
  const result = await pool.query<Omit<CoordinatorAbstract, 'history'>>(`
    SELECT ${coordinatorAbstract} ${coordinatorFrom} AND a.id=$2`, [staff.id, id]);
  if (!result.rowCount) throw new RequestError('Abstract not found. Refresh the list.', 404);
  const history = await pool.query<HistoryEntry>(`
    SELECT h.version, h.event, h.status, coalesce(nullif(p.name, ''), p.email) AS actor,
      coalesce(nullif(f.name, ''), f.email) AS assignee, r.name AS presenter, h.note, h.title, h.authors, h.institution, h.body,
      h.category, h.preferred_format, h.format, h.created_at
    FROM ispae_2027.abstract_history h
    LEFT JOIN ispae_2027.reviewers p ON p.id=h.actor_id LEFT JOIN ispae_2027.reviewers f ON f.id=h.assignee_id
    LEFT JOIN public.registrations r ON r.id=h.registration_id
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

export async function facultyOverview(pool: Pool, staff: Staff): Promise<FacultyOverview> {
  const people = await pool.query<FacultyMember>(`
    SELECT r.id, r.name, r.email, r.active, r.credential_id IS NOT NULL AS enrolled, r.invite_until,
      count(a.id) FILTER (WHERE a.status='With faculty')::integer AS open
    FROM ispae_2027.reviewers r LEFT JOIN ispae_2027.abstracts a ON a.assignee_id=r.id
    WHERE r.origin=$1 AND r.role='faculty' GROUP BY r.id ORDER BY r.active DESC, lower(r.name), r.id`, [staff.origin]);
  const log = await pool.query<AccountLogEntry>(`
    SELECT e.id, e.event, coalesce(nullif(p.name, ''), p.email) AS person, p.role, coalesce(nullif(me.name, ''), me.email) AS actor, e.created_at
    FROM ispae_2027.account_events e JOIN ispae_2027.reviewers p ON p.id=e.reviewer_id
    LEFT JOIN ispae_2027.reviewers me ON me.id=e.actor_id WHERE p.origin=$1 ORDER BY e.id DESC LIMIT 100`, [staff.origin]);
  const elsewhere = await pool.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM ispae_2027.reviewers WHERE active AND origin<>$1', [staff.origin]);
  return { people: people.rows, log: log.rows, elsewhere: elsewhere.rows[0].count };
}

/** New faculty member, a fresh code for an unused invitation, or a return after deactivation. */
export function inviteFaculty(pool: Pool, staff: Staff, name: string, email: string) {
  const invite = randomBytes(24).toString('base64url');
  return step(pool, async client => {
    // A concurrent revocation waits for this invitation, or this request sees the revocation.
    const issuer = await client.query(`
      SELECT 1 FROM ispae_2027.reviewers
      WHERE id=$1 AND origin=$2 AND role='coordinator' AND active FOR SHARE`, [staff.id, staff.origin]);
    if (!issuer.rowCount) throw new RequestError('Your coordinator access has ended.', 403);
    const result = await client.query<{ id: number; invite_until: string }>(`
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
    await client.query('DELETE FROM ispae_2027.review_sessions WHERE reviewer_id=$1', [result.rows[0].id]);
    await recordAccountEvent(client, result.rows[0].id, 'invited', staff.id);
    return { ...result.rows[0], invite };
  });
}

/** Ends sessions, passkey and invitation at once. The person stays in the history. */
export function deactivateFaculty(pool: Pool, staff: Staff, id: number) {
  return step(pool, async client => {
    const result = await client.query<{ id: number }>(`
      UPDATE ispae_2027.reviewers
      SET active=false, credential_id=NULL, public_key=NULL, counter=0, invite_hash=NULL, invite_until=NULL
      WHERE id=$1 AND origin=$2 AND role='faculty' AND active RETURNING id`, [id, staff.origin]);
    if (!result.rowCount) throw new RequestError('This person is already deactivated. Refresh the list.', 409);
    // A statement of its own, so that it also sees a sign-in that the update had to wait for.
    await client.query('DELETE FROM ispae_2027.review_sessions WHERE reviewer_id=$1', [id]);
    await recordAccountEvent(client, id, 'deactivated', staff.id);
    return result.rows[0];
  });
}
