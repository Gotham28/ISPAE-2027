import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import { RequestError } from '../database/reviewerAuth.js';
import { requestLink, requireOwnSite, signIn, signOut } from '../server/delegateAuth.js';
import { myConference, requireFullView } from '../server/delegates.js';
import { publishedFile, publishedUpdates } from '../server/updates.js';
import { database } from '../server/registerHandler.js';
import { delegateDashboardOpen, FILE_TYPES } from '../src/data/updates.js';

const BODY_LIMIT = 4096;

async function readRequest(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new RequestError('Expected JSON.', 415);
  let data = req.body;
  if (data === undefined) {
    const chunks: Buffer[] = [];
    let bytes = 0;
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > BODY_LIMIT) throw new RequestError('Request too large.', 413);
      chunks.push(chunk);
    }
    data = Buffer.concat(chunks).toString();
  }
  if (typeof data === 'string') data = JSON.parse(data);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new RequestError('Invalid request.');
  if (JSON.stringify(data).length > BODY_LIMIT) throw new RequestError('Request too large.', 413);
  return data as Record<string, unknown>;
}

async function act(pool: Pool, req: IncomingMessage, res: ServerResponse): Promise<object> {
  requireOwnSite(req);
  const data = await readRequest(req);
  switch (data.action) {
    case 'link': return requestLink(pool, req, data.email);
    case 'sign-in': return signIn(pool, req, res, data.token);
    case 'sign-out': return signOut(pool, req, res);
    case 'home': return myConference(pool, req);
    case 'updates':
      await requireFullView(pool, req);
      return publishedUpdates(pool, data.before);
  }
  throw new RequestError('Choose a valid action.');
}

/** A picture or PDF of a post. The type comes from our own list, and the browser is told not to guess another. */
async function sendFile(pool: Pool, req: IncomingMessage, res: ServerResponse) {
  requireOwnSite(req, true);
  await requireFullView(pool, req);
  const id = Number(new URLSearchParams(req.url?.split('?')[1]).get('file'));
  const { file, format } = await publishedFile(pool, id);
  res.setHeader('Content-Type', FILE_TYPES[format]);
  res.setHeader('Content-Length', file.length);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Content-Disposition', `${format === 'pdf' ? 'attachment' : 'inline'}; filename="ISPAE-2027-update-${id}.${format}"`);
  // Only in this person's own browser, and only pictures: the page asks for each version of a post by its own address.
  res.setHeader('Cache-Control', format === 'pdf' ? 'no-store' : 'private, max-age=3600');
  res.setHeader('Vary', 'Cookie');
  res.end(file);
}

export default async function delegates(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  try {
    // Before the request or the database is looked at.
    if (!delegateDashboardOpen()) throw new RequestError('This page is not open yet.', 503);
    if (req.method === 'GET') return await sendFile(database(), req, res);
    if (req.method !== 'POST') throw new RequestError('Unsupported request.', 405);
    res.end(JSON.stringify(await act(database(), req, res)));
  } catch (error) {
    const failure = error instanceof RequestError ? error
      : error instanceof SyntaxError ? new RequestError('Invalid request.')
      : new RequestError('This page is unavailable right now. Please try again shortly.', 503);
    // Only the code of a database problem: a message could repeat an address.
    if (failure.status === 503 && !(error instanceof RequestError)) console.error('Delegate request failed.', (error as { code?: unknown })?.code ?? '');
    res.statusCode = failure.status;
    res.end(JSON.stringify({ error: failure.message }));
  }
}
