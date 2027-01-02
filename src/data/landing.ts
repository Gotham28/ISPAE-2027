// Content for the landing-page sections, abstract guidelines, registration tariffs and terms.
// Anything marked `pending` or `draft` is awaiting the Organising Committee: the page hides it
// or labels it until a real value is filled in here. Never replace a pending value with a guess.

import { ABSTRACT_OPENS_ISO, ABSTRACT_DEADLINE_ISO, ABSTRACT_NOTIFY_BY_ISO, EVENT_FACTS, EVENT_GATES, PRESENTER_DEADLINE_ISO } from '../config/event.js';
import { ACCOMPANYING } from '../config/registration.js';
import { SECRETARIAT_CONTACT, UDS_LANDMARK_DISTANCES } from './conference.js';

/** Opening of the main meeting, in IST. */
export const MEETING_START_ISO: string = EVENT_FACTS.meetingStartIso;

/**
 * Label of every button that leads to the registration page. While registration is closed the page is
 * a status page with the lookup of an existing registration, so the button says so instead of promising a form. Same destination either way.
 */
export const REGISTER_CTA_LABEL: string = EVENT_GATES.registrationOpen ? 'Register Now' : 'Registration updates';

/** Tagline and the smaller line under it, from the client. The tagline may wrap only between its parts. */
export const EVENT_MESSAGING = {
  tagline: ['Growing Stronger,', 'Soaring Higher,', 'Transforming Future'],
  theme: 'Advancing Pediatric Endocrine Care',
};

export type CommitteeMember = { role: string; name: string; photo?: string };

/** The main organisers, also shown on the home page. From the client's list of 2026-12-29. */
export const COMMITTEE_ROLES: CommitteeMember[] = [
  { role: 'Organising Chairperson', name: 'Dr M Vijayakumar', photo: '/images/committee/dr-vijaykumar.jpg' },
  { role: 'Organising Co-Chairperson', name: 'Dr Riaz I', photo: '/images/committee/riyaz.jpg' },
  { role: 'Organising Secretary', name: 'Dr Veena V Nair', photo: '/images/committee/dr-veena.jpg' },
  { role: 'Organising Joint Secretary', name: 'Dr Sheeja M', photo: '/images/committee/sheeja-m.webp' },
  { role: 'Organising Joint Secretary', name: 'Dr Sreejith Kumar K C', photo: '/images/committee/sreejith-kumar-k-c.webp' },
];

/** Portraits by name, for people on several committees. Without one, the page shows initials. */
const PORTRAITS: Record<string, string> = {
  ...Object.fromEntries(COMMITTEE_ROLES.flatMap(({ name, photo }) => photo ? [[name, photo]] : [])),
  'Dr P Raghupathy': '/images/committee/p-raghupathy.webp',
  'Dr PSN Menon': '/images/committee/psn-menon.webp',
  'Dr Vaman Khadilkar': '/images/committee/vaman-khadilkar.webp',
  'Dr Anju Virmani': '/images/committee/anju-virmani.webp',
  'Dr Anurag Bajpai': '/images/committee/anurag-bajpai.webp',
  'Dr Ahila Ayyavoo': '/images/committee/ahila-ayyavoo.webp',
  'Dr Hemchand Prasad': '/images/committee/hemchand-prasad.webp',
  'Dr Reetha G': '/images/committee/reetha-g.webp',
  'Dr Deepa Anirudhan': '/images/committee/deepa-anirudhan.webp',
  'Dr Parvathy L': '/images/committee/parvathy-l.webp',
  'Dr Vijayalakshmi Bhatia': '/images/committee/vijayalakshmi-bhatia.webp',
  'Dr Rajesh T V': '/images/committee/rajesh-t-v.webp',
  'Dr Dhanya S M': '/images/committee/dhanya-s-m.webp',
  'Dr Aashima Dabas': '/images/committee/aashima-dabas.webp',
  'Dr Archana Dayal Arya': '/images/committee/archana-dayal-arya.webp',
  'Dr Mahesh Maheshwari': '/images/committee/mahesh-maheshwari.webp',
  'Dr Praveen K S': '/images/committee/praveen-k-s.webp',
};
const inRole = (role: string, ...names: string[]): CommitteeMember[] =>
  names.map(name => ({ role, name, photo: PORTRAITS[name] }));

/** The name with its closing initials kept on one line: "Kumar K C" never breaks before the C. */
export const unbroken = (name: string) => name.replace(/(?: [A-Z])+$/, initials => initials.replaceAll(' ', '\u00a0'));

