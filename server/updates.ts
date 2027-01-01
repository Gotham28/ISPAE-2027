import type { Pool, PoolClient } from 'pg';
import { RequestError, type Staff } from '../database/reviewerAuth.js';
import { transaction } from './email.js';
import {
  BODY_LIMIT, FILE_MAX_BYTES, FILE_RULE, fileFormat, TITLE_LIMIT, updateLabels, UPDATES_PER_PAGE,
  type CoordinatorUpdate, type DelegateUpdate, type FileFormat, type Page, type UpdateLabel,
} from '../src/data/updates.js';

type Fields = Record<string, unknown>;

/** For both lists, which call the post "u". A list never carries a file, only its kind and size. */
const columns = `u.id, u.label, u.title, u.body, u.version, u.published_at, u.edited_at,
  CASE WHEN u.format IS NOT NULL THEN json_build_object('format', u.format, 'size', octet_length(u.file)) END AS file`;

function whole(value: unknown) {
  if (!Number.isInteger(value) || Number(value) < 1 || Number(value) > 2147483647) throw new RequestError('Choose a post first.');
  return Number(value);
}
/** Posts older than this number. Null: from the newest. */
const olderThan = (value: unknown) => value === undefined ? null : whole(value);

function page<T>(rows: T[]): Page<T> {
  return { posts: rows.slice(0, UPDATES_PER_PAGE), more: rows.length > UPDATES_PER_PAGE };
}

// ---------- Delegates. The caller has checked the full view. ----------

export async function publishedUpdates(pool: Pool, before?: unknown): Promise<Page<DelegateUpdate>> {
  const { rows } = await pool.query<DelegateUpdate>(`
    SELECT ${columns} FROM ispae_2027.updates u
    WHERE u.removed_at IS NULL AND ($1::int IS NULL OR u.id < $1) ORDER BY u.id DESC LIMIT $2`, [olderThan(before), UPDATES_PER_PAGE + 1]);
  return page(rows);
}

export async function publishedFile(pool: Pool, id: number) {
  const { rows: [found] } = await pool.query<{ file: Buffer; format: FileFormat }>(
    'SELECT file, format FROM ispae_2027.updates WHERE id=$1 AND removed_at IS NULL AND file IS NOT NULL', [whole(id)]);
  if (!found) throw new RequestError('This file is no longer available.', 404);
  return found;
}

// ---------- Coordinators ----------

const isCoordinator = "SELECT 1 FROM ispae_2027.reviewers me WHERE me.id=$1 AND me.active AND me.role='coordinator' AND me.origin=$2";
const refused = () => new RequestError('Your account cannot do this.', 403);

/** Checked again inside the change. A deactivation waits for it, or is seen by it. */
async function requireCoordinator(client: PoolClient, staff: Staff) {
  if (!(await client.query(isCoordinator + ' FOR SHARE', [staff.id, staff.origin])).rowCount) throw refused();
}

function text(value: unknown, limit: number, message: string) {
  const clean = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
  if (!clean || clean.length > limit || clean.includes('\0')) throw new RequestError(message);
  return clean;
}

function content(data: Fields) {
  const label = updateLabels.find(option => option === data.label);
  if (!label) throw new RequestError('Choose Update or Promotion.');
  return {
    label,
    title: text(data.title, TITLE_LIMIT, `Write a title of up to ${TITLE_LIMIT} characters.`),
    body: text(data.body, BODY_LIMIT, `Write a text of up to ${BODY_LIMIT} characters.`),
    ...attachment(data.file),
  };
}

/** Judged by its content. A name or type sent along is not looked at. */
function attachment(value: unknown): { file: Buffer; format: FileFormat } | { file: null; format: null } {
  if (value === undefined) return { file: null, format: null };
  const limit = Math.ceil(FILE_MAX_BYTES / 3) * 4;
  const file = typeof value === 'string' && value.length <= limit ? Buffer.from(value, 'base64') : null;
  const format = file && fileFormat(file);
  if (!file || !format) throw new RequestError(`Attach ${FILE_RULE}.`);
  return { file, format };
}

/** One line in the record, with the post as it is after the change. */
const record = (client: PoolClient, id: number, event: string, staff: Staff) => client.query(`
  INSERT INTO ispae_2027.update_events (update_id, version, event, actor_id, actor_name, label, title, body, format, file_sha256)
  SELECT id, version, $2, $3, $4, label, title, body, format, encode(sha256(file), 'hex') FROM ispae_2027.updates WHERE id=$1`,
  [id, event, staff.id, staff.name]);

