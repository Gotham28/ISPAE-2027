import console from 'node:console';
import process from 'node:process';
import { requirePaymentTestDatabaseEnv } from '../tests/paymentTestDatabase.mjs';

try {
  requirePaymentTestDatabaseEnv();
} catch (error) {
  console.error(`Payment test environment rejected: ${error.message}`);
  process.exitCode = 1;
}
