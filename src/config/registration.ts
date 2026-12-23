export const categories = [
  'ISPAE Member',
  'Non ISPAE Member',
  'Trainees / PGs',
  'International Delegates',
  'Pediatricians and Physicians (1-day)',
  'Allied HCPs',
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
