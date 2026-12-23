import { EVENT_FACTS } from '../config/event.js';

// Date wording derived from EVENT_FACTS, so no date is typed twice in this file.
/** "12–15 October 2027" → "12–15 October" */
export const withoutYear = (dates: string) => dates.replace(/ \d{4}$/, '');
/** "15–17 October 2027" → "15–17 Oct 2027" */
export const abbreviated = (dates: string) => dates.replace('October', 'Oct');
/** First day of the PET programme to the last day of the meeting: "12–17 October 2027". Both ranges must be
 *  "D–D Month YYYY" in the same month; anything else is shown as the two ranges side by side, never a wrong range. */
const RANGE = /^(\d+)–(\d+) (.+)$/;
const WHOLE_EVENT_DATES = (() => {
  const pet = RANGE.exec(EVENT_FACTS.petDates);
  const meeting = RANGE.exec(EVENT_FACTS.meetingDates);
  return pet && meeting && pet[3] === meeting[3]
    ? `${pet[1]}–${meeting[2]} ${meeting[3]}`
    : `${EVENT_FACTS.petDates} and ${EVENT_FACTS.meetingDates}`;
})();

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
  petVenue: 'Poovar Island Resort, Poovar',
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
      `The Pediatric Endocrinology Training (PET) programme runs prior to the main congress from ${EVENT_FACTS.petDates} at Poovar Island Resort, Poovar, Keralam.`,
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
      'Anyone can submit, up to two abstracts for each author. You do not need to register first. If an abstract is accepted, its presenter must be registered and paid. See the Abstracts page for the dates and guidelines.',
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
    distance: '18 km south · PET Programme Venue',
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
    name: 'Napier Museum & Kuthira Malika Palace',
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
    subtitle: `Welcome to Keralam · Kovalam (${abbreviated(EVENT_FACTS.meetingDates)}) & PET Poovar (${abbreviated(EVENT_FACTS.petDates)})`,
    url: '/images/ispae-2027-poster.jpg',
    badge: '2027 Official',
    downloadName: 'ISPAE-2027-Keralam-Poster.jpg',
  },
];

export const SECRETARIAT_CONTACT = {
  secretary: 'Dr Veena V Nair',
  address: 'IRIS Hospital, Malayil Centre, Chenthi, Pongummoodu, Thiruvananthapuram, Kerala 695011',
  host2027: {
    heading: '2027 Host Organizations',
    line1: 'KAPE & IAP TVM (Thiruvananthapuram, Keralam)',
    line2: 'Hotel Udayasamudra, Kovalam · Poovar Island Resort, Poovar',
    line3: WHOLE_EVENT_DATES,
  },
};
