import type { Pool } from 'pg';
import { deliver, emailSettings, queueReminders, type EmailSettings } from './email.js';
import { database } from './payments.js';

// The regular email work, in one place: on Vercel the cron route runs it, on a standalone server the timer below.

/** Delete old form counts. Runs after the emails and never stops them. */
async function clearCounts(pool: Pool) {
  try {
    await pool.query("DELETE FROM ispae_2027.form_use WHERE hour < now() - interval '1 day'");
  } catch {
    console.error('Old form counts could not be deleted.');
  }
}

/** Add the presenter reminders that are due, if there are any. Never stops the emails that are waiting. */
async function addReminders(pool: Pool) {
  try {
    await queueReminders(pool);
  } catch {
    console.error('Presenter reminders could not be queued.');
  }
}

/** Add the reminders of the day, send every email that is waiting, and clear old counts. */
export async function runEmailJobs(pool: Pool, settings: EmailSettings) {
  await addReminders(pool);
  try {
    const sent = await deliver(pool, settings);
    const { rows: waiting } = await pool.query<{ status: string; count: number }>(`
      SELECT status, count(*)::int AS count FROM ispae_2027.email_outbox WHERE status NOT IN ('sent', 'dropped') GROUP BY status`);
    if (waiting.length) console.error('Emails not sent yet:', JSON.stringify(waiting));
    return { ok: true, sent, waiting } as const;
  } catch {
    console.error('The email queue could not be processed.');
    return { ok: false } as const;
  } finally {
    await clearCounts(pool);
  }
}

/**
 * For a standalone server, which has no cron route calls: a run now, and the next one a while after each run ends, so
 * two never overlap here. Should another server run at the same time, the claims in the queue keep each email single.
 * Without email settings nothing is queued or sent, as on Vercel. Returns a stop, done when the current run has ended.
 */
export function startEmailJobs(pauseMs = 5 * 60_000) {
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  let current = Promise.resolve();
  async function run() {
    try {
      const settings = emailSettings();
      if (settings && process.env.DATABASE_URL) await runEmailJobs(database(), settings);
    } catch {
      console.error('The regular email work could not run.');
    }
    if (!stopped) timer = setTimeout(() => { current = run(); }, pauseMs).unref();
  }
  current = run();
  return () => {
    stopped = true;
    clearTimeout(timer);
    return current;
  };
}
