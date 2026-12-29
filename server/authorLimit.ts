import type { PoolClient } from 'pg';
import { REJECTED_ABSTRACTS_COUNT } from '../src/config/event.js';
import type { Status } from '../src/data/abstracts.js';
import { mailbox } from './registerHandler.js';

// How many abstracts one author has, in one place: a submission and a coordinator who brings one back share these rules.

/** Whether an abstract with this status takes one of its author's places. The query below says the same. */
export const isCounted = (status: Status) => status !== 'Withdrawn' && (REJECTED_ABSTRACTS_COUNT || status !== 'Rejected');

/** Until the end of the transaction, no other request can take a place of this mailbox. Take it before you count. */
export async function lockMailbox(client: PoolClient, email: string) {
  await client.query(`SELECT pg_advisory_xact_lock(2028, hashtext(${mailbox('$1::text')}))`, [email]);
}

/** The places this mailbox has taken, with every change of this transaction. */
export async function placesTaken(client: PoolClient, email: string) {
  const { rows: [{ taken }] } = await client.query<{ taken: number }>(`
    SELECT count(*)::int AS taken FROM ispae_2027.abstracts
    WHERE ${mailbox('email')} = ${mailbox('$1::text')} AND status<>'Withdrawn' AND ($2 OR status<>'Rejected')`,
    [email, REJECTED_ABSTRACTS_COUNT]);
  return taken;
}
