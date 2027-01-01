import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { RequestError, reviewerAccess, type Staff } from '../database/reviewerAuth.js';
import { Pool } from 'pg';
import {
  abstractByCode, abstractDocument, assignAbstract, confirmInvitedPresenter, confirmPresenter, coordinatorList, coordinatorOpen, deactivateFaculty, decideAbstract,
  extendPresenterDate, facultyList, facultyOpen, facultyOverview, handBackAbstract, inviteFaculty, invitePresenter, reopenAbstract, restoreAbstract,
  reviseAbstract, submitAbstract, withdrawAbstract, type AbstractContent,
} from '../server/abstractWorkflow.js';
import { abstractEmailOverview, queueMissingEmails, resendAbstractEmail } from '../server/email.js';
import { connection, countUse, PLAIN_EMAIL } from '../server/registerHandler.js';
import { isUpdateAction, updateAction } from '../server/updates.js';
import { delegateDashboardOpen } from '../src/data/updates.js';
import {
  abstractCategories, abstractPortalOpen, acceptsNewAbstracts, acceptsRevisions, closedMessage, countWords, decisions, declarations,
  authorError, extendedDate, indianDate, maxDocumentBytes, presentBy, needsRemarks, presentationFormats, submissionSwitchOpen, submissionWindow, WORD_LIMIT, type Role,
} from '../src/data/abstracts.js';

let db: Pool | undefined;

function database() {
  const { DATABASE_URL } = process.env;
  if (!DATABASE_URL) return null;
  if (!db) {
    db = new Pool({ connectionString: DATABASE_URL, max: 4, connectionTimeoutMillis: 10000 });
    db.on('error', () => console.error('Abstract database connection lost.'));
  }
  return db;
}

type Fields = Record<string, unknown>;

function field(value: unknown, limit: number, required = true) {
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim()) || value.includes('\0')) {
    throw new RequestError('Check the required fields and their length limits.');
  }
  return value.trim();
}

function digest(text: string) {
  return createHash('sha256').update(text).digest();
}

function authorCode(value: unknown) {
  const code = field(value, 36).toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(code)) {
    throw new RequestError('Enter the complete private tracking code.');
  }
  return digest(code).toString('hex');
}

function attachment(data: Fields): [Buffer, string] | [null, null] {
  if (!data.document && !data.format) return [null, null];
  const document = Buffer.from(field(data.document, 2796204), 'base64');
  const pdf = data.format === 'pdf' && document.subarray(0, 5).toString() === '%PDF-';
  const word = data.format === 'docx' && document.length > 4 && document.readUInt32BE(0) === 0x504b0304
    && document.includes('word/document.xml');
  if ((!pdf && !word) || document.length > maxDocumentBytes) {
    throw new RequestError('Attach a PDF or DOCX up to 2 MB.');
  }
  return [document, pdf ? 'pdf' : 'docx'];
}

function choice<T extends string>(value: unknown, options: readonly T[], message: string): T {
  const found = options.find(option => option === value);
  if (!found) throw new RequestError(message);
  return found;
}

function whole(value: unknown, message = 'Choose an abstract first.') {
  if (!Number.isInteger(value) || Number(value) < 1 || Number(value) > 2147483647) throw new RequestError(message);
  return Number(value);
}

function content(data: Fields): AbstractContent {
  const authors = field(data.authors, 1000);
  const problem = authorError(authors);
  if (problem) throw new RequestError(problem);
  const body = field(data.body, 20000);
  if (countWords(body) > WORD_LIMIT) throw new RequestError(`Shorten the abstract to ${WORD_LIMIT} words.`);
  const ticked = data.declarations;
  if (!Array.isArray(ticked) || !declarations.every(text => ticked.includes(text))) {
    throw new RequestError('Confirm all declarations.');
  }
  const [document, format] = attachment(data);
  return {
    title: field(data.title, 300), authors, institution: field(data.institution, 500),
    category: choice(data.category, abstractCategories, 'Choose a category.'),
    preferredFormat: choice(data.preferred_format, presentationFormats, 'Choose a preferred presentation.'),
    body, document, format,
  };
}

/** Attempts to submit from one connection in an hour. Hospitals and mobile networks share addresses. */
const HOURLY_ABSTRACTS = 20;
/** Attempts to confirm a presenter from one connection in an hour. */
const HOURLY_PRESENTERS = 20;

