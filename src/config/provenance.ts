// Content provenance registry (P0.2). One entry per exported content collection.
// No imports, so any module (including the server) can read it.
//
// approval:
//   approved    facts in AGENTS.md §4 (meeting dates, venue, hosts) and approved interface labels
//   draft       the data itself says draft
//   placeholder "To be announced" content
//   unconfirmed everything else, until the organisers confirm
// Internal record only: none of this is shown on the site.

export type ContentMeta = {
  edition: '2027';
  approval: 'approved' | 'unconfirmed' | 'placeholder' | 'draft';
  source: string;
};

export const CONTENT_COLLECTIONS = [
  // src/data/conference.ts
  'EVENT_2027',
  'FAQ_ITEMS',
  'KERALA_DESTINATIONS',
  'DOWNLOADS_LIST',
  'SECRETARIAT_CONTACT',
  'CONTACTS',
  // src/data/landing.ts
  'WELCOME_2027',
  'ASSOCIATIONS',
  'STATS',
  'ABOUT_CITY',
  'ABSTRACT_GUIDELINES',
  'TARIFFS',
  'TERMS',
  'EVENT_MESSAGING',
  'COMMITTEE_ROLES',
  'COMMITTEES',
  'BOAT_STOPS',
  'UDS_LANDMARK_DISTANCES',
  'REGISTER_CTA_LABEL',
] as const;

export type ContentCollection = (typeof CONTENT_COLLECTIONS)[number];

export const CONTENT_REGISTRY = {
  EVENT_2027: {
    edition: '2027',
    approval: 'unconfirmed',
    source: 'src/data/conference.ts. Meeting dates, venue and hosts come from AGENTS.md §4 (src/config/event.ts); PET dates and venue come from the client brief of 2026-12-27; PET eligibility, fees and registration status text are unconfirmed.',
  },
  FAQ_ITEMS: { edition: '2027', approval: 'unconfirmed', source: 'src/data/conference.ts' },
  KERALA_DESTINATIONS: { edition: '2027', approval: 'unconfirmed', source: 'src/data/conference.ts' },
  DOWNLOADS_LIST: { edition: '2027', approval: 'unconfirmed', source: 'src/data/conference.ts; 2027 poster' },
  SECRETARIAT_CONTACT: { edition: '2027', approval: 'approved', source: 'src/data/conference.ts; phone number from the client brief, 2026-12-27; emails and full host names, 2026-12-31' },
  CONTACTS: { edition: '2027', approval: 'approved', source: 'src/data/conference.ts; client voice notes of 2026-12-30, technical support number from the website team' },

  WELCOME_2027: { edition: '2027', approval: 'draft', source: 'src/data/landing.ts; draft copy for the Organising Committee' },
  ASSOCIATIONS: { edition: '2027', approval: 'approved', source: 'src/data/landing.ts; list from the organisers, logos from each society\'s own website, KAPE\'s from the organisers\' PDF; all six agreed to be shown, confirmed by the organisers\' web team on 29 December 2026; roles are not stated' },
  STATS: { edition: '2027', approval: 'unconfirmed', source: 'src/data/landing.ts; unconfirmed figures are not shown' },
  ABOUT_CITY: { edition: '2027', approval: 'unconfirmed', source: 'src/data/landing.ts; ISPAE Brochure 2.png "Explore Thiruvananthapuram"' },
  ABSTRACT_GUIDELINES: { edition: '2027', approval: 'draft', source: 'src/data/landing.ts; awaiting written approval by the Scientific Committee. The client brief of 2026-12-27 asked for the notice to go, which does not settle the dates or the rules' },
  TARIFFS: { edition: '2027', approval: 'draft', source: 'src/data/landing.ts; early bird fees from the client\'s table of 2026-12-29, who asked for them on the site and expects small changes at most; the other fees are not final' },
  TERMS: { edition: '2027', approval: 'unconfirmed', source: 'Launch approved by KAPE per project owner. Exact refund schedule and allocation of bank charges were not supplied. See src/data/landing.ts.' },
  EVENT_MESSAGING: { edition: '2027', approval: 'approved', source: 'Client brief, 2026-12-27' },
  COMMITTEE_ROLES: { edition: '2027', approval: 'approved', source: 'Client list of 2026-12-29' },
  COMMITTEES: { edition: '2027', approval: 'approved', source: 'Client list of 2026-12-29 and changes of 2026-12-30 and 2026-12-31; portraits from the committee page of ispae2026.com, as the client asked' },
  BOAT_STOPS: { edition: '2027', approval: 'unconfirmed', source: 'Coordinator supplied approximate distances; Poovar road estimate in project travel data; Kerala Tourism resort boat crossing information' },
  UDS_LANDMARK_DISTANCES: { edition: '2027', approval: 'unconfirmed', source: 'Project travel estimates, Mapcarta UDS N304832055 and India Travel Directory Uday Samudra listing' },
  REGISTER_CTA_LABEL: { edition: '2027', approval: 'approved', source: 'src/data/landing.ts; public label derived from the approved registration gate' },
} satisfies Record<ContentCollection, ContentMeta>;
