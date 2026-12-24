import { describe, expect, it } from 'vitest';
import { createPaymentReportSession } from './paymentReportSession';

describe('payment report session', () => {
  it('rejects a request that finishes after sign-out or expiry', () => {
    const session = createPaymentReportSession();
    const request = session.begin();

    session.invalidate();

    expect(session.isCurrent(request)).toBe(false);
    expect(session.isCurrent(session.begin())).toBe(true);
  });
});