/** Every committee, in the client's order. The Scientific Committee is from the client's list of 2027-01-01. */
export const COMMITTEES: { title: string; members: CommitteeMember[] }[] = [
  { title: 'Patrons', members: inRole('Patron', 'Dr PSN Menon', 'Dr P Raghupathy', 'Dr Vijayalakshmi Bhatia') },
  { title: 'Advisors', members: inRole('Advisor', 'Dr Vaman Khadilkar', 'Dr Anju Virmani') },
  { title: 'Organising Committee', members: COMMITTEE_ROLES },
  {
    title: 'Scientific Committee',
    members: [
      ...inRole('Advisor', 'Dr PSN Menon'), ...inRole('Chairperson', 'Dr Anurag Bajpai'),
      ...inRole('Member', 'Dr Archana Dayal Arya', 'Dr Ahila Ayyavoo', 'Dr Mahesh Maheshwari', 'Dr Aashima Dabas',
        'Dr Hemchand Prasad', 'Dr Riaz I', 'Dr Veena V Nair'),
    ],
  },
  { title: 'Workshops', members: inRole('Workshops', 'Dr Rajesh T V', 'Dr Dhanya S M') },
  { title: 'Abstracts and Posters', members: inRole('Abstracts and Posters', 'Dr Deepa Anirudhan') },
  {
    title: 'Website and Promotion',
    members: [...inRole('Website and Promotion', 'Dr Reetha G'), ...inRole('Technical Advisor', 'Dr Praveen K S')],
  },
  {
    title: 'PET Programme',
    members: [...inRole('National Convenor', 'Dr Anurag Bajpai'), ...inRole('Co-Convenor', 'Dr M Vijayakumar'),
      ...inRole('Local Coordinator', 'Dr Parvathy L')],
  },
];

/** The sailing route, in order. `at` is the place along the path (0 to 1). The organisers still have to confirm it. */
export const BOAT_STOPS = [
  {
    id: 'poovar', name: 'Poovar Island Resort', note: 'Backwater resort', distance: `${UDS_LANDMARK_DISTANCES.poovar} from UDS`, at: 0,
    about: 'Where the Neyyar river meets the sea.', image: '/images/trivandrum/poovar-sunset.jpg', focus: '50% 62%',
  },
  {
    id: 'vizhinjam', name: 'Vizhinjam Lighthouse', note: 'Sightseeing', distance: `${UDS_LANDMARK_DISTANCES.vizhinjam} from UDS`, at: 0.2,
    about: 'A red-and-white tower above the harbour, with wide views along the Kovalam coast.', image: '/images/trivandrum/kovalam.jpg', focus: '0%',
  },
  {
    id: 'padmanabhaswamy', name: 'Sree Padmanabhaswamy Temple', note: 'Sightseeing', distance: `${UDS_LANDMARK_DISTANCES.temple} from UDS`, at: 0.4,
    about: 'The city’s landmark temple, in Dravidian style, at the heart of the old fort.', image: '/images/trivandrum/padmanabhaswamy-day.jpg', focus: '50% 38%',
  },
  {
    id: 'napier', name: 'Napier Museum', note: 'Sightseeing', distance: `${UDS_LANDMARK_DISTANCES.napier} from UDS`, at: 0.6,
    about: 'A 19th-century museum of art and natural history in landscaped grounds.', image: '/images/trivandrum/napier.jpg',
  },
  {
    id: 'kanakakunnu', name: 'Kanakakunnu Palace', note: 'Sightseeing', distance: `${UDS_LANDMARK_DISTANCES.kanakakunnu} from UDS`, at: 0.8,
    about: 'A hilltop palace of the Travancore royals, now a venue for the city’s cultural festivals.',
    image: '/images/trivandrum/kanakakunnu.jpg',
  },
  {
    id: 'udayasamudra', name: 'Hotel Udayasamudra (UDS), Kovalam', note: `Biennial Meeting, ${EVENT_FACTS.meetingDates}`, distance: UDS_LANDMARK_DISTANCES.uds, at: 1,
    about: 'Journey’s end, by the sea. Home of the Biennial Meeting.', image: '/images/hotel-udayasamudra.jpg',
  },
] as { id: string; name: string; note: string; distance: string; at: number; about: string; image?: string; focus?: string }[];

