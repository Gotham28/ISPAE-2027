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