async function submit(pool: Pool, data: Fields, req: IncomingMessage) {
  if (!acceptsNewAbstracts()) throw new RequestError(closedMessage(submissionSwitchOpen() ? submissionWindow() : 'open'), 403);
  const code = authorCode(data.code);
  const reference = field(data.reference ?? '', 64, false);
  const email = field(data.email, 254).toLowerCase();
  if (!PLAIN_EMAIL.test(email)) throw new RequestError('Enter one valid email address.');
  const sent = content(data);
  // Without a count nothing is accepted: references must not be open to guessing.
  if (await countUse('abstract from', connection(req), pool) > HOURLY_ABSTRACTS) {
    throw new RequestError('Too many attempts from this connection. Please try again in an hour.', 429);
  }
  return submitAbstract(pool, code, reference, email, sent);
}

async function presenter(pool: Pool, data: Fields, req: IncomingMessage) {
  const invited = data.action === 'presenter-confirm';
  const issuing = data.action === 'presenter-invite';
  const target = invited ? field(data.invite, 32) : authorCode(data.code);
  if (invited && !/^[A-Za-z0-9_-]{32}$/.test(target)) throw new RequestError('Open the complete presenter confirmation link.');
  const version = invited ? 0 : whole(data.version, 'Check the latest status.');
  const reference = issuing ? '' : field(data.reference, 64);
  const email = issuing ? '' : field(data.email, 254);
  // As for submitting: without a count, codes and references would be open to guessing.
  if (await countUse('presenter from', connection(req), pool) > HOURLY_PRESENTERS) {
    throw new RequestError('Too many attempts from this connection. Please try again in an hour.', 429);
  }
  if (invited) return confirmInvitedPresenter(pool, digest(target).toString('hex'), reference, email);
  if (issuing) return invitePresenter(pool, target, version);
  return confirmPresenter(pool, target, version, reference, email);
}

/** Actions for the holder of a private tracking code. Undefined: not an author action. */
function author(pool: Pool, data: Fields, req: IncomingMessage) {
  switch (data.action) {
    case 'submit':
      return submit(pool, data, req);
    case 'revise':
      if (!acceptsRevisions()) throw new RequestError('Revisions are no longer being accepted.', 403);
      return reviseAbstract(pool, authorCode(data.code), whole(data.version, 'Check the latest status.'), content(data));
    case 'status':
      return abstractByCode(pool, authorCode(data.code));
    case 'presenter':
    case 'presenter-invite':
    case 'presenter-confirm':
      return presenter(pool, data, req);
  }
}

function only(role: Role, staff: Staff) {
  if (staff.role !== role) throw new RequestError('Your account cannot do this.', 403);
}

/**
 * Actions after sign-in. Every query that reads or changes an abstract checks the live role, and for faculty
 * the assignment, again. So do a resend, invitations and `download`. The faculty and email lists and
 * deactivations rely on the sign-in check just before them.
 */
function staffAction(pool: Pool, staff: Staff, data: Fields): Promise<unknown> {
  const coordinator = staff.role === 'coordinator';
  switch (data.action) {
    case 'list':
      return coordinator ? coordinatorList(pool, staff) : facultyList(pool, staff);
    case 'open':
      return coordinator ? coordinatorOpen(pool, staff, whole(data.id)) : facultyOpen(pool, staff, whole(data.id));

    case 'decide': {
      only('faculty', staff);
      const decision = choice(data.decision, decisions, 'Choose a decision.');
      const feedback = field(data.feedback ?? '', 3000, false);
      if (needsRemarks(decision) && !feedback) throw new RequestError('Write remarks for the author first.');
      return decideAbstract(pool, staff, whole(data.id), whole(data.version), decision, feedback);
    }
    case 'hand-back':
      only('faculty', staff);
      return handBackAbstract(pool, staff, whole(data.id), whole(data.version), field(data.reason ?? '', 1000, false));

    case 'assign':
    case 'reassign':
      only('coordinator', staff);
      return assignAbstract(pool, staff, whole(data.id), whole(data.version),
        whole(data.faculty, 'Choose a faculty member.'), data.action === 'reassign');
    case 'reopen': {
      only('coordinator', staff);
      const reason = field(data.reason ?? '', 1000, false);
      if (!reason) throw new RequestError('Write a reason for reopening.');
      return reopenAbstract(pool, staff, whole(data.id), whole(data.version), reason);
    }
    case 'withdraw': {
      only('coordinator', staff);
      const reason = field(data.reason ?? '', 1000, false);
      if (!reason) throw new RequestError('Write a reason for withdrawing.');
      return withdrawAbstract(pool, staff, whole(data.id), whole(data.version), reason);
    }
    case 'restore':
      only('coordinator', staff);
      return restoreAbstract(pool, staff, whole(data.id), whole(data.version));
    case 'extend': {
      only('coordinator', staff);
      const until = extendedDate(field(data.until, 10));
      if (!until) throw new RequestError(`Choose a day from today on, after ${indianDate(presentBy(null))} and before the meeting.`);
      return extendPresenterDate(pool, staff, whole(data.id), whole(data.version), until);
    }
    case 'download':
      only('coordinator', staff);
      return abstractDocument(pool, staff, whole(data.id), whole(data.version),
        data.sent_with === undefined ? undefined : whole(data.sent_with));
    case 'emails':
      only('coordinator', staff);
      return abstractEmailOverview(pool);
    case 'resend':
      only('coordinator', staff);
      return (data.missing === 'abstract' || data.missing === 'account'
        ? queueMissingEmails(pool, staff.id, whole(data.id, 'Choose an email.'), data.missing)
        : resendAbstractEmail(pool, staff.id, whole(data.id, 'Choose an email.'), data.second_copy === true)
      ).then(queued => {
        if (!queued) throw new RequestError('This email has changed. Refresh the list.', 409);
        return { queued };
      });
    case 'faculty':
      only('coordinator', staff);
      return facultyOverview(pool, staff);
    case 'invite':
      only('coordinator', staff);
      return inviteFaculty(pool, staff, field(data.name, 160), emailAddress(data.email));
    case 'deactivate':
      only('coordinator', staff);
      return deactivateFaculty(pool, staff, whole(data.id, 'Choose a faculty member.'));
  }
  throw new RequestError('Choose a valid action.');
}

