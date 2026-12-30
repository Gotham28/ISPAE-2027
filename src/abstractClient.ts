import { useState } from 'react';
import { maxDocumentBytes } from './data/abstracts';

/** The server did not say whether the change was saved. */
class Unclear extends Error {}
/** Someone else changed it first, or it is no longer there for this person. */
export class OutOfDate extends Error {}

export async function request<T>(action: string, data: object = {}): Promise<T> {
  const response = await fetch('/api/abstracts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...data, action }),
  });
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Unclear('The abstract service is unavailable. Try again shortly.');
  }
  const result = await response.json().catch(() => {
    throw new Unclear('The answer was cut off. Check your connection and retry.');
  });
  if (response.status === 401) window.dispatchEvent(new Event('review-session-ended'));
  if (!response.ok) {
    const message = result.error || 'Request failed. Try again shortly.';
    throw response.status >= 500 ? new Unclear(message)
      : response.status === 409 || response.status === 404 ? new OutOfDate(message) : new Error(message);
  }
  return result;
}

export function useRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** A change may have been saved without a clear answer. Stays true until a task succeeds. */
  const [unclear, setUnclear] = useState(false);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
      setUnclear(false);
    } catch (err) {
      if (err instanceof TypeError || err instanceof Unclear) setUnclear(true);
      setError(err instanceof Error && !(err instanceof TypeError)
        ? err.message : 'Connection interrupted. Check your connection and retry.');
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, unclear, run };
}

/** For the `ref` of an opened abstract: bring it into view and move the keyboard there. */
export function showOpened(element: HTMLElement | null) {
  element?.scrollIntoView({ block: 'start', behavior: 'instant' });
  element?.focus({ preventScroll: true });
}

/** For the `ref` of a question that replaces the button that asked for it. */
export function focusHere(element: HTMLElement | null) {
  element?.focus();
}

/**
 * Texts not sent yet. They outlive the session, a tab change and Back, for one person, abstract and version.
 * Kept in this page's memory only. Another person who signs in here never gets them.
 */
const drafts = { owner: 0, texts: new Map<string, string>() };
export function draftsOf(owner: number) {
  if (drafts.owner !== owner) {
    drafts.owner = owner;
    drafts.texts.clear();
  }
  return drafts.texts;
}

export const shortDate = (value: string) =>
  new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export function download(name: string, content: BlobPart) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content]));
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export async function readAttachment(file: File) {
  if (!file.name) return {};
  const format = file.name.split('.').pop()?.toLowerCase();
  if (!file.size || file.size > maxDocumentBytes || !['pdf', 'docx'].includes(format ?? '')) {
    throw new Error('Choose a PDF or DOCX file up to 2 MB.');
  }
  return { format, document: await readBase64(file) };
}

export function readBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Unable to read this attachment.'));
    reader.readAsDataURL(file);
  });
}
