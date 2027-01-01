import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import voice from '../api/voice';
import abstracts from '../api/abstracts';
import delegates from '../api/delegates';
import { handleRegistrationRequest } from './registerHandler';
import { checkPayments } from './paymentCheck';
import { database } from './payments';
import { startPaymentJobs } from './paymentJobs';
import { backgroundEmails } from './email';
import { startEmailJobs } from './emailJobs';

const root = resolve('dist');
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
};

function missing(res: ServerResponse) {
  res.writeHead(404).end('Not found');
}

async function serveWebsite(req: IncomingMessage, res: ServerResponse, path: string) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return missing(res);
  if (!path.startsWith('/') || path.includes('\\') || path.split('/').some(part => part.startsWith('.'))) {
    return missing(res);
  }
  let file = resolve(root, '.' + path, extname(path) ? '' : 'index.html');
  const contentType = types[extname(file)];
  if (!file.startsWith(root + sep) || !contentType) return missing(res);
  let info = await stat(file).catch(() => null);
  if (!info?.isFile() && !extname(path)) {
    // Every page has its own file (scripts/prerender.ts), so this address does not exist.
    file = resolve(root, '404.html');
    info = await stat(file).catch(() => null);
    res.statusCode = 404;
  }
  if (!info?.isFile()) return missing(res);

  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache');
  let start = 0;
  let end = info.size - 1;
  if (contentType.startsWith('video/')) {
    // The scroll-driven homepage film seeks to individual ranges.
    res.setHeader('Accept-Ranges', 'bytes');
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if (range) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
      if (start > end) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + info.size }).end();
        return;
      }
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${info.size}`);
    }
  }
  res.setHeader('Content-Length', end - start + 1);
  if (req.method === 'HEAD' || !info.size) return res.end();
  await pipeline(createReadStream(file, { start, end }), res);
}

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (path === '/api/voice') await voice(req, res);
    else if (path === '/api/abstracts') await abstracts(req, res);
    else if (path === '/api/delegates') await delegates(req, res);
    else if (path.startsWith('/api/')) await handleRegistrationRequest(req, res, () => missing(res));
    else await serveWebsite(req, res, path);
  } catch {
    if (res.headersSent) res.destroy();
    else res.writeHead(400).end('Invalid request.');
  }
});

/** A run of the emails ends within about 36 seconds (runLimit in email.ts). A host that kills sooner loses nothing: what was cut off is due again later. */
const SHUTDOWN_LIMIT_MS = 40_000;

function stopOnSignal(stopJobs: (() => Promise<void>)[]) {
  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    setTimeout(() => {
      console.error('ISPAE stopped before its work had ended.');
      process.exit(1);
    }, SHUTDOWN_LIMIT_MS).unref();
    const closed = new Promise<void>(done => { server.close(() => done()); });
    // Browsers keep connections open between requests. Those would hold the server up.
    const idle = setInterval(() => server.closeIdleConnections(), 250);
    await Promise.all([closed.then(backgroundEmails), ...stopJobs.map(stopJob => stopJob())]);
    clearInterval(idle);
    if (process.env.DATABASE_URL) await database().end();
    process.exit(0);
  }
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
      void stop().catch(() => {
        console.error('ISPAE could not stop cleanly.');
        process.exit(1);
      });
    });
  }
}

async function main() {
  const checkOnly = process.argv.includes('--check-payments');
  if (checkOnly || process.env.PAYMENT_MODE === 'live') {
    const passed = await checkPayments(process.argv.includes('--hosted'), checkOnly, checkOnly);
    if (checkOnly || !passed) {
      if (process.env.DATABASE_URL) await database().end();
      if (!passed) process.exitCode = 1;
      return;
    }
  }
  server.listen(Number(process.env.PORT ?? 4187), process.env.HOST || '127.0.0.1', () => {
    stopOnSignal([startPaymentJobs(), startEmailJobs()]);
    const address = server.address();
    if (address && typeof address === 'object') console.log('ISPAE listening on port', address.port);
  });
}

void main().catch(() => {
  console.error('ISPAE startup failed. Check the payment configuration and database.');
  process.exitCode = 1;
});