function emailAddress(value: unknown) {
  const email = field(value, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new RequestError('Enter a valid email address.');
  return email;
}

async function handle(pool: Pool, data: Fields, req: IncomingMessage, res: ServerResponse): Promise<unknown> {
  const update = isUpdateAction(data.action);
  // Off: refuse before the database is touched, as in api/delegates.ts.
  if (update && !delegateDashboardOpen()) throw new RequestError('Updates are not open yet.', 503);
  const own = author(pool, data, req);
  if (own) return own;
  const { reply, staff } = await reviewerAccess(pool, req, res, data);
  if (staff && update) return updateAction(pool, staff, data);
  return staff ? staffAction(pool, staff, data) : reply;
}

async function readRequest(req: IncomingMessage & { body?: unknown }): Promise<Fields> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new RequestError('Expected JSON.', 415);
  let data = req.body;
  if (data === undefined) {
    const chunks: Buffer[] = [];
    let bytes = 0;
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > 3_100_000) throw new RequestError('Submission too large.', 413);
      chunks.push(chunk);
    }
    data = Buffer.concat(chunks).toString();
  }
  if (typeof data === 'string') data = JSON.parse(data);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new RequestError('Invalid submission.');
  return data as Fields;
}

export default async function abstracts(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (!abstractPortalOpen()) {
    if (req.method === 'GET') {
      res.end(JSON.stringify({ available: false, submissions: false, preview: false }));
      return;
    }
    // Closed (P0.1b): refuse every action before the database or the request body is touched.
    res.statusCode = 503;
    res.end(JSON.stringify({ error: 'Abstract submission is not open yet.' }));
    return;
  }
  try {
    const pool = database();
    if (req.method === 'GET') {
      if (pool) await pool.query('SELECT present_by, presenter_invite_hash, presenter_invite_version FROM ispae_2027.abstracts LIMIT 0');
      res.end(JSON.stringify({ available: Boolean(pool), submissions: Boolean(pool) && acceptsNewAbstracts(),
        window: submissionSwitchOpen() ? submissionWindow() : undefined, preview: process.env.ISPAE_PREVIEW === 'true' }));
      return;
    }
    if (req.method !== 'POST') throw new RequestError('Unsupported request.', 405);
    if (!pool) throw new RequestError('Submissions are currently unavailable.', 503);
    const result = await handle(pool, await readRequest(req), req, res);
    res.end(JSON.stringify(result));
  } catch (error) {
    // The code names the database problem. The message could contain submitted text, so it is not logged.
    if (!(error instanceof RequestError || error instanceof SyntaxError)) {
      console.error('Abstract request failed.', (error as { code?: unknown })?.code ?? '');
    }
    const failure = error instanceof RequestError ? error
      : error instanceof SyntaxError ? new RequestError('Invalid request.')
      : new RequestError('The abstract service is unavailable. Please retry shortly.', 503);
    res.statusCode = failure.status;
    res.end(JSON.stringify({ error: failure.message }));
  }
}
