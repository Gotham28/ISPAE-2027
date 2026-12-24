import {
  ABSTRACT_DEADLINE_ISO, ABSTRACT_NOTIFY_BY_ISO, ABSTRACT_OPENS_ISO, ABSTRACT_REVISIONS_UNTIL_ISO, EVENT_GATES,
} from '../config/event.js';

// The one list of statuses and decisions. database/abstract-workflow.sql checks the same names, and
// server/abstractWorkflow.ts holds the rules for moving between them.
export const statuses = ['Submitted', 'With faculty', 'Returned', 'Accepted (oral)', 'Accepted (e-poster)', 'Rejected'] as const;
export type Status = typeof statuses[number];
export const decisions = ['Accepted (oral)', 'Accepted (e-poster)', 'Returned', 'Rejected'] as const satisfies readonly Status[];
export type Decision = typeof decisions[number];
export const isAccepted = (status: Status) => status.startsWith('Accepted');
/** Final for the author. Only a coordinator can reopen it. */
export const isFinal = (status: Status) => isAccepted(status) || status === 'Rejected';
/** The author must be told why. */
export const needsRemarks = (decision: Decision) => decision === 'Returned' || decision === 'Rejected';

export const presentationFormats = ['Oral or e-poster', 'Oral', 'E-poster'] as const;
/** Same list as ABSTRACT_GUIDELINES.categories. A test compares them. */
export const abstractCategories = [
  'A. Pediatric Endocrinology',
  'B. Pediatric Diabetes',
] as const;
/** Every one must be ticked. The server checks this too. */
export const declarations = [
  'This is original work with results, not published as a full paper.',
  'All co-authors have approved the abstract and the order of authors.',
  'The abstract contains no information that could identify a patient.',
] as const;

export function authorError(value: string) {
  const names = value.split(/[\n;]+/).filter(name => name.trim());
  return names.length > 6 ? 'List one presenting author and up to five co-authors.' : '';
}

export const WORD_LIMIT = 300;
export const countWords = (text: string) => text.match(/\S+/g)?.length ?? 0;
export const maxDocumentBytes = 2 * 1024 * 1024;
/** Days with one faculty member before the coordinators see the abstract as overdue. Shown to staff only. */
export const OVERDUE_DAYS = 14;

/** What faculty may see. No author, institution, email or attachment, not even that there is one. */
export interface FacultyRow {
  id: number;
  title: string;
  category: string;
  preferred_format: string;
  status: Status;
  version: number;
  assigned_at: string;
  updated_at: string;
}
export interface FacultyAbstract extends FacultyRow {
  body: string;
  feedback: string;
}

/** What the holder of the tracking code sees. */
export interface Submission {
  id: number;
  title: string;
  authors: string;
  institution: string;
  email: string;
  category: string;
  preferred_format: string;
  body: string;
  status: Status;
  feedback: string;
  format: 'pdf' | 'docx' | null;
  version: number;
  updated_at: string;
}

export interface CoordinatorRow extends Omit<Submission, 'body' | 'feedback'> {
  assignee_id: number | null;
  assignee_name: string | null;
  /** False when the assigned person has been deactivated and the abstract needs someone else. */
  assignee_active: boolean | null;
  assigned_at: string | null;
}
export type AbstractEvent = 'imported' | 'submitted' | 'resubmitted' | 'assigned' | 'reassigned'
  | 'returned' | 'accepted' | 'rejected' | 'handed back' | 'reopened';
export interface HistoryEntry {
  version: number;
  event: AbstractEvent;
  status: Status;
  actor: string | null;
  assignee: string | null;
  note: string;
  title: string | null;
  authors: string | null;
  institution: string | null;
  body: string | null;
  category: string | null;
  preferred_format: string | null;
  format: 'pdf' | 'docx' | null;
  created_at: string;
}
export interface CoordinatorAbstract extends CoordinatorRow {
  body: string;
  feedback: string;
  history: HistoryEntry[];
}

/** An abstract or account email that needs attention. Coordinators only. */
export interface EmailProblem {
  /** The email. For `missing`, the history row or account event that has none. */
  id: string;
  /** The abstract. Null: about a faculty account. */
  number: number | null;
  event: AbstractEvent | AccountEvent;
  recipient: string | null;
  to_author: boolean;
  /** failed: refused, not sent. check: may have arrived. retrying: the server tries again by itself. missing: never queued. */
  state: 'failed' | 'check' | 'retrying' | 'missing';
  reason: string | null;
  created_at: string;
}

export interface EmailOverview {
  /** False until the sending account is set up. Emails then wait. */
  on: boolean;
  /** Abstract emails a day. */
  limit: number;
  waiting: number;
  /** When the oldest waiting email was queued. */
  since: string | null;
  problems: EmailProblem[];
}

export type Role = 'coordinator' | 'faculty';
export interface ReviewSession {
  expires: string | null;
  id?: number;
  name?: string;
  role?: Role;
}
export interface FacultyMember {
  id: number;
  name: string;
  email: string;
  active: boolean;
  enrolled: boolean;
  invite_until: string | null;
  /** Abstracts waiting for this person's decision. */
  open: number;
}
export type AccountEvent = 'invited' | 'enrolled' | 'deactivated';
export interface AccountLogEntry {
  id: string;
  event: AccountEvent;
  person: string;
  role: Role;
  /** Null: the organiser's command line. */
  actor: string | null;
  created_at: string;
}
export interface FacultyOverview {
  people: FacultyMember[];
  log: AccountLogEntry[];
  /** Active accounts of an earlier web address. They cannot sign in here. */
  elsewhere: number;
}

// Both switches are closed until the scientific committee approves rules and dates. They live in
// src/config/event.ts. Closing new submissions leaves status checks, revisions and review running.
export const abstractPortalOpen = () => EVENT_GATES.abstractPortalOpen;

/** Dates that cannot be read never open anything. */
export type SubmissionWindow = 'early' | 'open' | 'over';
export function submissionWindow(now = Date.now(), opens = ABSTRACT_OPENS_ISO, deadline = ABSTRACT_DEADLINE_ISO): SubmissionWindow {
  if (opens && !(now >= Date.parse(opens))) return 'early';
  return deadline && !(now <= Date.parse(deadline)) ? 'over' : 'open';
}
export const submissionSwitchOpen = () => EVENT_GATES.abstractPortalOpen && EVENT_GATES.abstractSubmissionsOpen;
export const acceptsNewAbstracts = (now = Date.now()) => submissionSwitchOpen() && submissionWindow(now) === 'open';
export const acceptsRevisions = (now = Date.now(), until = ABSTRACT_REVISIONS_UNTIL_ISO) => !until || now <= Date.parse(until);

const indianDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' });
/** Why no new abstract can be sent, for the page and for the server's refusal. */
export function closedMessage(submissionDates: SubmissionWindow) {
  if (submissionDates === 'early') return `Abstract submission opens on ${indianDate(ABSTRACT_OPENS_ISO)}.`;
  if (submissionDates === 'over') return `Abstract submission closed on ${indianDate(ABSTRACT_DEADLINE_ISO)}.`;
  return 'New abstracts are not being accepted.';
}

/** Full days until the last day for telling authors: 0 on that day, negative after it. Null: no date. */
export function daysToNotify(now = Date.now(), by = ABSTRACT_NOTIFY_BY_ISO) {
  return by ? Math.floor((Date.parse(by) - now) / 86400000) : null;
}
export const notifyDate = () => indianDate(ABSTRACT_NOTIFY_BY_ISO);
