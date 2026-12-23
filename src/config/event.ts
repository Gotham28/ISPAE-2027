// Single source of truth for ISPAE 2027 open/published switches and core event facts (P0.2).
// No imports: the server and the API functions import this file too.
// Every value is copied from the existing data files or AGENTS.md §4. Only meetingDates, the venue
// lines and hosts are AGENTS.md §4 facts. `petDates` (and `meetingStartIso`, derived from the dates)
// are NOT §4 facts: the PET dates come from the organisers' brochure and stay provisional until
// confirmed (see `EVENT_2027` in src/config/provenance.ts). Never replace a switch with `true` until
// the organisers have approved the matching content (AGENTS.md §5.2, §5.5).

export interface EventGates {
  /** Allow delegate registration requests. Fees and payment are separate from this form. */
  readonly registrationOpen: boolean;
  /** The abstract portal works: status checks, revisions and staff review. Closed, the server refuses everything. */
  readonly abstractPortalOpen: boolean;
  /** New abstracts are accepted, while the portal is open. Needs scientific dates and rules. */
  readonly abstractSubmissionsOpen: boolean;
  /** Fee amounts, windows and offers are shown. */
  readonly tariffsPublished: boolean;
  /** Terms and conditions text is shown instead of a status line. */
  readonly termsPublished: boolean;
  /** The welcome letter loses its draft label. */
  readonly welcomePublished: boolean;
  /** The abstract guidelines lose their draft label. */
  readonly abstractGuidelinesPublished: boolean;
}

export const EVENT_GATES: EventGates = {
  registrationOpen: false,
  abstractPortalOpen: false,
  abstractSubmissionsOpen: false,
  tariffsPublished: false,
  termsPublished: false,
  welcomePublished: false,
  abstractGuidelinesPublished: false,
};

/**
 * Last moment for new abstracts, checked on the server, e.g. '2027-06-30T23:59:59+05:30'. Empty: no
 * deadline. Revisions of returned abstracts continue after it. Set the wording in ABSTRACT_GUIDELINES too.
 */
export const ABSTRACT_DEADLINE_ISO: string = '';

export const EVENT_FACTS = {
  meetingDates: '15–17 October 2027',
  petDates: '12–15 October 2027',
  /** Opening of the main meeting, in IST. */
  meetingStartIso: '2027-10-15T00:00:00+05:30',
  venueShort: 'Hotel Udayasamudra, Kovalam',
  venueFull: 'Hotel Udayasamudra, Kovalam, Thiruvananthapuram, Keralam, India',
  hosts: 'KAPE & IAP TVM',
} as const;