export const WELCOME_2027 = {
  draft: !EVENT_GATES.welcomePublished,
  heading: 'Welcome to ISPAE 2027, Keralam!',
  paragraphs: [
    'Dear Colleagues and Friends,',
    'On behalf of the Organizing Committee, we are delighted to invite you to the 10th Biennial Meeting of the Indian Society for Pediatric and Adolescent Endocrinology, to be held in Keralam in October 2027.',
    'Guided by our theme, Growing Stronger, Soaring Higher, and alongside our mascot, Unnikkuttan, we look forward to welcoming you to God\u2019s Own Country for an inspiring blend of cutting-edge pediatric endocrinology, meaningful collaborations, and warm Keralam hospitality. Our committee is busy crafting a comprehensive scientific agenda designed for clinicians, researchers, and global experts alike.',
    'Mark your calendars and stay tuned for the full program schedule. Meet you in October.',
    'Warm regards,',
  ],
  signOff: 'The Organizing Committee',
  signature: 'ISPAE 2027, Keralam',
  /** Fill with real names and roles once confirmed; an empty list shows no signatories. */
  signatories: [] as { name: string; role: string; image?: string }[],
};

/** The six associations the organisers asked to show: three national, then three international. All six agreed to be shown (organisers, 29 December 2026). Their exact roles are not stated. */
export interface Association {
  short: string;
  name: string;
  logo: string;
  width: number;
  height: number;
  /** Compact, clear-background version for the hero. */
  mark?: string;
  /** False until the society has agreed to the use of its logo. */
  confirmed: boolean;
}

export const ASSOCIATIONS: Association[] = [
  { short: 'KAPE', name: 'Kairali Association of Pediatric Endocrinology', logo: '/images/logos/associations/kape.svg', width: 556, height: 532, confirmed: true },
  { short: 'ISPAE', name: 'Indian Society for Pediatric and Adolescent Endocrinology', logo: '/images/logos/associations/ispae.svg', width: 115, height: 115, confirmed: true },
  { short: 'IAP', name: 'Indian Academy of Pediatrics', logo: '/images/logos/associations/iap.webp', mark: '/images/logos/associations/iap-mark.webp', width: 474, height: 159, confirmed: true },
  { short: 'ESPE', name: 'European Society for Paediatric Endocrinology', logo: '/images/logos/associations/espe.svg', mark: '/images/logos/associations/espe-mark.svg', width: 255, height: 33, confirmed: true },
  { short: 'ISPAD', name: 'International Society for Pediatric and Adolescent Diabetes', logo: '/images/logos/associations/ispad.svg', mark: '/images/logos/associations/ispad-clear.webp', width: 200, height: 98, confirmed: true },
  { short: 'APPES', name: 'Asia Pacific Paediatric Endocrine Society', logo: '/images/logos/associations/appes.webp', mark: '/images/logos/associations/appes-clear.webp', width: 840, height: 241, confirmed: true },
];

/** With fewer logos than this, the moving row looks broken, so none are shown. */
const LOGOS_NEEDED = 4;

/** The logos on the home page: the hero, the row and the early downloads all take them from here. */
export function shownAssociations(all = ASSOCIATIONS) {
  const confirmed = all.filter(item => item.confirmed);
  return confirmed.length >= LOGOS_NEEDED ? confirmed : [];
}

export interface Stat {
  value: string;
  label: string;
  /** False until the Organising Committee confirms the figure. Unconfirmed stats are not shown. */
  confirmed: boolean;
}

export const STATS: Stat[] = [
  { value: '10th', label: 'Biennial Meeting of ISPAE', confirmed: true },
  { value: '3', label: 'Days of scientific sessions in Kovalam', confirmed: true },
  { value: '3', label: 'Days of residential PET School training', confirmed: true },
  // Waiting on the Organising Committee: expected delegates and participating countries.
  { value: '', label: 'Delegates expected', confirmed: false },
  { value: '', label: 'Countries represented', confirmed: false },
];

