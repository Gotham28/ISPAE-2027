import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIVE_TEST } from '../src/config/registration';
import { localTestDatabase } from './localTestDatabase';
import { isRegistered, registeredSql, unfinishedSql } from './registered';

/** [who, payment_status, category, added by the organisers, registered, unfinished] */
const people = [
  ['paid online', 'paid', 'ISPAE Member', false, true, false],
  ['partly refunded', 'partially_refunded', 'ISPAE Member', false, true, false],
  ['added by the organisers', 'paid', 'ISPAE Member', true, true, false],
  ['a paid guest', 'paid', 'Accompanying Person', false, true, false],
  ['not paid', 'pending', 'ISPAE Member', false, false, true],
  ['not verified', 'unverified', 'ISPAE Member', false, false, false],
  ['fully refunded', 'refunded', 'ISPAE Member', false, false, false],
  ['the paid gateway test', 'paid', LIVE_TEST, false, false, false],
  ['the unpaid gateway test', 'pending', LIVE_TEST, false, false, false],
] as const;

it.each(people)('%s: %s, %s', (_, payment_status, category, _added, registered) => {
  expect(isRegistered({ payment_status, category })).toBe(registered);
});

it('takes a missing or unknown status as not registered', () => {
  for (const payment_status of [undefined, null, '', 'PAID', 'captured']) {
    expect(isRegistered({ payment_status, category: 'ISPAE Member' })).toBe(false);
  }
});

const adminUrl = localTestDatabase(process.env.TEST_DATABASE_URL);

describe.skipIf(!adminUrl)('the same rule in the database', () => {
  const name = 'ispae_registered_test_' + randomUUID().replaceAll('-', '');
  let admin: Client;
  let db: Client;

  beforeAll(async () => {
    admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    const target = new URL(adminUrl!);
    target.pathname = '/' + name;
    db = new Client({ connectionString: target.href });
    await db.connect();
    await db.query(readFileSync('db/schema.sql', 'utf8'));
  });
  afterAll(async () => {
    await db.end();
    await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.end();
  });

  const add = (who: string, category: string) => db.query(`
    INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary)
    VALUES ($1, 'Sample', $1, '9', 'Doctor', 'Hospital', 'Kochi', $2, 'Veg')`, [who, category]);
  const read = async () => (await db.query(
    `SELECT reference_code AS who, ${registeredSql('r')} AS registered, ${unfinishedSql('r')} AS unfinished FROM registrations r ORDER BY id`)).rows;

  it('registers nobody before the payment columns exist', async () => {
    await add('early', 'ISPAE Member');
    expect(await read()).toEqual([{ who: 'early', registered: false, unfinished: true }]);
    await db.query('DELETE FROM registrations');
  });

  it('agrees with the rule in the code for every status', async () => {
    await db.query(readFileSync('db/payments.sql', 'utf8'));
    for (const [who, status, category, added] of people) {
      await add(who, category);
      await db.query('UPDATE registrations SET payment_status=$2, manual_payment_confirmed_at=CASE WHEN $3 THEN now() END WHERE reference_code=$1', [who, status, added]);
    }
    expect(await read()).toEqual(people.map(([who, , , , registered, unfinished]) => ({ who, registered, unfinished })));
  });
});
