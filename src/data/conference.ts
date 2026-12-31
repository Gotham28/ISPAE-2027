import { EVENT_FACTS, EVENT_GATES } from '../config/event.js';

// Date wording derived from EVENT_FACTS, so no date is typed twice in this file.
/** "12–15 October 2027" → "12–15 October" */
export const withoutYear = (dates: string) => dates.replace(/ \d{4}$/, '');
/** "15–17 October 2027" → "15–17 Oct 2027" */
export const abbreviated = (dates: string) => dates.replace('October', 'Oct');
// The main meeting only. PET School has its own dates and venue in EVENT_FACTS.

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface KeralaDestination {
  id: string;
  name: string;
  distance: string;
  distanceFromHotel: string;
  category: string;
  image: string;
  description: string;
  whatToSee: string;
  howToGetThere: string;
}

export const EVENT_2027 = {
  shortName: 'ISPAE 2027',
  title: '10th ISPAE Biennial Meeting 2027',
  mainDates: EVENT_FACTS.meetingDates,
  mainVenue: EVENT_FACTS.venueShort,
  mainVenueFull: EVENT_FACTS.venueFull,
  mainCity: 'Thiruvananthapuram, Keralam',
  hosts: `Hosted by ${EVENT_FACTS.hosts}`,
  petTitle: 'PET programme',
  petSubtitle: 'Pediatric Endocrinology Training programme',
  petDates: EVENT_FACTS.petDates,
  petVenue: EVENT_FACTS.petVenue,
  petDetails: 'Eligibility and fees will be announced once confirmed.',
  societyFull: 'Indian Society for Pediatric and Adolescent Endocrinology (ISPAE)',
  posterPath: '/images/ispae-2027-poster.jpg',
  registrationStatus:
    'Registration for the 10th ISPAE Biennial Meeting 2027 will open soon. Details will be published here.',
} as const;

export const UDS_LANDMARK_DISTANCES = {
  poovar: 'Approx. 18 km by road',
  vizhinjam: 'Approx. 2 km straight-line',
  temple: 'Approx. 14 km by road',
  napier: 'Approx. 16 km by road',
  kanakakunnu: 'Approx. 15 km',
  uds: '0 km · meeting venue',
} as const;

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'dates-venues',
    question: 'When and where is the 10th ISPAE Biennial Meeting 2027 held?',
    answer:
      `The 10th ISPAE Biennial Meeting 2027 takes place from ${EVENT_FACTS.meetingDates} at ${EVENT_FACTS.venueFull}, hosted by ${EVENT_FACTS.hosts.replace('&', 'and')}.`,
  },
  {
    id: 'pet-poovar',
    question: 'What is the PET programme and where does it take place?',
    answer:
      `The PET School is a three-day residential programme organised by ISPAE. It will be held on ${EVENT_FACTS.petDates} at ${EVENT_FACTS.petVenue}. Eligibility and fees will be announced once confirmed.`,
  },
  {
    id: 'programme-faculty',
    question: 'When will the programme and faculty be announced?',
    answer:
      'The 2027 Keralam scientific programme, workshops, and invited faculty roster will be published here as soon as they are confirmed by KAPE & IAP TVM.',
  },
  {
    id: 'registration-abstracts',
    question: 'When can I submit an abstract?',
    answer:
      EVENT_GATES.abstractGuidelinesPublished
        ? 'Anyone can submit, up to two abstracts for each author. You do not need to register first. If an abstract is accepted, its presenter must be registered and paid. See the Abstracts page for the dates and guidelines.'
        : 'Submission eligibility, author limits and presenter requirements are pending Scientific Committee confirmation. See the Abstracts page for updates.',
  },
  {
    id: 'accommodation-guide',
    question: 'What stay benchmarks and travel guides are available?',
    answer:
      'The Venue page details both Hotel Udayasamudra (Kovalam) and Poovar Island Resort alongside Thiruvananthapuram coastal excursions. Preferential accommodation tariffs for 2027 will be announced by the organisers.',
  },
];

