/** Pays for a guest, not a delegate: no designation or institution, and never the presenter of an abstract. */
export const ACCOMPANYING = 'Accompanying Person';

export const categories = [
  'ISPAE Member',
  'Non ISPAE Member',
  'Trainees / PGs',
  'International Delegates',
  'Pediatricians and Physicians (1-day)',
  'Allied HCPs',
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
