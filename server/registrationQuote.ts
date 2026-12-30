import { currentTariffWindow, TARIFFS } from '../src/data/landing.js';
import { LIVE_TEST, LIVE_TEST_PAISE } from '../src/config/registration.js';
import { feesOpen, liveTestEnabled } from './paymentPolicy.js';

/** Preview the published fee. Order creation must reprice using server time. */
export function registrationQuote(category: string, now = new Date()) {
  if (category === LIVE_TEST) {
    if (!liveTestEnabled()) return { available: false, reason: 'test_closed' } as const;
    return {
      available: true, category, period: 'gateway-test', amountPaise: LIVE_TEST_PAISE,
      currency: 'INR', gstIncluded: false,
    } as const;
  }
  const row = TARIFFS.rows.find(item => item.registrationCategory === category);
  if (!row) return { available: false, reason: 'unknown_category' } as const;

  const period = currentTariffWindow(now);
  if (!feesOpen()) return { available: false, reason: 'registration_closed' } as const;
  // After the last announced period the next fee is still to come.
  if (!period) return { available: false, reason: 'fee_pending' } as const;
  const fee = row.fees[period.id];
  if (fee?.amount == null) return { available: false, reason: 'fee_pending' } as const;
  // The fee is known, but only rupees can be paid online. The delegate still sees the amount.
  if (row.currency !== 'INR') {
    return {
      available: false, reason: 'currency_pending', category, period: period.id,
      amountMinor: fee.amount * 100, currency: row.currency, gstIncluded: fee.gst === 'incl',
    } as const;
  }

  // Only GST-inclusive INR prices are unambiguous for online payment.
  if (fee.gst !== 'incl') return { available: false, reason: 'tax_policy_pending' } as const;
  return {
    available: true,
    category,
    period: period.id,
    validThroughIST: period.until,
    amountPaise: fee.amount * 100,
    currency: row.currency,
    gstIncluded: true,
  } as const;
}