export const KERALA_DESTINATIONS: KeralaDestination[] = [
  {
    id: 'kovalam-beach',
    name: 'Kovalam Crescent & Lighthouse',
    distance: '0.5 km from Hotel Udayasamudra',
    distanceFromHotel: '0.5 km · 3–5 min walk from Hotel Udayasamudra',
    category: 'Coastal Venue',
    image: '/images/trivandrum/kovalam.jpg',
    description:
      'Sweeping palm-fringed bays (Lighthouse, Hawah, and Samudra beaches) steps away from the main Biennial Meeting congress venue.',
    whatToSee:
      'Red-and-white Vizhinjam Lighthouse viewing deck, paved cliffside sunset promenade, Samudra rock headland, and Ayurvedic coastal cafés.',
    howToGetThere:
      'Walk directly south along Samudra Beachshore or take a 3-minute auto-rickshaw from the Hotel Udayasamudra main gate.',
  },
  {
    id: 'poovar-estuary',
    name: 'Poovar Backwaters & Golden Sandbar',
    distance: '18 km south · Backwaters',
    distanceFromHotel: '18 km south · ~30 min drive from Hotel Udayasamudra',
    category: 'Estuary Island',
    image: '/images/trivandrum/poovar.jpg',
    description:
      'Where the Neyyar River meets the Arabian Sea amid mangrove canals, coconut groves, and Poovar Island Resort.',
    whatToSee:
      'Shaded mangrove boat channels, golden sandbar estuary point, floating cottages, and evening backwater birdlife.',
    howToGetThere:
      '30-minute taxi or delegate transfer via the Kovalam–Vizhinjam–Poovar coastal road, followed by a 10-minute resort boat crossing.',
  },
  {
    id: 'padmanabhaswamy',
    name: 'Sree Padmanabhaswamy Temple & Heritage Fort',
    distance: '14 km north · Thiruvananthapuram',
    distanceFromHotel: '14 km north · ~25 min drive from Hotel Udayasamudra',
    category: 'Heritage',
    image: '/images/trivandrum/padmanabhaswamy.jpg',
    description:
      'Iconic Dravidian-Keralan architecture at the heart of Thiruvananthapuram surrounded by historic royal promenades.',
    whatToSee:
      'Seven-tiered golden gopuram, granite Padmatheertham pond, carved stone corridors, and East Fort heritage bazaar (traditional dress code applies inside).',
    howToGetThere:
      '25-minute cab or Uber north along the Kovalam Bypass (NH66) to East Fort Junction; morning darshan (08:30–11:00) is recommended.',
  },
  {
    id: 'napier-museum',
    name: 'Napier Museum and Zoo',
    distance: '16 km north · Thiruvananthapuram',
    distanceFromHotel: '16 km north · ~30 min drive from Hotel Udayasamudra',
    category: 'Culture & Art',
    image: '/images/trivandrum/napier.jpg',
    description:
      '19th-century Indo-Saracenic gallery housing Chola bronzes, temple carvings, and Travancore palace collections.',
    whatToSee:
      'Indo-Saracenic red-and-ochre timber architecture, Chola bronze sculptures, Sri Chitra Art Gallery (Raja Ravi Varma works), and landscaped botanical gardens.',
    howToGetThere:
      '30-minute cab from Hotel Udayasamudra via Chacka & Museum Junction; closed Mondays and Wednesday mornings.',
  },
  {
    id: 'varkala-cliff',
    name: 'Varkala Red Laterite Cliffs',
    distance: '52 km north · Coastal Day Trip',
    distanceFromHotel: '52 km north · ~75–90 min drive from Hotel Udayasamudra',
    category: 'Day Excursion',
    image: '/images/trivandrum/varkala.jpg',
    description:
      'Dramatic red laterite cliffs towering over the Arabian Sea with palm-lined cliffside walkways and tranquil viewpoints.',
    whatToSee:
      'North Cliff paved promenade, Papanasam Beach, ancient Janardanaswamy Temple, and sunset cafes overlooking the Arabian Sea.',
    howToGetThere:
      'Hire a half-day cab via NH66 Bypass (75–90 mins), or take a 45-minute express train from Thiruvananthapuram Central (TVC) to Varkala Sivagiri.',
  },
  {
    id: 'ponmudi-hills',
    name: 'Ponmudi Western Ghats Mist Ridge',
    distance: '68 km northeast · Hill Excursion',
    distanceFromHotel: '68 km northeast · ~1 hr 45 min drive from Hotel Udayasamudra',
    category: 'Hill Retreat',
    image: '/images/trivandrum/ponmudi.jpg',
    description:
      'Winding forest hairpins ascending into cool Western Ghats tea estates and misty shola grasslands.',
    whatToSee:
      '22 scenic hairpin bends, Golden Valley river viewpoint, misty tea plantations, and Kallar Meenmutty waterfalls en route.',
    howToGetThere:
      'Early-morning private cab (depart 07:00) via Nedumangad & Kallar Road; carry a light jacket for cool hilltop breezes.',
  },
];

