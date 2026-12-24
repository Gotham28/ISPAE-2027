const allowedProtocols = new Set(['postgres:', 'postgresql:']);
const loopbackHosts = new Set(['127.0.0.1', 'localhost']);
const forbiddenParameters = new Set(['host', 'hostaddr', 'port', 'dbname', 'database', 'options', 'service', 'passfile', 'sslmode']);

export function validateTestDatabaseUrl(value, label = 'ISPAE_TEST_DATABASE_URL') {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${label} is required for payment integration tests.`);
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} must be a valid PostgreSQL URL for a loopback test database.`);
  }

  if (!allowedProtocols.has(url.protocol)) {
    throw new Error(`${label} must use the PostgreSQL protocol.`);
  }
  if (!loopbackHosts.has(url.hostname.toLowerCase())) {
    throw new Error(`${label} must point to a loopback host.`);
  }
  if (!url.pathname || url.pathname === '/') {
    throw new Error(`${label} must name a test database.`);
  }
  if (url.hash || url.search) {
    const hasForbidden = [...url.searchParams.keys()].some(key => forbiddenParameters.has(key.toLowerCase()));
    throw new Error(hasForbidden
      ? `${label} cannot contain PostgreSQL connection override parameters.`
      : `${label} cannot contain query parameters or a fragment.`);
  }
  if (url.port && (!/^\d+$/.test(url.port) || Number(url.port) < 1 || Number(url.port) > 65535)) {
    throw new Error(`${label} must use a valid PostgreSQL port.`);
  }
  return url;
}

export function requirePaymentTestDatabaseEnv(env = process.env) {
  const testUrl = validateTestDatabaseUrl(env.TEST_DATABASE_URL, 'TEST_DATABASE_URL');
  const ispaeUrl = validateTestDatabaseUrl(env.ISPAE_TEST_DATABASE_URL, 'ISPAE_TEST_DATABASE_URL');
  if (!/^\/[a-z0-9_-]*test[a-z0-9_-]*$/i.test(testUrl.pathname)) {
    throw new Error('TEST_DATABASE_URL must name a local PostgreSQL test database.');
  }
  return { testUrl, ispaeUrl };
}

export function requireIspaePaymentTestDatabase(env = process.env) {
  return validateTestDatabaseUrl(env.ISPAE_TEST_DATABASE_URL, 'ISPAE_TEST_DATABASE_URL');
}
