import {
  ABSTRACT_DEADLINE_ISO, ABSTRACT_NOTIFY_BY_ISO, ABSTRACT_OPENS_ISO, ABSTRACT_REVISIONS_UNTIL_ISO, EVENT_FACTS, EVENT_GATES,
  PRESENTER_DEADLINE_ISO,
} from '../config/event.js';

// The one list of statuses and decisions. database/abstract-workflow.sql checks the same names, and
// server/abstractWorkflow.ts holds the rules for moving between them.
export const statuses = ['Submitted', 'With faculty', 'Returned', 'Accepted (oral)', 'Accepted (e-poster)', 'Rejected', 'Withdrawn'] as const;
export type Status = typeof statuses[number];
export const decisions = ['Accepted (oral)', 'Accepted (e-poster)', 'Returned', 'Rejected'] as const satisfies readonly Status[];
export type Decision = typeof decisions[number];
export const isAccepted = (status: Status) => status.startsWith('Accepted');
/** A decision that is final for the author. Only a coordinator can reopen it. */
export const isDecided = (status: Status) => isAccepted(status) || status === 'Rejected';
/** Nobody has to do anything more. */
export const isFinal = (status: Status) => isDecided(status) || status === 'Withdrawn';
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

/** Worked out from the presenter's registration and its payment each time it is read. Never stored, and never sent to faculty. */
export type PresenterStatus = 'Not registered' | 'Registered, unpaid' | 'Paid after deadline' | 'Paid';

/**
 * What faculty may see. No author, institution, email or attachment, and nothing about a presenter: `version` leaves out
 * the steps about one, so nobody can tell from it that there was any.
 */
export interface FacultyRow {
  id: number;
  title: string;
  category: string;
  preferred_format: string;
  status: Status;
  version: number;
  assigned_at: string;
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
  presenter_status: PresenterStatus;
  /** A later date for the presenter of this abstract. Null: the date for everyone. See presentBy(). */
  present_by: string | null;
}

/** One line of the coordinators' list. Only what the list shows: the email comes with the opened abstract. */
export interface CoordinatorRow extends Omit<Submission, 'body' | 'feedback' | 'email'> {
  /** From the presenter's registration. Null: none linked. */
  presenter_name: string | null;
  assignee_id: number | null;
  assignee_name: string | null;
  /** False when the assigned person has been deactivated and the abstract needs someone else. */
  assignee_active: boolean | null;
  assigned_at: string | null;
}
export type AbstractEvent = 'imported' | 'submitted' | 'resubmitted' | 'assigned' | 'reassigned'
  | 'returned' | 'accepted' | 'rejected' | 'handed back' | 'reopened' | 'presenter' | 'extended' | 'withdrawn' | 'restored';
export interface HistoryEntry {
  version: number;
  event: AbstractEvent;
  status: Status;
  actor: string | null;
  assignee: string | null;
  /** The registered presenter at that version. */
  presenter: string | null;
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
  email: string;
  presenter_category: string | null;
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
  event: AbstractEvent | AccountEvent | 'reminder';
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
  /** Of these, kept for decisions, withdrawals and presenter reminders. */
  reserved: number;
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

export const indianDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' });
/** '2027-09-07': the day it is in India. */
export const indianDay = (time: number) => new Date(time).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
/** Why no new abstract can be sent, for the page and for the server's refusal. */
export function closedMessage(submissionDates: SubmissionWindow) {
  if (submissionDates === 'early') return `Abstract submission opens on ${indianDate(ABSTRACT_OPENS_ISO)}.`;
  if (submissionDates === 'over') return `Abstract submission closed on ${indianDate(ABSTRACT_DEADLINE_ISO)}.`;
  return 'New abstracts are not being accepted.';
}

/** Last moment to confirm the presenter of an accepted abstract. */
export const presentBy = (extended: string | null) => extended ?? PRESENTER_DEADLINE_ISO;
/** Checked by the server when a presenter is confirmed. A date that cannot be read is over. */
export const presenterDateOver = (extended: string | null, now = Date.now()) => !(now <= Date.parse(presentBy(extended)));
/** The end of that day in India, or null if the day is not a later date for a presenter, before the meeting. */
export function extendedDate(day: string, now = Date.now()) {
  const end = Date.parse(day + 'T23:59:59.999+05:30');
  // '2027-09-31' would silently become 1 October.
  const real = !Number.isNaN(end) && indianDay(end) === day;
  return real && end > Date.parse(PRESENTER_DEADLINE_ISO) && end >= now && end < Date.parse(EVENT_FACTS.meetingStartIso) ? new Date(end).toISOString() : null;
}

/** The first and last day that extendedDate() takes, for the date field of the coordinators. */
export const extensionDays = (now = Date.now()) => {
  const day = 86400000;
  return { min: indianDay(Math.max(now, Date.parse(PRESENTER_DEADLINE_ISO) + day)), max: indianDay(Date.parse(EVENT_FACTS.meetingStartIso) - day) };
};

/** Full days until the last day for telling authors: 0 on that day, negative after it. Null: no date. */
export function daysToNotify(now = Date.now(), by = ABSTRACT_NOTIFY_BY_ISO) {
  return by ? Math.floor((Date.parse(by) - now) / 86400000) : null;
}
export const notifyDate = () => indianDate(ABSTRACT_NOTIFY_BY_ISO);