export const ABOUT_CITY = {
  name: 'Thiruvananthapuram',
  tagline: 'The capital of Keralam, between the Arabian Sea and the Western Ghats',
  intro:
    'Thiruvananthapuram, often called Trivandrum, is the capital of Keralam and the meeting’s home city. It is a city of temples, palaces and museums, a short drive from the beaches of Kovalam and the backwaters of Poovar.',
  places: [
    { name: 'Sree Padmanabhaswamy Temple', note: 'The city’s landmark temple, in Dravidian style, at the heart of the old fort.', image: '/images/trivandrum/padmanabhaswamy-day.jpg' },
    { name: 'Napier Museum', note: 'A 19th-century museum of art and natural history in landscaped grounds.', image: '/images/trivandrum/napier.jpg' },
    { name: 'Kovalam', note: 'Crescent beaches and the lighthouse, beside the meeting venue.', image: '/images/trivandrum/kovalam.jpg' },
    { name: 'Poovar', note: 'Where the Neyyar river meets the sea.', image: '/images/trivandrum/poovar-sunset.jpg' },
  ],
  culture: [
    { label: 'Kathakali', text: 'Classical dance-drama with elaborate make-up and costume, performed through gesture and expression.' },
    { label: 'Onam', text: 'Keralam’s harvest festival, celebrated with flower carpets, boat races and the sadya feast.' },
    { label: 'Ayurveda', text: 'The traditional system of medicine, still widely practised across the state.' },
  ],
  food: [
    { label: 'Sadya', text: 'A vegetarian feast served on a banana leaf, ending with payasam.' },
    { label: 'Appam and stew', text: 'Lace-edged rice pancakes with a mild coconut-milk stew.' },
    { label: 'Karimeen pollichathu', text: 'Pearl-spot fish cooked in banana leaf, a backwater speciality.' },
    { label: 'Puttu and kadala', text: 'Steamed rice cylinders with black-chickpea curry, a classic breakfast.' },
  ],
  gettingAround: [
    { label: 'By air', text: 'Thiruvananthapuram International Airport (TRV) is about 15 km from Kovalam.' },
    { label: 'By rail', text: 'Thiruvananthapuram Central railway station connects to major Indian cities.' },
    { label: 'Taxis and app cabs', text: 'Prepaid taxis and app-based cabs run across the city and to the coast.' },
    { label: 'Autorickshaws', text: 'Convenient for short trips around Kovalam and the city.' },
  ],
};

// Render the same dates that the server enforces, regardless of the visitor's time zone.
const dateInKerala = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Asia/Kolkata' });
// An unset date must not prevent the registration and payment handlers from loading.
function abstractDate(iso: string, suffix = '') {
  const time = Date.parse(iso);
  return Number.isFinite(time) ? dateInKerala.format(time) + suffix : 'To be announced';
}

const ABSTRACT_DATES = {
  opens: ABSTRACT_OPENS_ISO ? abstractDate(ABSTRACT_OPENS_ISO) : 'No opening restriction',
  closes: ABSTRACT_DEADLINE_ISO ? abstractDate(ABSTRACT_DEADLINE_ISO, ', 11:59 PM (IST)') : 'No deadline',
  decisions: abstractDate(ABSTRACT_NOTIFY_BY_ISO),
  presenter: abstractDate(PRESENTER_DEADLINE_ISO),
};

/**
 * Abstract guidelines, adapted for pediatric and adolescent endocrinology from the structure of
 * comparable meetings. Scientific awards and age eligibility are deliberately left out.
 * Draft until the Scientific Committee confirms; `draft` shows a notice on the page.
 */
