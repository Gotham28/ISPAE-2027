import { createHash, randomBytes } from 'node:crypto';
import { Client } from 'pg';

const [action, address] = process.argv.slice(2);
const email = address?.trim().toLowerCase();
const origin = process.env.ISPAE_ORIGIN || 'http://localhost:4187';
if (!['invite', 'revoke'].includes(action) || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: npm run reviewer -- invite|revoke reviewer@example.org');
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
      INSERT INTO ispae_2027.reviewers AS current_reviewer (origin, email, invite_hash, invite_until)
      VALUES ($1, $2, $3, now() + interval '24 hours')
      ON CONFLICT (origin, email) DO UPDATE SET
        invite_hash=excluded.invite_hash, invite_until=excluded.invite_until
      WHERE current_reviewer.credential_id IS NULL`, [origin, email, hash]);
    if (result.rowCount) {
      console.log('Share privately with', email, 'for', origin + '/abstracts');
      console.log('Single-use invitation, valid for 24 hours:', code);
    } else {
      console.error('Already enrolled. Revoke the old passkey before issuing a replacement.');
      process.exitCode = 1;
    }
  } else {
    const result = await db.query('DELETE FROM ispae_2027.reviewers WHERE origin=$1 AND email=$2', [origin, email]);
    console.log(result.rowCount ? 'Reviewer access and sessions revoked.' : 'No matching reviewer.', origin);
  }
} catch {
  console.error('Unable to manage reviewer access. Check the database connection and schema.');
  process.exitCode = 1;
} finally {
  await db.end();
}
