import { EVENT_GATES } from '../config/event.js';

export const decisions = ['Accepted', 'Revision requested', 'Rejected'] as const;
export type Decision = typeof decisions[number];

export interface Submission {
  id: number;
  title: string;
  authors: string;
  institution: string;
  email: string;
  body: string;
  status: 'Submitted' | Decision;
  feedback: string;
  format: 'pdf' | 'docx' | null;
  version: number;
  updated_at: string;
}

export const maxDocumentBytes = 2 * 1024 * 1024;

// Closed until the scientific committee approves rules and dates (P0.1b). The switch lives in src/config/event.ts (P0.2).
export const abstractsOpen = EVENT_GATES.abstractsOpen;