export const ABSTRACT_GUIDELINES = {
  draft: !EVENT_GATES.abstractGuidelinesPublished,
  opens: ABSTRACT_DATES.opens,
  deadline: ABSTRACT_DATES.closes,
  selection: ABSTRACT_DATES.decisions,
  presenterRegistration: ABSTRACT_DATES.presenter,
  posterRules: [
    'Prepare a landscape PowerPoint file (.ppt or .pptx) in a 16:9 aspect ratio. The file must be 5 MB or smaller. Leave out videos and animations.',
    'Use at least 10 pt type. Recommended fonts include Calibri, Cambria, Arial Bold and Adobe Garamond Pro. Use dark text on a light background, preferably white.',
    'Keep the layout uncluttered. Make sure readers can see every symbol, diagram and image clearly.',
  ],
  formats: [
    { title: 'Oral presentation', text: 'Selected high-scoring abstracts are presented from the podium, followed by discussion with the panel.' },
    { title: 'E-poster presentation', text: 'The presenting author attends the assigned poster session to present the work and answer questions.' },
  ],
  formatNote: 'The Scientific Committee decides the final format for every accepted abstract.',
  deadlineAndRegistration: [
    'Abstracts must be written in English and submitted through this website. Abstracts sent by email or any other channel are not accepted.',
    `${ABSTRACT_OPENS_ISO ? `Submissions open on ${ABSTRACT_DATES.opens}` : 'Submissions have no opening restriction'} and ${ABSTRACT_DEADLINE_ISO ? `close on ${ABSTRACT_DATES.closes}` : 'have no deadline'}. Authors will be intimated of the decision via email by ${ABSTRACT_DATES.decisions}.`,
    'Anyone can submit. You do not need to register for the meeting first. Each author can submit up to two abstracts, counted by email address.',
    `If an abstract is accepted, its presenter must be registered and paid by ${ABSTRACT_DATES.presenter}. The presenter can be you or a co-author. Once the payment is confirmed, confirm the presenter under Check status, with the reference and email of that registration.`,
    'After submitting, save your private tracking code. Use it to check decisions and reviewer feedback.',
  ],
  eligibility: [
    'Abstracts must report original work in pediatric and adolescent endocrinology or diabetes, with results available at the time of submission.',
    'Narrative reviews, study protocols and abstracts without results are not eligible. Case reports and case series are welcome when they add clinical learning.',
    'Work already published as a full paper is not eligible. Earlier presentation at another meeting must be disclosed. Duplicate submissions are not permitted.',
    'The presenting author must be one of the authors, have contributed substantially to the work and be able to explain its methods and findings.',
    'List the presenting author and up to five co-authors. Enter the name and location of each institution where you carried out the work in the institution field.',
    'All co-authors must have approved the abstract, the order of authors and the submission.',
  ],
  wordLimit: 300,
  wordLimitNote: 'The limit covers the six headings and the text under them. The title, authors and institution are entered separately and are not counted.',
  structure: [
    { heading: 'Introduction', text: 'Explain the clinical question and why it matters to children and adolescents.' },
    { heading: 'Aims', text: 'State the main objective of your study.' },
    { heading: 'Methods', text: 'Design, setting, age group, participants, procedures and analysis.' },
    { heading: 'Results', text: 'The main findings with numbers and statistics where relevant. “Results will be presented” is not accepted.' },
    { heading: 'Discussion', text: 'Interpret the findings in the context of earlier work and explain the main limitations.' },
    { heading: 'Conclusion', text: 'Explain what the findings mean for pediatric endocrinology practice.' },
  ],
  formatRules: [
    'Keep the title brief and make the subject of the study clear. Define abbreviations at first use. References are not allowed.',
    'Use single spacing and 11 pt Times New Roman in the abstract document.',
    'You may include one image and one table. Give each a caption and place them at the bottom of the abstract in the optional PDF or DOCX attachment (up to 2 MB).',
    'For blinded review, keep author names, institutions and acknowledgements out of the abstract body.',
    'Never include anything that could identify a child: names, initials, hospital numbers, dates of birth or photographs.',
  ],
  ethics: [
    { title: 'Ethics committee approval', text: 'Studies involving children need ethics committee approval or a documented exemption. Give the status and reference number where available.' },
    { title: 'Consent and assent', text: 'Informed consent from a parent or guardian, and assent from the child where appropriate, is required for identifiable case material.' },
    { title: 'Funding and conflicts', text: 'Declare sources of funding and any conflicts of interest, or state that there are none.' },
  ],
  categories: [
    { code: 'A', title: 'Pediatric Endocrinology', detail: 'Growth, puberty, thyroid, pituitary and adrenal disorders, bone health and other endocrine conditions in children and adolescents.' },
    { code: 'B', title: 'Pediatric Diabetes', detail: 'Childhood and adolescent diabetes, including type 1, type 2 and monogenic diabetes, glucose monitoring and diabetes technology.' },
  ],
  categoryNote: 'Choose the category that best fits the main focus of the work. The Scientific Committee may reassign it.',
  criteria: [
    'Relevance to the conference theme and scope',
    'Originality and novelty',
    'Scientific rigour and methodology',
    'Clarity of objectives and results',
    'Impact and applicability',
  ],
  review: [
    'Decisions and reviewer feedback appear when you check status with your private tracking code. If a revision is requested, you can revise from the same place.',
    'The Scientific Committee’s decisions on acceptance, category and format are final.',
    'An abstract may be rejected or withdrawn for plagiarism, duplicate submission, inaccuracy, ethical concerns or failure to follow these guidelines.',
  ],
  changes: [
    `You can change the presenter of an accepted abstract under Check status until ${ABSTRACT_DATES.presenter}. After that, write to the secretariat.`,
    'The presenting author must be registered and paid, and attend the allocated session. An accepted abstract that is not presented may be removed from the programme.',
  ],
};

export type TariffWindow = {
  id: string;
  label: string;
  when: string;
  /** Last day of the window (inclusive), in India time. */
  until?: string;
};
export type Fee = { amount: number | null; gst: 'incl' | 'plus' | 'none' };
export type TariffRow = {
  category: string;
  /** Existing form value, also stored in the registrations table. */
  registrationCategory: string;
  currency: 'INR' | 'USD';
  fees: Record<string, Fee | undefined>;
};

