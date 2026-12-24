// Accounts from the command line: the first coordinators, and access for anyone lost or locked out.
// Coordinators invite and deactivate faculty in the browser.
import { createHash, randomBytes } from 'node:crypto';
import { Client } from 'pg';

const [action, address, ...words] = process.argv.slice(2);
const email = address?.trim().toLowerCase();
const name = words.join(' ').trim();
const origin = process.env.ISPAE_ORIGIN || 'http://localhost:4187';
if (action !== 'list' && (!['invite', 'revoke'].includes(action) || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (action === 'invite' && !name))) {
  console.error('Usage: npm run reviewer -- invite coordinator@example.org "Full name"');
  console.error('       npm run reviewer -- revoke person@example.org');
  console.error('       npm run reviewer -- list');
  process.exit(1);
}
if (!process.env.DATABASE_URL || new URL(origin).origin !== origin ||
    !(origin.startsWith('https://') || new URL(origin).hostname === 'localhost')) {
  console.error('Check DATABASE_URL and ISPAE_ORIGIN.');
  process.exit(1);
}
// The password of a mistyped address can end up in the error, the host or the database name. Show none of them.
const target = URL.canParse(process.env.DATABASE_URL) ? new URL(process.env.DATABASE_URL) : null;
if (!target || !/^postgres(ql)?:$/.test(target.protocol) || !target.hostname || !target.username || target.search.includes('@') || !/^\/[^/@:]+$/.test(target.pathname) || target.hash) {
  console.error('DATABASE_URL is not a valid address. Special characters in the password must be percent-encoded.');
  process.exit(1);
}
console.log('Database:', target.hostname + target.pathname, '· Website:', origin);
const db = new Client({ connectionString: process.env.DATABASE_URL });
const log = (id, event) => db.query('INSERT INTO ispae_2027.account_events (reviewer_id, event) VALUES ($1, $2)', [id, event]);
const endSessions = id => db.query('DELETE FROM ispae_2027.review_sessions WHERE reviewer_id=$1', [id]);
try {
  await db.connect();
  await db.query('BEGIN');
  if (action === 'invite') {
    const code = randomBytes(24).toString('base64url');
    const hash = createHash('sha256').update(code).digest('hex');
    const result = await db.query(`
      INSERT INTO ispae_2027.reviewers AS person (origin, email, name, role, invite_hash, invite_until)
      VALUES ($1, $2, $3, 'coordinator', $4, now() + interval '7 days')
      ON CONFLICT (origin, email) DO UPDATE SET
        name=excluded.name, active=true, invite_hash=excluded.invite_hash, invite_until=excluded.invite_until
      WHERE person.role='coordinator' AND person.credential_id IS NULL RETURNING id`, [origin, email, name, hash]);
    if (result.rowCount) {
      await endSessions(result.rows[0].id);
      await log(result.rows[0].id, 'invited');
      await db.query('COMMIT');
      console.log('Coordinator invitation for', email, 'at', origin + '/abstracts');
      console.log('Share privately. Single use, valid for 7 days:', code);
    } else {
      console.error('This email already has a passkey or a faculty account. Revoke a lost passkey first; use another email for a second role.');
      process.exitCode = 1;
    }
  } else if (action === 'revoke') {
    // Deactivate, never delete: the history keeps the person's name.
    let open = [];
    const result = await db.query(`
      UPDATE ispae_2027.reviewers
      SET active=false, credential_id=NULL, public_key=NULL, counter=0, invite_hash=NULL, invite_until=NULL
      WHERE origin=$1 AND email=$2 AND active RETURNING id`, [origin, email]);
    if (result.rowCount) {
      // A statement of its own, so that it also sees a sign-in that the update had to wait for.
      await endSessions(result.rows[0].id);
      await log(result.rows[0].id, 'deactivated');
      open = (await db.query(`
        SELECT DISTINCT r.email FROM ispae_2027.account_events e JOIN ispae_2027.reviewers r ON r.id=e.reviewer_id
        WHERE e.actor_id=$1 AND e.event='invited' AND r.active AND r.invite_until > now()
          AND NOT EXISTS (SELECT 1 FROM ispae_2027.account_events newer WHERE newer.reviewer_id=r.id AND newer.event='invited' AND newer.id > e.id)
        ORDER BY 1`, [result.rows[0].id])).rows;
    }
    await db.query('COMMIT');
    console.log(result.rowCount ? 'Access, passkey, invitation and sessions ended.' : 'No active account with this email.');
    if (open.length) console.log('Unused invitations this person made. They know the codes, so invite these people again for new ones:', open.map(row => row.email).join(', '));
  } else {
    const people = await db.query(`
      SELECT origin AS website, role, name, email, CASE WHEN NOT active THEN 'deactivated' WHEN credential_id IS NOT NULL THEN 'passkey'
        WHEN invite_until > now() THEN 'invited' ELSE 'invitation expired' END AS state
      FROM ispae_2027.reviewers ORDER BY origin, role, email`);
    console.table(people.rows);
  }
  const stranded = await db.query('SELECT count(*)::int AS n FROM ispae_2027.reviewers WHERE active AND origin<>$1', [origin]);
  if (stranded.rows[0].n) console.log(`${stranded.rows[0].n} active accounts belong to another web address and cannot sign in at ${origin}. Invite them again there.`);
} catch (error) {
  console.error(['42703', '42P01'].includes(error?.code) ? 'This database does not have abstract-workflow.sql yet. Nothing was changed.'
    : 'Unable to manage accounts. Check the database connection and schema.');
  process.exitCode = 1;
} finally {
  await db.end();
}