export const DOWNLOADS_LIST = [
  {
    id: 'poster-2027',
    title: '10th ISPAE Biennial Meeting 2027 — Official Announcement Poster',
    subtitle: `Welcome to Keralam · Kovalam (${abbreviated(EVENT_FACTS.meetingDates)})`,
    url: '/images/ispae-2027-poster.jpg',
    badge: '2027 Official',
    downloadName: 'ISPAE-2027-Keralam-Poster.jpg',
  },
];

const SUPPORT_PHONES = ['+91 90373 82416', '+91 81570 05592']; // technical support, the website team

export const SECRETARIAT_CONTACT = {
  secretary: 'Dr Veena V Nair',
  phone: '+91 82818 11464',
  phoneHref: 'tel:+918281811464',
  /** The official conference address, from the organisers. Empty: no email line shows on the site. */
  email: 'secretariat@ispae2027.com' as string,
  /** Email of the website team for help with the forms. Empty: no email line shows. */
  supportEmail: 'gothoslabs@gmail.com' as string,
  address: 'KAPE Office, Malayil Centre, Chenthi, Pongummoodu, Thiruvananthapuram, Keralam 695011',
  host2027: {
    heading: 'Host organisations',
    names: ['Kairali Association of Pediatric Endocrinology (KAPE)', 'Indian Academy of Pediatrics, Thiruvananthapuram (IAP TVM)'],
  },
};

export type Contact = { title: string; text: string; phones: { number: string; label?: string }[]; email: string; emailLabel?: string };

/** Who answers what, from the client on 2026-12-30: numbers without names. */
export const CONTACTS = {
  general: {
    title: 'General enquiries', text: 'Questions about the meeting.',
    phones: [{ number: SECRETARIAT_CONTACT.phone }], email: SECRETARIAT_CONTACT.email,
  },
  registration: {
    title: 'Registration', text: 'Help with registering or paying online.',
    phones: SUPPORT_PHONES.map(number => ({ number })), email: SECRETARIAT_CONTACT.supportEmail,
  },
  abstracts: {
    title: 'Abstract submission', text: 'Free papers and e-posters.',
    phones: [
      ...SUPPORT_PHONES.map(number => ({ number, label: 'Technical help' })),
      { number: '+91 70125 40665', label: 'Questions about content' },
    ],
    email: SECRETARIAT_CONTACT.supportEmail, emailLabel: 'Technical help by email',
  },
  secretariat: {
    title: 'Conference Secretariat', text: SECRETARIAT_CONTACT.address,
    phones: SUPPORT_PHONES.map(number => ({ number })), email: SECRETARIAT_CONTACT.email,
  },
} satisfies Record<string, Contact>;
