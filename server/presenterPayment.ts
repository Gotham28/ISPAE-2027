import { ACCOMPANYING } from '../src/config/registration.js';
import { presentBy } from '../src/data/abstracts.js';
import { registeredSql } from './registered.js';

const configured = Date.parse(presentBy(null));
const defaultDeadline = Number.isFinite(configured) ? `to_timestamp(${configured / 1000})` : "'-infinity'::timestamptz";

// Queries use "a" for the abstract. Compare instants against the configured IST deadline or its extension.
export const effectivePresenterDeadline = `coalesce(a.present_by, ${defaultDeadline})`;
/** Who may present: anyone who is registered (registered.ts), except an accompanying person. Takes the alias of a registration. */
export const mayPresent = (reg: string) => `(${registeredSql(reg)} AND ${reg}.category <> '${ACCOMPANYING}')`;
// The pages and the emails both use these. The payment list says only when the organisers were paid, never whether.
// For someone they confirmed by hand the earlier date counts: a second payment online does not make the first one late.
const online = "(to_jsonb(reg)->>'paid_at')::timestamptz";
const byHand = "(to_jsonb(reg)->>'manual_payment_confirmed_at')::timestamptz";
const listed = `(SELECT paid.paid_at FROM ispae_2027.paid_registrations paid WHERE paid.registration_id=reg.id AND paid.source <> 'razorpay')`;
const paidAt = `CASE WHEN ${byHand} IS NULL THEN coalesce(${online}, ${listed}) ELSE least(${online}, coalesce(${listed}, ${byHand})) END`;
const presenter = `SELECT 1 FROM public.registrations reg WHERE reg.id=a.registration_id AND ${mayPresent('reg')}`;
export const presenterPaid = `EXISTS (${presenter})`;
export const presenterPaidOnTime = `EXISTS (${presenter} AND ${paidAt} <= ${effectivePresenterDeadline})`;
