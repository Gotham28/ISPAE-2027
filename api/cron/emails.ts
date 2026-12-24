import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { deliver, emailSettings, queueReminders } from '../../server/email.js';
import { runPaymentJobs } from '../../server/paymentJobs.js';
import { database } from '../../server/registerHandler.js';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Delete old form counts. Runs after the emails and never stops them. */
async function clearCounts() {
  try {
    await database().query("DELETE FROM ispae_2027.form_use WHERE hour < now() - interval '1 day'");
  } catch {
    console.error('Old form counts could not be deleted.');
  }
}

/** Add the presenter reminders that are due, if there are any. Never stops the emails that are waiting. */
async function addReminders() {
  try {
    await queueReminders(database());
  } catch {
    console.error('Presenter reminders could not be queued.');
  }
}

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
  await addReminders();
  try {
    const sent = await deliver(database(), settings);
    const waiting = await database().query<{ status: string; count: number }>(`
      SELECT status, count(*)::int AS count FROM ispae_2027.email_outbox WHERE status NOT IN ('sent', 'dropped') GROUP BY status`);
    if (waiting.rowCount) console.error('Emails not sent yet:', JSON.stringify(waiting.rows));
    await clearCounts();
    await payments;
    answer(200, { ok: true, sent, waiting: waiting.rows });
  } catch {
    console.error('The email queue could not be processed.');
    await clearCounts();
    await payments;
    answer(503, { ok: false });
  }
}
