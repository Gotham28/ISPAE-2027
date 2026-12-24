import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requirePaymentTestDatabaseEnv, validateTestDatabaseUrl } from './paymentTestDatabase.mjs';

const valid = 'postgresql://fixture:secret@127.0.0.1:5432/ispae_test';

test('accepts PostgreSQL loopback URLs and returns a parsed URL', () => {
  assert.equal(validateTestDatabaseUrl(valid).hostname, '127.0.0.1');
  assert.equal(validateTestDatabaseUrl('postgres://fixture@localhost/test').protocol, 'postgres:');
});

test('rejects missing, invalid protocol, remote hosts and database overrides without printing the DSN', () => {
  const cases = [
    [undefined, /required/],
    ['mysql://fixture@127.0.0.1/test', /PostgreSQL protocol/],
    ['postgres://fixture@db.example.test/test', /loopback host/],
    [`${valid}?options=-csearch_path%3Dpublic`, /override parameters/],
    [`${valid}?host=remote.example`, /override parameters/],
    [`${valid}?dbname=production`, /override parameters/],
    [`${valid}?other=value`, /query parameters/],
    [`${valid}#fragment`, /fragment/],
    ['postgres://fixture@127.0.0.1/', /name a test database/],
  ];
  for (const [value, expected] of cases) {
    assert.throws(() => validateTestDatabaseUrl(value), error => {
      assert.match(error.message, expected);
      assert.ok(!error.message.includes('secret'));
      return true;
    });
  }
});

test('requires both local databases for a complete run and allows separate fixtures', () => {
  const other = 'postgres://localhost/payments_test';
  const result = requirePaymentTestDatabaseEnv({ TEST_DATABASE_URL: valid, ISPAE_TEST_DATABASE_URL: other });
  assert.equal(result.testUrl.href, valid);
  assert.equal(result.ispaeUrl.href, other);
  assert.throws(() => requirePaymentTestDatabaseEnv({ TEST_DATABASE_URL: valid }), /ISPAE_TEST_DATABASE_URL is required/);
  assert.throws(() => requirePaymentTestDatabaseEnv({ ISPAE_TEST_DATABASE_URL: valid }), /TEST_DATABASE_URL is required/);
  assert.throws(() => requirePaymentTestDatabaseEnv({ TEST_DATABASE_URL: valid + '?host=remote.invalid', ISPAE_TEST_DATABASE_URL: valid }), /override parameters/);
});
