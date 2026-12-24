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
    let revoked = [];
    const result = await db.query(`
      UPDATE ispae_2027.reviewers
      SET active=false, credential_id=NULL, public_key=NULL, counter=0, invite_hash=NULL, invite_until=NULL
      WHERE origin=$1 AND email=$2 AND active RETURNING id`, [origin, email]);
    if (result.rowCount) {
      // A statement of its own, so that it also sees a sign-in that the update had to wait for.
      await endSessions(result.rows[0].id);
      await log(result.rows[0].id, 'deactivated');
      // Lock candidate accounts before checking the latest invitation in a fresh snapshot. A replacement
      // from another coordinator may have committed while waiting for one of these account locks.
      const candidates = await db.query(`
        SELECT r.id FROM ispae_2027.reviewers r
        WHERE r.origin=$2 AND r.role='faculty' AND r.active AND r.invite_hash IS NOT NULL AND r.credential_id IS NULL
          AND EXISTS (SELECT 1 FROM ispae_2027.account_events e WHERE e.reviewer_id=r.id AND e.event='invited' AND e.actor_id=$1)
        ORDER BY r.id FOR UPDATE`, [result.rows[0].id, origin]);
      revoked = (await db.query(`
        UPDATE ispae_2027.reviewers r SET active=false, invite_hash=NULL, invite_until=NULL
        WHERE r.id=ANY($2::int[]) AND (
          SELECT e.actor_id FROM ispae_2027.account_events e
          WHERE e.reviewer_id=r.id AND e.event='invited' ORDER BY e.id DESC LIMIT 1
        )=$1 RETURNING r.id, r.email`, [result.rows[0].id, candidates.rows.map(row => row.id)])).rows;
      for (const invitation of revoked) {
        await endSessions(invitation.id);
        await log(invitation.id, 'deactivated');
      }
    }
    await db.query('COMMIT');
    console.log(result.rowCount ? 'Access, passkey, invitation and sessions ended.' : 'No active account with this email.');
    if (revoked.length) console.log('Unused faculty invitations revoked. Invite these people again:', revoked.map(row => row.email).sort().join(', '));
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
