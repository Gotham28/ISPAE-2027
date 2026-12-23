// Accounts from the command line: the first coordinators, and access for anyone lost or locked out.
// Coordinators invite and deactivate faculty in the browser.
import { createHash, randomBytes } from 'node:crypto';
import { Client } from 'pg';

const [action, address, ...words] = process.argv.slice(2);
const email = address?.trim().toLowerCase();
const name = words.join(' ').trim();
const origin = process.env.ISPAE_ORIGIN || 'http://localhost:4187';
if (!['invite', 'revoke'].includes(action) || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (action === 'invite' && !name)) {
  console.error('Usage: npm run reviewer -- invite coordinator@example.org "Full name"');
  console.error('       npm run reviewer -- revoke person@example.org');
  process.exit(1);
}
if (!process.env.DATABASE_URL || new URL(origin).origin !== origin ||
    !(origin.startsWith('https://') || new URL(origin).hostname === 'localhost')) {
  console.error('Check DATABASE_URL and ISPAE_ORIGIN.');
  process.exit(1);
}
const db = new Client({ connectionString: process.env.DATABASE_URL });
try {
  await db.connect();
  if (action === 'invite') {
    const code = randomBytes(24).toString('base64url');
    const hash = createHash('sha256').update(code).digest('hex');
    const result = await db.query(`
      INSERT INTO ispae_2027.reviewers AS person (origin, email, name, role, invite_hash, invite_until)
      VALUES ($1, $2, $3, 'coordinator', $4, now() + interval '7 days')
      ON CONFLICT (origin, email) DO UPDATE SET
        name=excluded.name, active=true, invite_hash=excluded.invite_hash, invite_until=excluded.invite_until
      WHERE person.role='coordinator' AND person.credential_id IS NULL`, [origin, email, name, hash]);
    if (result.rowCount) {
      console.log('Coordinator invitation for', email, 'at', origin + '/abstracts');
      console.log('Share privately. Single use, valid for 7 days:', code);
    } else {
      console.error('This email already has a passkey or a faculty account. Revoke a lost passkey first; use another email for a second role.');
      process.exitCode = 1;
    }
  } else {
    // Deactivate, never delete: the history keeps the person's name.
    const result = await db.query(`
      WITH person AS (
        UPDATE ispae_2027.reviewers
        SET active=false, credential_id=NULL, public_key=NULL, counter=0, invite_hash=NULL, invite_until=NULL
        WHERE origin=$1 AND email=$2 AND active RETURNING id
      ), ended AS (DELETE FROM ispae_2027.review_sessions USING person WHERE reviewer_id=person.id)
      SELECT id FROM person`, [origin, email]);
    console.log(result.rowCount ? 'Access, passkey, invitation and sessions ended.' : 'No active account with this email.', origin);
  }
} catch {
  console.error('Unable to manage accounts. Check the database connection and schema.');
  process.exitCode = 1;
} finally {
  await db.end();
}
