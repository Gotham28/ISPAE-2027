import { presentBy } from '../src/data/abstracts.js';

const configured = Date.parse(presentBy(null));
const defaultDeadline = Number.isFinite(configured) ? `to_timestamp(${configured / 1000})` : "'-infinity'::timestamptz";

// Queries use "a" for the abstract. Compare instants against the configured IST deadline or its extension.
export const effectivePresenterDeadline = `coalesce(a.present_by, ${defaultDeadline})`;
const payment = 'SELECT 1 FROM ispae_2027.paid_registrations paid WHERE paid.registration_id=a.registration_id';
export const presenterPaid = `EXISTS (${payment})`;
export const presenterPaidOnTime = `EXISTS (${payment} AND paid.paid_at <= ${effectivePresenterDeadline})`;
