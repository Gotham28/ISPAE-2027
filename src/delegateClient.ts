/** The session ended, or there never was one. */
export class SignedOut extends Error {}
/** The server understood and said no: for a link, that it has expired or was used. Asking again does not help. */
export class Refused extends Error {}

/** Asks /api/delegates. The sign-in itself is in a cookie that this page cannot read. */
export async function ask<T>(action: string, data: object = {}): Promise<T> {
  const response = await fetch('/api/delegates', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, action }),
  });
  const result = await response.json().catch(() => {
    throw new Error('This page is unavailable right now. Please try again shortly.');
  });
  if (response.status === 401) throw new SignedOut(result.error);
  if (response.status === 403) throw new Refused(result.error);
  if (!response.ok) throw new Error(result.error || 'This page is unavailable right now. Please try again shortly.');
  return result;
}

const LINK = /^#([A-Za-z0-9_-]{43})$/;
/** The one-time code of an emailed link. It stands after the #, which browsers never send to a server. */
export const linkToken = () => window.location.hash.match(LINK)?.[1] ?? '';
/** Out of the address bar and the history once it has been used. */
export const forgetLink = () => window.history.replaceState(window.history.state, '', window.location.pathname);

/** `version` changes with every edit, so a kept picture is never an old one. */
export const fileAddress = (post: { id: number; version: number }) => `/api/delegates?file=${post.id}&v=${post.version}`;
