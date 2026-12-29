import { ACCOMPANYING } from '../src/config/registration.js';
import { presentBy } from '../src/data/abstracts.js';

const configured = Date.parse(presentBy(null));
const defaultDeadline = Number.isFinite(configured) ? `to_timestamp(${configured / 1000})` : "'-infinity'::timestamptz";

// Queries use "a" for the abstract. Compare instants against the configured IST deadline or its extension.
export const effectivePresenterDeadline = `coalesce(a.present_by, ${defaultDeadline})`;
// A full refund can commit before a locked access row is removed. Manual grants remain independent.
const payment = `SELECT 1 FROM ispae_2027.paid_registrations paid
  JOIN public.registrations reg ON reg.id=paid.registration_id
  WHERE paid.registration_id=a.registration_id AND reg.category <> '${ACCOMPANYING}'
    AND (paid.source <> 'razorpay' OR to_jsonb(reg)->>'payment_status' IN ('paid','partially_refunded'))`;
export const presenterPaid = `EXISTS (${payment})`;
export const presenterPaidOnTime = `EXISTS (${payment} AND (CASE WHEN paid.source='razorpay' THEN (to_jsonb(reg)->>'paid_at')::timestamptz ELSE paid.paid_at END) <= ${effectivePresenterDeadline})`;
