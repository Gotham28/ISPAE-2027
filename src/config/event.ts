// Single source of truth for ISPAE 2027 open/published switches and core event facts (P0.2).
// No imports: the server and the API functions import this file too.
// Every value is copied from the existing data files or AGENTS.md §4. Only meetingDates, the venue
// lines and hosts are AGENTS.md §4 facts. `petDates` (and `meetingStartIso`, derived from the dates)
// are NOT §4 facts: the PET dates come from the organisers' brochure and stay provisional until
// confirmed (see `EVENT_2027` in src/config/provenance.ts). Never replace a switch with `true` until
// the organisers have approved the matching content (AGENTS.md §5.2, §5.5).

export interface EventGates {
  /** Server accepts registrations and the form renders. Needs final fees, GST, gateway and refund rules. */
  readonly registrationOpen: boolean;
  /** Server accepts abstracts and the portal renders. Needs scientific dates and rules. */
  readonly abstractsOpen: boolean;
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
  abstractsOpen: false,
  tariffsPublished: false,
  termsPublished: false,
  welcomePublished: false,
  abstractGuidelinesPublished: false,
};

export const EVENT_FACTS = {
  meetingDates: '15–17 October 2027',
  petDates: '12–15 October 2027',
  /** Opening of the main meeting, in IST. */
  meetingStartIso: '2027-10-15T00:00:00+05:30',
  venueShort: 'Hotel Udayasamudra, Kovalam',
  venueFull: 'Hotel Udayasamudra, Kovalam, Thiruvananthapuram, Keralam, India',
  hosts: 'KAPE & IAP TVM',
} as const;
