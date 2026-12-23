import { currentTariffWindow, TARIFFS } from '../src/data/landing.js';
import { feesOpen } from './paymentPolicy.js';

/** Preview the published fee. Order creation must reprice using server time. */
export function registrationQuote(category: string, now = new Date()) {
  const row = TARIFFS.rows.find(item => item.registrationCategory === category);
  if (!row) return { available: false, reason: 'unknown_category' } as const;

  const period = currentTariffWindow(now);
  if (!feesOpen() || !period) {
    return { available: false, reason: 'registration_closed' } as const;
  }
  const fee = row.fees[period.id];
  if (fee?.amount == null) return { available: false, reason: 'fee_pending' } as const;
  if (row.currency !== 'INR') return { available: false, reason: 'currency_pending' } as const;

  // Only GST-inclusive INR prices are unambiguous in the current draft.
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