async function coordinatorUpdates(pool: Pool, staff: Staff, before: unknown): Promise<Page<CoordinatorUpdate>> {
  const { rows } = await pool.query<CoordinatorUpdate>(`
    SELECT ${columns}, u.removed_at, (
      SELECT json_agg(json_build_object('event', e.event, 'actor', e.actor_name, 'created_at', e.created_at,
        'title', e.title, 'body', e.body, 'label', e.label) ORDER BY e.id DESC)
      FROM ispae_2027.update_events e WHERE e.update_id=u.id) AS history
    FROM ispae_2027.updates u
    WHERE EXISTS (${isCoordinator}) AND ($3::int IS NULL OR u.id < $3) ORDER BY u.id DESC LIMIT $4`,
    [staff.id, staff.origin, olderThan(before), UPDATES_PER_PAGE + 1]);
  return page(rows.map(row => ({ ...row, history: row.history ?? [] })));
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function publish(pool: Pool, staff: Staff, data: Fields) {
  if (typeof data.request_id !== 'string' || !UUID.test(data.request_id)) throw new RequestError('Refresh the page and try again.');
  const { label, title, body, file, format } = content(data);
  return transaction(pool, async client => {
    await requireCoordinator(client, staff);
    const { rows: [saved] } = await client.query<{ id: number }>(`
      INSERT INTO ispae_2027.updates (request_id, label, title, body, file, format) VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT (request_id) DO NOTHING RETURNING id`, [data.request_id, label, title, body, file, format]);
    if (saved) await record(client, saved.id, 'published', staff);
    else {
      // This request was saved before. Sent again with other content, it must not be reported as published.
      const same = await client.query(`
        SELECT 1 FROM ispae_2027.updates WHERE request_id=$1 AND label=$2 AND title=$3 AND body=$4
          AND file IS NOT DISTINCT FROM $5::bytea`, [data.request_id, label, title, body, file]);
      if (!same.rowCount) throw new RequestError('This post was already published with the earlier content. Copy your text, clear this form, refresh the list and edit the post there.', 409);
    }
    return { saved: true };
  });
}

const changed = () => new RequestError('This post has changed. Refresh the list.', 409);

function edit(pool: Pool, staff: Staff, data: Fields) {
  const [id, version] = [whole(data.id), whole(data.version)];
  const { label, title, body, file, format } = content(data);
  const remove = data.remove_file === true;
  return transaction(pool, async client => {
    await requireCoordinator(client, staff);
    const saved = await client.query(`
      UPDATE ispae_2027.updates SET label=$3::text, title=$4, body=$5, version=version+1, edited_at=now(),
        file=CASE WHEN $6::bytea IS NOT NULL THEN $6 WHEN $8 THEN NULL ELSE file END,
        format=CASE WHEN $6::bytea IS NOT NULL THEN $7::text WHEN $8 THEN NULL ELSE format END
      WHERE id=$1 AND version=$2 AND removed_at IS NULL`, [id, version, label as UpdateLabel, title, body, file, format, remove]);
    if (!saved.rowCount) throw changed();
    await record(client, id, 'edited', staff);
    return { saved: true };
  });
}

/** Delegates no longer get it. The post, its file and its history stay in the record. */
function remove(pool: Pool, staff: Staff, data: Fields) {
  const [id, version] = [whole(data.id), whole(data.version)];
  return transaction(pool, async client => {
    await requireCoordinator(client, staff);
    const saved = await client.query(`
      UPDATE ispae_2027.updates SET removed_at=now(), version=version+1
      WHERE id=$1 AND version=$2 AND removed_at IS NULL`, [id, version]);
    if (!saved.rowCount) throw changed();
    await record(client, id, 'removed', staff);
    return { saved: true };
  });
}

async function coordinatorFile(pool: Pool, staff: Staff, id: number) {
  const { rows: [found] } = await pool.query<{ file: Buffer; format: FileFormat }>(
    `SELECT u.file, u.format FROM ispae_2027.updates u WHERE EXISTS (${isCoordinator}) AND u.id=$3 AND u.file IS NOT NULL`,
    [staff.id, staff.origin, id]);
  if (!found) throw new RequestError('This file is no longer available.', 404);
  return { format: found.format, file: found.file.toString('base64') };
}

/** Every action about updates in api/abstracts.ts starts like this. */
export const isUpdateAction = (action: unknown) => typeof action === 'string' && /^updates?(-|$)/.test(action);

/** After sign-in with a passkey. Faculty have none of these. */
export async function updateAction(pool: Pool, staff: Staff, data: Fields): Promise<unknown> {
  if (staff.role !== 'coordinator') throw refused();
  // A form can stay open while another coordinator signs in from a second tab. Nothing may go out under the wrong name.
  if (['update-publish', 'update-edit', 'update-remove'].includes(String(data.action)) && data.coordinator !== staff.id) {
    throw new RequestError('Another coordinator has signed in from this browser. Nothing was saved. Copy your text, then sign in again.', 409);
  }
  switch (data.action) {
    case 'updates': return coordinatorUpdates(pool, staff, data.before);
    case 'update-publish': return publish(pool, staff, data);
    case 'update-edit': return edit(pool, staff, data);
    case 'update-remove': return remove(pool, staff, data);
    case 'update-file': return coordinatorFile(pool, staff, whole(data.id));
  }
  throw new RequestError('Choose a valid action.');
}
