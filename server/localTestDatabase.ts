/** Only the test fixtures import this. Do not pass connection options to pg. */
export function localTestDatabase(value: string | undefined) {
  if (!value) return undefined;
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !['postgres:', 'postgresql:'].includes(url.protocol)
    || !['localhost', '127.0.0.1'].includes(url.hostname)
    || !/^\/[a-z0-9_-]*test[a-z0-9_-]*$/i.test(url.pathname)
    || url.search || url.hash) {
    throw new Error('TEST_DATABASE_URL must name a local PostgreSQL test database without options.');
  }
  return url.href;
}
