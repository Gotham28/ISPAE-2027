import { useState } from 'react';
import { maxDocumentBytes } from './data/abstracts';

/** The server did not say whether the change was saved. */
class Unclear extends Error {}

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
  const result = await response.json();
  if (response.status === 401) window.dispatchEvent(new Event('review-session-ended'));
  if (!response.ok) {
    const message = result.error || 'Request failed. Try again shortly.';
    throw response.status >= 500 ? new Unclear(message) : new Error(message);
  }
  return result;
}

export function useRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unclear, setUnclear] = useState(false);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (err) {
      setUnclear(err instanceof TypeError || err instanceof Unclear);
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
  const document = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Unable to read this attachment.'));
    reader.readAsDataURL(file);
  });
  return { format, document };
}
