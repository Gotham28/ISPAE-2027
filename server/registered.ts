import { LIVE_TEST } from '../src/config/registration.js';

// The one rule for who is registered (developer decision, 2027-01-01): a person whose payment is confirmed, or whom the
// organisers added as paid. A saved row that is not paid is an unfinished registration: nobody calls or counts it as
// registered. The organisers' ₹10 gateway test is never a registration.

const PAID = ['paid', 'partially_refunded'];

export const isRegistered = (row: { payment_status?: string | null; category: string }) =>
  PAID.includes(row.payment_status ?? '') && row.category !== LIVE_TEST;

// Both take the alias of a `registrations` row. A database from before db/payments.sql has no payment_status: there
// nobody is registered, and the query still works.
const status = (row: string) => `to_jsonb(${row})->>'payment_status'`;

/** The same rule in SQL. True or false, never null. */
export const registeredSql = (row: string) =>
  `(coalesce(${status(row)}, '') IN (${PAID.map(value => `'${value}'`).join(', ')}) AND ${row}.category <> '${LIVE_TEST}')`;

/** Started, never paid, and can still pay. Not the opposite of registered: a refunded or unverified person is neither. */
export const unfinishedSql = (row: string) => `(coalesce(${status(row)}, 'pending')='pending' AND ${row}.category <> '${LIVE_TEST}')`;
