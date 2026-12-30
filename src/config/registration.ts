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

export interface RegistrationSummary {
  referenceCode: string;
  name: string;
  email: string;
  category: string;
  createdAt: string;
  /** A confirmation email is on its way. Absent when looking a registration up. */
  emailing?: boolean;
}
