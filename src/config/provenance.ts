// Content provenance registry (P0.2). One entry per exported content collection.
// No imports, so any module (including the server) can read it.
//
// approval:
//   approved    facts in AGENTS.md §4 (meeting dates, venue, hosts) and approved interface labels
//   draft       the data itself says draft
//   placeholder "To be announced" content
//   provisional everything else, until the organisers confirm
// edition '2026-reference' marks anything imported from ispae2026.com or named *_2026.

export type ContentMeta = {
  edition: '2027' | '2026-reference';
  approval: 'approved' | 'provisional' | 'placeholder' | 'draft';
  source: string;
};

export const CONTENT_COLLECTIONS = [
  // src/data/conference.ts
  'EVENT_2027',
  'SPOTLIGHT_TRACKS',
  'LEADERSHIP_MESSAGES',
  'FAQ_ITEMS',
  'KERALA_DESTINATIONS',
  'TRAVEL_ITINERARIES_2026_REF',
  'ACCOMMODATION_2026_REF',
  'DOWNLOADS_LIST',
  'SECRETARIAT_CONTACT',
  // src/data/faculty.ts
  'PATRONS_AND_LEADERSHIP',
  'INTERNATIONAL_FACULTY',
  'NATIONAL_FACULTY_2026',
  // src/data/programme.ts
  'DAY_1_PROGRAMME',
  'DAY_2_PROGRAMME',
  'WORKSHOPS_2026',
  // src/data/landing.ts
  'WELCOME_2027',
  'STATS',
  'ABOUT_CITY',
  'ABSTRACT_GUIDELINES',
  'TARIFFS',
  'TERMS',
  'EVENT_MESSAGING',
  'COMMITTEE_ROLES',
  'BOAT_STOPS',
  'REGISTER_CTA_LABEL',
] as const;

export type ContentCollection = (typeof CONTENT_COLLECTIONS)[number];

export const CONTENT_REGISTRY = {
  EVENT_2027: {
    edition: '2027',
    approval: 'provisional',
    source: 'src/data/conference.ts. Meeting dates, venue and hosts come from AGENTS.md §4 (src/config/event.ts); PET details and registration status text are provisional.',
  },
  SPOTLIGHT_TRACKS: { edition: '2026-reference', approval: 'provisional', source: 'src/data/conference.ts; mixes 2027 promotion with ispae2026.com workshop reference' },
  LEADERSHIP_MESSAGES: { edition: '2026-reference', approval: 'provisional', source: 'ispae2026.com (Ahmedabad 2026 welcome messages)' },
  FAQ_ITEMS: { edition: '2027', approval: 'provisional', source: 'src/data/conference.ts' },
  KERALA_DESTINATIONS: { edition: '2027', approval: 'provisional', source: 'src/data/conference.ts' },
  TRAVEL_ITINERARIES_2026_REF: { edition: '2026-reference', approval: 'provisional', source: 'ispae2026.com travel PDFs' },
  ACCOMMODATION_2026_REF: { edition: '2026-reference', approval: 'provisional', source: 'ispae2026.com (Hyatt Regency Ahmedabad)' },
  DOWNLOADS_LIST: { edition: '2026-reference', approval: 'provisional', source: 'src/data/conference.ts; 2027 poster plus ispae2026.com PDFs' },
  SECRETARIAT_CONTACT: { edition: '2027', approval: 'provisional', source: 'src/data/conference.ts; contact details to be announced' },

  PATRONS_AND_LEADERSHIP: { edition: '2026-reference', approval: 'provisional', source: 'ispae2026.com' },
  INTERNATIONAL_FACULTY: { edition: '2026-reference', approval: 'provisional', source: 'ispae2026.com' },
  NATIONAL_FACULTY_2026: { edition: '2026-reference', approval: 'provisional', source: 'ispae2026.com' },

  DAY_1_PROGRAMME: { edition: '2026-reference', approval: 'provisional', source: 'ispae2026.com scientific programme' },
  DAY_2_PROGRAMME: { edition: '2026-reference', approval: 'provisional', source: 'ispae2026.com scientific programme' },
  WORKSHOPS_2026: { edition: '2026-reference', approval: 'provisional', source: 'ispae2026.com/workshop.php' },

  WELCOME_2027: { edition: '2027', approval: 'draft', source: 'src/data/landing.ts; draft copy for the Organising Committee' },
  STATS: { edition: '2027', approval: 'provisional', source: 'src/data/landing.ts; unconfirmed figures are not shown' },
  ABOUT_CITY: { edition: '2027', approval: 'provisional', source: 'src/data/landing.ts; ISPAE Brochure 2.png "Explore Thiruvananthapuram"' },
  ABSTRACT_GUIDELINES: { edition: '2027', approval: 'draft', source: 'src/data/landing.ts; awaiting the Scientific Committee' },
  TARIFFS: { edition: '2027', approval: 'provisional', source: 'src/data/landing.ts; collaborator-supplied fees from the 2027 poster, unpublished until confirmed' },
  TERMS: { edition: '2027', approval: 'draft', source: 'src/data/landing.ts; awaiting the Organising Committee' },
  EVENT_MESSAGING: { edition: '2027', approval: 'provisional', source: 'PROJECT_CONTEXT.md:15 (tagline); assets/references/brochure-2026-11-10/ISPAE Invitation.png (theme)' },
  COMMITTEE_ROLES: { edition: '2027', approval: 'placeholder', source: 'src/data/landing.ts; names to be announced' },
  BOAT_STOPS: { edition: '2027', approval: 'provisional', source: 'Developer instruction 2026-12-15; ISPAE Brochure 2.png sights' },
  REGISTER_CTA_LABEL: { edition: '2027', approval: 'approved', source: 'src/data/landing.ts; public label derived from the approved registration gate' },
} satisfies Record<ContentCollection, ContentMeta>;

export function contentTreatment({ approval, edition }: ContentMeta) {
  if (approval === 'placeholder') return 'placeholder';
  if (approval === 'approved') return null;
  if (approval === 'draft') return 'Draft';
  return edition === '2026-reference' ? '2026 reference' : 'Provisional';
}
