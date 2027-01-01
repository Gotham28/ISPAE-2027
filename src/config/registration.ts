/** Pays for a guest, not a delegate: no designation or institution, and never the presenter of an abstract. */
export const ACCOMPANYING = 'Accompanying Person';

/** Trainees and postgraduates. They upload a certificate from their Head of Department. */
export const TRAINEE = 'Trainees / PGs';

// Kept out of delegate categories and the published tariff table.
export const LIVE_TEST = 'Test';
export const LIVE_TEST_PAISE = 1000;

export const categories = [
  'ISPAE Member',
  'Non ISPAE Member',
  TRAINEE,
  'International Delegates',
  'Pediatricians and Physicians (1-day)',
  ACCOMPANYING,
];

export const meals = ['Veg', 'Non Veg'];

/**
 * Registered, as the server says. A server from before that answer existed sends none, after a rollback for example:
 * then the payment status decides, so that nobody who has paid is shown as not registered.
 */
export const showsRegistered = (entry: { registered?: boolean; status: string; category: string }) =>
  entry.registered ?? (entry.category !== LIVE_TEST && ['paid', 'partially_refunded', 'manually_paid'].includes(entry.status));

export interface RegistrationSummary {
  referenceCode: string;
  name: string;
  email: string;
  category: string;
  createdAt: string;
  /** Paid, or added by the organisers (server/registered.ts). Otherwise this is an unfinished registration. */
  registered?: boolean;
  /** An email with the reference follows if the payment does not. Absent when looking a record up. */
  emailing?: boolean;
}
