import { EVENT_GATES } from '../config/event.js';
import { CERTIFICATE_FORMATS, certificateFormat } from '../config/certificate.js';
import type { Status } from './abstracts.js';

export const delegateDashboardOpen = () => EVENT_GATES.delegateDashboardOpen;

// ---------- Updates ----------

// database/delegates.sql has the same labels, formats and limits.
export const updateLabels = ['Update', 'Promotion'] as const;
export type UpdateLabel = typeof updateLabels[number];
export const TITLE_LIMIT = 150;
export const BODY_LIMIT = 5000;
export const UPDATES_PER_PAGE = 10;

/** The only content types a file is ever sent with. */
export const FILE_TYPES = { ...CERTIFICATE_FORMATS, webp: 'image/webp' } as const;
export type FileFormat = keyof typeof FILE_TYPES;
export const FILE_MAX_BYTES = 2 * 1024 * 1024;
export const FILE_RULE = 'a PDF, JPG, PNG or WebP file up to 2 MB';

/** Decided by how the file starts, never by its name. Undefined for any other kind, or one that is too large. */
export function fileFormat(bytes: Uint8Array): FileFormat | undefined {
  if (bytes.length > FILE_MAX_BYTES) return undefined;
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  return text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP' ? 'webp' : certificateFormat(bytes);
}

export interface UpdateFile { format: FileFormat; size: number }

/** What a delegate gets. The file itself comes from its own address. */
export interface DelegateUpdate {
  id: number;
  label: UpdateLabel;
  title: string;
  body: string;
  version: number;
  published_at: string;
  edited_at: string | null;
  file: UpdateFile | null;
}
export interface UpdateEvent { event: 'published' | 'edited' | 'removed'; actor: string; created_at: string; title: string; body: string; label: UpdateLabel }
export interface CoordinatorUpdate extends DelegateUpdate {
  removed_at: string | null;
  history: UpdateEvent[];
}
export interface Page<T> { posts: T[]; more: boolean }

/**
 * Plain text cut into words and web links. Only complete http and https addresses become links, so a
 * `javascript:` address stays text. A full stop or bracket after an address is not part of it.
 */
export function textParts(text: string): { text: string; link?: string }[] {
  return text.split(/(https?:\/\/[^\s<>"]+)/i).flatMap((part, i) => {
    if (i % 2 === 0) return part ? [{ text: part }] : [];
    const address = part.replace(/[.,;:!?'’)\]]+$/, '');
    const rest = part.slice(address.length);
    if (!URL.canParse(address)) return [{ text: part }];
    return [{ text: address, link: new URL(address).href }, ...(rest ? [{ text: rest }] : [])];
  });
}

// ---------- The delegate's own page ----------

export type PaymentStatus = 'unverified' | 'pending' | 'paid' | 'partially_refunded' | 'refunded';
// Who counts as registered: server/registered.ts. Everyone else who can sign in gets the limited view.

/** In the limited view only what the payment step needs, so no name or date. */
export interface UnpaidRegistration { reference: string; category: string; payment: PaymentStatus }
export interface OwnRegistration extends UnpaidRegistration { name: string; registered_at: string }
export interface OwnAbstract { number: number; title: string; status: Status; feedback: string }

/** `email` is the mailbox that signed in. `abstracts` is null while the abstract portal is closed or its tables are missing. */
export type MyConference =
  | { signedIn: false }
  | { signedIn: true; view: 'limited'; email: string; registrations: UnpaidRegistration[]; abstracts: OwnAbstract[] | null }
  | { signedIn: true; view: 'full'; email: string; registrations: OwnRegistration[]; abstracts: OwnAbstract[] | null; updates: Page<DelegateUpdate> };