const inr = (amount: number | null, gst: Fee['gst']): Fee => ({ amount, gst });

/**
 * Early bird fees from the client's table of 2026-12-29. The other fees are not final: for the next period add its
 * window with its last day, and its amount to each row. The form, the server and the fee table then use them.
 */
export const TARIFFS = {
  // Fees can be shown before registration and payment open: those have their own switches.
  published: EVENT_GATES.tariffsPublished,
  windows: [
    { id: 'early', label: 'Early bird', when: 'Until 31 March 2027', until: '2027-03-31' },
  ] as TariffWindow[],
  rows: [
    { registrationCategory: 'ISPAE Member', category: 'ISPAE member', currency: 'INR', fees: { early: inr(9500, 'incl') } },
    { registrationCategory: 'Non ISPAE Member', category: 'Non-ISPAE member', currency: 'INR', fees: { early: inr(10500, 'incl') } },
    { registrationCategory: 'Trainees / PGs', category: 'Trainees and postgraduates', currency: 'INR', fees: { early: inr(7500, 'incl') } },
    { registrationCategory: 'Pediatricians and Physicians (1-day)', category: 'Pediatricians and physicians, one day (Sunday)', currency: 'INR', fees: { early: inr(3000, 'incl') } },
    { registrationCategory: 'International Delegates', category: 'International delegates', currency: 'USD', fees: { early: inr(200, 'incl') } },
    { registrationCategory: ACCOMPANYING, category: 'Accompanying person', currency: 'INR', fees: { early: inr(7500, 'incl') } },
  ] as TariffRow[],
  notes: [
    'All early bird fees include GST.',
    'Trainees and postgraduates must upload a certificate from their Head of Department (HOD) when they register.',
    'Fees after 31 March 2027 will be published by the Organising Committee.',
  ],
};

const conferenceDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function currentTariffWindow(now: Date) {
  const today = conferenceDate.format(now);
  return TARIFFS.windows.find(window => window.until && today <= window.until);
}

export const TERMS = {
  draft: !EVENT_GATES.termsPublished,
  sections: [
    {
      heading: 'Registration',
      items: [
        'Registration is confirmed only after the full fee is received in the KAPE conference account and the payment is verified by the Secretariat.',
        'Member rates apply only to members of ISPAE with an active membership. The Secretariat may ask for the membership number.',
        'Trainee and postgraduate rates require a bonafide certificate from the head of department or institution.',
        'Registration is personal and cannot be shared. A change of name requires written approval from the Secretariat.',
      ],
    },
    {
      heading: 'Fees and payment',
      items: [
        'Early bird fees include GST.',
        'The website sends the registration fee shown at review to Razorpay. Check the final amount in Checkout before authorising payment.',
        'The fee in force on the date the payment is received applies.',
      ],
    },
    {
      heading: 'Cancellation and refunds',
      items: [
        'Cancellation requests must be made in writing to the Secretariat.',
        `Before you pay, contact the Organising Secretary on ${SECRETARIAT_CONTACT.phone} for cancellation deadlines and refund eligibility.`,
      ],
    },
    {
      heading: 'Abstracts and presentations',
      items: [
        EVENT_GATES.abstractGuidelinesPublished
          ? `You do not need to be registered to submit an abstract, and submitting one does not register you for the meeting. The presenting author of an accepted abstract must be registered and paid by ${ABSTRACT_DATES.presenter}.`
          : 'Abstract submission and presenter registration requirements are pending Scientific Committee confirmation.',
        EVENT_GATES.abstractGuidelinesPublished
          ? 'Presenters must attend their assigned session. Abstracts whose presenter is not registered and paid by that date, or does not attend, may be withdrawn from the programme.'
          : 'Presentation and attendance requirements will be published with the approved guidelines.',
      ],
    },
    {
      heading: 'Programme and venue',
      items: [
        'The Organising Committee may change the programme, speakers or sessions where necessary.',
        'The organisers are not liable for changes to dates or venue caused by circumstances beyond their control.',
      ],
    },
    {
      heading: 'Personal information',
      items: [
        'Your details are used to manage your registration and the meeting, and are not sold.',
        'A trainee’s certificate from the Head of Department is used only to confirm the trainee fee.',
        'Photographs and recordings may be taken during the meeting for ISPAE and KAPE communications.',
      ],
    },
  ],
};
