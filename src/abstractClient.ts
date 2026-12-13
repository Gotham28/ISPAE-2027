import { useState } from 'react';
import { maxDocumentBytes } from './data/abstracts';

export async function request<T>(action: string, data: object = {}): Promise<T> {
  const response = await fetch('/api/abstracts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...data, action }),
  });
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The abstract service is unavailable. Try again shortly.');
  }
  const result = await response.json();
  if (response.status === 401) window.dispatchEvent(new Event('review-session-ended'));
  if (!response.ok) throw new Error(result.error || 'Request failed. Try again shortly.');
  return result;
}

export function useRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error && !(err instanceof TypeError)
        ? err.message : 'Connection interrupted. Check your connection and retry.');
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, run };
}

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
