// Single source of truth for ISPAE 2027 open/published switches and core event facts (P0.2).
// No imports: the server and the API functions import this file too.
// Every value is copied from the existing data files or AGENTS.md §4. The PET School dates and
// venue were confirmed in the client's content brief of 2026-12-27. Never replace a switch with `true` until
// the organisers have approved the matching content (AGENTS.md §5.2, §5.5).

export interface EventGates {
  /** People can start a registration. They are registered once the payment is confirmed (server/registered.ts). */
  readonly registrationOpen: boolean;
  /** The abstract portal works: status checks, revisions and staff review. Closed, the server refuses everything. */
  readonly abstractPortalOpen: boolean;
  /** New abstracts are accepted, while the portal is open. Needs scientific dates and rules. */
  readonly abstractSubmissionsOpen: boolean;
  /**
   * Delegates can sign in at /my-conference, and coordinators can post updates there. Off, the server refuses both.
   * Needs database/delegates.sql, an approved privacy policy and approved wording.
   */
  readonly delegateDashboardOpen: boolean;
  /** Fee amounts, windows and offers are shown. */
  readonly tariffsPublished: boolean;
  /** Terms and conditions text is shown instead of a status line. */
  readonly termsPublished: boolean;
  /** The welcome letter loses its draft label. */
  readonly welcomePublished: boolean;
  /**
   * The abstract guidelines lose their draft label. Only on written approval of the full rules and all dates by the
   * Scientific Committee: a request to change the page is not one. OPEN QUESTION: 15 or 30 August, 15 or 30 September.
   */
  readonly abstractGuidelinesPublished: boolean;
}

export const EVENT_GATES: EventGates = {
  registrationOpen: true,
  abstractPortalOpen: false,
  abstractSubmissionsOpen: false,
  delegateDashboardOpen: false,
  // Early bird fees only. The server also checks payment readiness and the order pause.
  tariffsPublished: true,
  termsPublished: true,
  welcomePublished: false,
  abstractGuidelinesPublished: false,
};

// Abstract dates from the organisers, 2026-12-23, in India time. The switches above close submissions whatever the
// dates say. An empty value sets no limit. Change the wording in ABSTRACT_GUIDELINES too.

/** First moment for new abstracts, checked on the server. */
export const ABSTRACT_OPENS_ISO: string = '2027-03-01T00:00:00+05:30';
/** Last moment for new abstracts, checked on the server. Revisions continue after it. */
export const ABSTRACT_DEADLINE_ISO: string = '2027-08-15T23:59:59.999+05:30';
/** Last moment for revisions, checked on the server. OPEN QUESTION: the organisers have not given one. */
export const ABSTRACT_REVISIONS_UNTIL_ISO: string = '';
/** Authors should have their decision by then. A reminder for coordinators; it blocks nothing. */
export const ABSTRACT_NOTIFY_BY_ISO: string = '2027-08-31T23:59:59.999+05:30';

/**
 * Last moment for the presenter of an accepted abstract to be registered and paid, checked on the server when a
 * presenter is confirmed. Coordinators can set a later date for one abstract. Nothing is withdrawn by itself.
 */
export const PRESENTER_DEADLINE_ISO: string = '2027-09-15T23:59:59.999+05:30';
/** Days in India on which authors without a paid presenter are reminded. OPEN QUESTION: suggested dates, not confirmed. */
export const PRESENTER_REMINDER_DATES: readonly string[] = ['2027-09-07', '2027-09-13'];

/** Abstracts allowed for one author, counted by email address. Withdrawn ones do not count. */
export const ABSTRACTS_PER_AUTHOR: number = 2;
/** Whether a rejected abstract still counts towards that number. OPEN QUESTION for the organisers. */
export const REJECTED_ABSTRACTS_COUNT: boolean = true;

export const EVENT_FACTS = {
  meetingDates: '15–17 October 2027',
  petDates: '12–15 October 2027',
  petVenue: 'Poovar Island Resort, Poovar',
  /** Opening of the main meeting, in IST. */
  meetingStartIso: '2027-10-15T00:00:00+05:30',
  venueShort: 'Hotel Udayasamudra, Kovalam',
  venueFull: 'Hotel Udayasamudra, Kovalam, Thiruvananthapuram, Keralam, India',
  hosts: 'KAPE & IAP TVM',
} as const;
