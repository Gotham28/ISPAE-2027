import { ABSTRACT_DEADLINE_ISO, EVENT_GATES } from '../config/event.js';

// The one list of statuses and decisions. database/abstract-workflow.sql checks the same names, and
// server/abstractWorkflow.ts holds the rules for moving between them.
export const statuses = ['Submitted', 'With faculty', 'Returned', 'Accepted (oral)', 'Accepted (e-poster)'] as const;
export type Status = typeof statuses[number];
export const decisions = ['Accepted (oral)', 'Accepted (e-poster)', 'Returned'] as const satisfies readonly Status[];
export type Decision = typeof decisions[number];
export const isAccepted = (status: Status) => status.startsWith('Accepted');

export const presentationFormats = ['Oral or e-poster', 'Oral', 'E-poster'] as const;
/** Same list as ABSTRACT_GUIDELINES.categories, which the server cannot load. A test compares them. */
export const abstractCategories = [
  'A. Diabetes and metabolism',
  'B. Growth and puberty',
  'C. Thyroid, bone and calcium',
  'D. Adrenal, gonads and DSD',
  'E. Other pediatric endocrinology',
] as const;
/** Every one must be ticked. The server checks this too. */
export const declarations = [
  'This is original work with results, not published as a full paper.',
  'All co-authors have approved the abstract and the order of authors.',
  'The abstract contains no information that could identify a patient.',
] as const;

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
  | 'returned' | 'accepted' | 'handed back' | 'reopened';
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

export type Role = 'coordinator' | 'faculty';
export interface ReviewSession {
  expires: string | null;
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

// Both switches are closed until the scientific committee approves rules and dates. They live in
// src/config/event.ts. Closing new submissions leaves status checks, revisions and review running.
export const abstractPortalOpen = () => EVENT_GATES.abstractPortalOpen;
export function acceptsNewAbstracts(now = Date.now(), deadline = ABSTRACT_DEADLINE_ISO) {
  return EVENT_GATES.abstractPortalOpen && EVENT_GATES.abstractSubmissionsOpen
    && (!deadline || now <= Date.parse(deadline));
}
