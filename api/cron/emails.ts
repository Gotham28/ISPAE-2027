import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { emailSettings } from '../../server/email.js';
import { runEmailJobs } from '../../server/emailJobs.js';
import { runPaymentJobs } from '../../server/paymentJobs.js';
import { database } from '../../server/registerHandler.js';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Run twice a day by Vercel (see vercel.json): sends every email that is still waiting, and the reminders of the day. */
export default async function emails(req: IncomingMessage, res: ServerResponse) {
  const answer = (status: number, payload: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
  };
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(digest(req.headers.authorization || ''), digest('Bearer ' + secret))) {
    return answer(401, { ok: false });
  }
  const payments = runPaymentJobs(true).catch(() => console.error('Scheduled payment jobs could not start.'));
  const settings = emailSettings();
  if (!settings) {
    await payments;
    return answer(503, { ok: false, error: 'Email is not set up.' });
  }
  let result: Awaited<ReturnType<typeof runEmailJobs>> = { ok: false };
  try {
    result = await runEmailJobs(database(), settings);
  } catch { // No database address.
    console.error('The email queue could not be processed.');
  }
  await payments;
  answer(result.ok ? 200 : 503, result);
}
