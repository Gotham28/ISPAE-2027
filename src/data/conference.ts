import { EVENT_FACTS } from '../config/event';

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

export interface LeadershipMessage {
  id: string;
  name: string;
  role: string;
  editionBadge: string;
  image?: string;
  paragraphs: string[];
  signOff: string;
}

export interface SpotlightTrack {
  id: string;
  thumbLabel: string;
  placeholderImage: string;
  venueMeta: string;
  headlineTop: string;
  headlineBottom: string;
  leadPara1: string;
  leadPara2: string;
  highlightTerm: string;
  highlights: [string, string, string];
  didYouKnowTitle: string;
  didYouKnowBody: string;
  subStackLines: [string, string, string];
  bottomPara1: string;
  bottomPara2: string;
  ctaLabel: string;
  targetView: 'programme' | 'workshops' | 'venue' | 'faculty';
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface TravelItinerary {
  id: string;
  title: string;
  duration: string;
  summary: string;
  pdfUrl: string;
  edition: string;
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

export const SPOTLIGHT_TRACKS: SpotlightTrack[] = [
  {
    id: 'kovalam-congress',
    thumbLabel: 'Biennial Congress',
    placeholderImage: '/images/generated/spotlight-1.jpg',
    venueMeta: `${EVENT_FACTS.meetingDates} · ${EVENT_FACTS.venueShort}`,
    headlineTop: 'THE ACADEMIC HEART',
    headlineBottom: 'OF KERALAM',
    leadPara1:
      'Pediatric Endocrinology and Diabetes is a field going through rapid transformation. Shared perspectives drive accurate diagnosis, equitable access to essential therapies, and collaborative clinical science across every corner of India.',
    leadPara2:
      'Rooted in the ISPAE and ISPAD mission, the 10th Biennial Meeting in Kovalam convenes clinicians, fellows, researchers, and global faculty for interactive plenaries, guideline releases, and case debates.',
    highlightTerm: 'ISPAE and ISPAD mission',
    highlights: [
      'Plenaries, Orations & National Pediatric Guideline Releases',
      'Two-Day Reference Clinical Programme · 106+ Faculty Roster',
      'Hosted Jointly by KAPE & IAP Thiruvananthapuram',
    ],
    didYouKnowTitle: 'DID YOU KNOW?',
    didYouKnowBody:
      `Before Kovalam opens on ${EVENT_FACTS.meetingDates}, the residential PET Programme runs ${withoutYear(EVENT_FACTS.petDates)} at Poovar Island Resort — hosted by ${EVENT_FACTS.hosts}.`,
    subStackLines: ['TWO', 'COASTLINES', 'ONE GOAL'],
    bottomPara1:
      'Designed to foster bridge-building between emerging endocrine research and everyday pediatric care, the congress balances foundational clinical principles with frontier therapeutics.',
    bottomPara2:
      'Explore the 2026 reference schedule and faculty archive, shown until the 2027 Keralam programme is announced.',
    ctaLabel: 'EXPLORE SCIENTIFIC PROGRAMME',
    targetView: 'programme',
  },
  {
    id: 'poovar-pet',
    thumbLabel: 'PET Poovar',
    placeholderImage: '/images/generated/spotlight-2.jpg',
    venueMeta: `${EVENT_FACTS.petDates} · Poovar Island Resort, Poovar`,
    headlineTop: 'RESIDENTIAL TRAINING',
    headlineBottom: 'AT POOVAR',
    leadPara1:
      `From ${EVENT_FACTS.petDates}, Poovar Island Resort hosts the Pediatric Endocrinology Training (PET) programme — dedicating three immersive days to fellows, trainees, and pediatricians building core clinical mastery.`,
    leadPara2:
      'Set along the tranquil Neyyar backwaters before moving north to Kovalam, the curriculum blends mentor-led small-group case discussions with structured hands-on problem solving.',
    highlightTerm: 'Poovar Island Resort',
    highlights: [
      '3-Day Residential Fellowship Training Along Neyyar Backwaters',
      'Small-Group Clinical Case Rounds: Growth, Thyroid & Adrenal',
      '18 km South of Main Venue at Hotel Udayasamudra, Kovalam',
    ],
    didYouKnowTitle: 'DID YOU KNOW?',
    didYouKnowBody:
      'Poovar sits just 18 km south of Kovalam, allowing PET fellows to transition seamlessly into the main 10th ISPAE Biennial Meeting.',
    subStackLines: ['THREE', 'DAYS', 'POOVAR'],
    bottomPara1:
      'Interactive rounds examine growth disorders, thyroid management, puberty evaluation, adrenal emergencies, and type 1 diabetes stabilization in children.',
    bottomPara2:
      'Hosted jointly by KAPE & IAP Thiruvananthapuram alongside senior national and international ISPAE faculty mentors.',
    ctaLabel: 'VIEW WORKSHOPS & PET INFO',
    targetView: 'workshops',
  },
  {
    id: 'basics-diabetes',
    thumbLabel: 'Basics in Diabetes',
    placeholderImage: '/images/generated/spotlight-3.jpg',
    venueMeta: 'Workshop Track I · Reference Curriculum from ispae2026.com',
    headlineTop: 'FOUNDATIONS IN',
    headlineBottom: 'PEDIATRIC DIABETES',
    leadPara1:
      'Drawing from the ispae2026.com Basics in Diabetes workshop, structured diabetes education stands at the center of pediatric metabolic care — led by Dr. Anju Virmani, Dr. Sirisha Kusuma Boddu, and Dr. Carine de Beaufort.',
    leadPara2:
      'Four practical workstations cycle delegates through All About Insulin, Blood Glucose Monitoring, Medical Nutrition Therapy, and Pediatric Emergencies.',
    highlightTerm: 'structured diabetes education',
    highlights: [
      '4 Rotating Practical Workstations (25 Minutes per Table)',
      'Insulin Titration, Carbohydrate Counting & Sick-Day Protocols',
      'Joint Teaching by Pediatric Endocrinologists & Dietitians',
    ],
    didYouKnowTitle: 'DID YOU KNOW?',
    didYouKnowBody:
      'Each hands-on station in the 2026 reference workshop allocated 25 minutes per table with dedicated dietitians, educators, and pediatric endocrinologists.',
    subStackLines: ['FOUR', 'CLINICAL', 'STATIONS'],
    bottomPara1:
      'Practical troubleshooting covers sick-day rules, carbohydrate counting, insulin dosing adjustments, and hypoglycemia rescue across age groups.',
    bottomPara2:
      'Inspect every station lead and session timing inside the full Workshops curriculum page.',
    ctaLabel: 'OPEN WORKSHOPS CURRICULUM',
    targetView: 'workshops',
  },
  {
    id: 'advances-tech',
    thumbLabel: 'Diabetes Technology',
    placeholderImage: '/images/generated/spotlight-4.jpg',
    venueMeta: 'Workshop Track II · CGM Traces & Automated Insulin Delivery',
    headlineTop: 'FROM NUMBERS TO',
    headlineBottom: 'INTELLIGENCE',
    leadPara1:
      'The Advances in Diabetes workshop explores continuous glucose monitoring principles, automated insulin delivery, and pump initiation workflows led by Dr. Shaila Bhattacharyya, Dr. Pratik Shah, Dr. Tushar Godbole, and Dr. Ganesh Jevalikar.',
    leadPara2:
      'Live table stations pair real device software walkthroughs with structured CGMS trace interpretation and pump initiation protocols.',
    highlightTerm: 'automated insulin delivery',
    highlights: [
      'Dedicated Table 1a/1b CGMS Software & Trace Review Stations',
      'Table 2a/2b Automated Insulin Delivery & Pump Initiation Labs',
      'Glycemic Variability Protocols in Very Young Children',
    ],
    didYouKnowTitle: 'DID YOU KNOW?',
    didYouKnowBody:
      'The 2026 Advances track featured dedicated Table 1a/1b CGMS software stations and Table 2a/2b automated insulin pump initiation clinics.',
    subStackLines: ['CGMS', 'AND PUMP', 'TABLES'],
    bottomPara1:
      'Clinicians explore optimal automated pump settings in very young children alongside practical glycemic variability interpretation.',
    bottomPara2:
      'Preview the complete session roster and faculty leads from ispae2026.com/workshop.php.',
    ctaLabel: 'INSPECT TECHNOLOGY TRACK',
    targetView: 'workshops',
  },
  {
    id: 'obesity-metabolic',
    thumbLabel: 'Pediatric Obesity',
    placeholderImage: '/images/generated/spotlight-5.jpg',
    venueMeta: 'Workshop Track III · Adolescent Cardiometabolic Care',
    headlineTop: 'PEDIATRIC OBESITY',
    headlineBottom: '& METABOLIC CARE',
    leadPara1:
      'Moderated by Dr. Sudha Rao with faculty including Dr. Vaman Khadilkar, Dr. Vandana Jain, Dr. Anurag Bajpai, and Dr. Narayan Gaonkar (UNICEF), the Obesity track tackles syndromic causes, GLP-1 pharmacotherapy, and structured debates.',
    leadPara2:
      'Five focused comorbidity case capsules cover fatty liver disease, hypertension, menstrual irregularity, dyslipidemia, and obstructive sleep apnea.',
    highlightTerm: 'five focused comorbidity',
    highlights: [
      '5 Focused Case Capsules: MASLD, HTN, PCOS, Dyslipidemia & OSA',
      'Oxford Debates: Lifestyle vs Pharmacotherapy vs Bariatric Care',
      'Joint Policy Perspectives Including UNICEF Public Health Faculty',
    ],
    didYouKnowTitle: 'DID YOU KNOW?',
    didYouKnowBody:
      'Two oxford-style clinical debates weigh Lifestyle vs Pharmacological Management and Pharmacotherapy vs Bariatric Surgery in adolescents.',
    subStackLines: ['FIVE', 'CASE', 'CAPSULES'],
    bottomPara1:
      'Evidence-based screening strategies bridge primary pediatrics with specialized adolescent cardiometabolic prevention.',
    bottomPara2:
      'Read all 2026 reference speakers, moderators, and guideline topics across our Programme and Faculty pages.',
    ctaLabel: 'BROWSE ALL 106+ SPEAKERS',
    targetView: 'faculty',
  },
];

export const LEADERSHIP_MESSAGES: LeadershipMessage[] = [
  {
    id: 'chairperson',
    name: 'Sudha Rao',
    role: 'Organising Chairperson · ISPAE Mid-Term Meeting 2026, Ahmedabad',
    editionBadge: '2026 Reference Welcome',
    image: '/images/people/sudha-rao.jpg',
    signOff: 'Sudha Rao',
    paragraphs: [
      'Dear friends, on behalf of the Organising Team, I warmly welcome you to the ISPAE Mid-Term Meeting.',
      'Pediatric Endocrinology and Diabetes is a field going through information explosion. Perspectives are essential for accurate diagnosis, providing equitable access to essential treatments, collaboration to advance clinical and scientific knowledge, promote education, and advocate for better care and treatment for all children, adolescents, and young adults with diabetes and pediatric endocrine disorders keeping in line with ISPAE and ISPAD mission.',
      'We are delighted to receive all of you and provide an opportunity and space for networking, collaborative learning, strategizing, and charting a way forward for improving the health of Children and Young person with disorders of Pediatric Endocrine and Diabetes in this region of the world.',
      'The conference is designed to facilitate interactive discussions and many sessions that will provide opportunities not only to share knowledge but also make new connections. We are looking forward to hosting scholars, policymakers and implementers, practitioners, researchers, funders, students, and many others.',
      'Several committees are working tirelessly to make this conference a memorable experience for all of us. I do sincerely thank the committee members, speakers, chairpersons, volunteers, and all delegates.',
    ],
  },
  {
    id: 'secretary',
    name: 'Dr. Shalmi Mehta',
    role: 'Organising Secretary · ISPAE Mid-Term Meeting 2026, Ahmedabad',
    editionBadge: '2026 Reference Welcome',
    image: '/images/people/shalmi-mehta.jpg',
    signOff: 'With warm regards, Dr. Shalmi Mehta',
    paragraphs: [
      'Dear Colleagues and Friends, on behalf of the Organising Committee, it gives me immense pleasure to warmly welcome you to the ISPAE scientific meeting.',
      'The academic meetings of ISPAE have always provided a stimulating platform for learning and sharing knowledge and creating a bridge between research and its clinical applications. The scientific program is designed with a goal to focus on evidence based practice ensuring relevance both for experienced clinicians and young professionals.',
      'We are delighted to host this prestigious meeting at a venue that fosters academic excellence while offering comfort and easy accessibility.',
      'I sincerely hope that your time at the meeting will be academically enriching, professionally rewarding, and culturally memorable. We look forward to your active participation and wish you a pleasant and fulfilling stay.',
    ],
  },
];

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
    id: 'reference-content',
    question: 'How are the programme, faculty, and guest portraits populated?',
    answer:
      'While 2027 Keralam dates and Kovalam/Poovar venues are confirmed, the detailed scientific schedule, 3 workshops, 8 leadership/international portraits, and 106 alphabetical directory names come from the 2026 meeting and are labeled as 2026 Reference until the 2027 announcements.',
  },
  {
    id: 'registration-abstracts',
    question: 'When can I submit an abstract?',
    answer:
      'Abstract submission will open when the scientific committee publishes the guidelines and dates. They will be announced on the Abstracts page.',
  },
  {
    id: 'accommodation-guide',
    question: 'What stay benchmarks and travel guides are available?',
    answer:
      'The Venue page details both Hotel Udayasamudra (Kovalam) and Poovar Island Resort alongside Thiruvananthapuram coastal excursions, plus the 2026 Hyatt Regency tariff reference (₹8,500 Single / ₹9,500 Double + 18% GST).',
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

export const TRAVEL_ITINERARIES_2026_REF: TravelItinerary[] = [
  {
    id: 'statue-2d',
    title: 'Ahmedabad → Statue of Unity',
    duration: '2 Day Trip',
    summary: 'Two-day post-conference excursion curated for 2026 delegates.',
    pdfUrl: 'https://ispae2026.com/assets/images/travel/statueofunity.pdf',
    edition: '2026 Reference',
  },
  {
    id: 'statue-1d',
    title: 'Ahmedabad → Statue of Unity',
    duration: '1 Day Trip',
    summary: 'Same-day express circuit from conference hotel.',
    pdfUrl: 'https://ispae2026.com/assets/images/travel/statueofunity1day.pdf',
    edition: '2026 Reference',
  },
  {
    id: 'somnath-gir',
    title: 'Ahmedabad → Somnath → Sasan Gir',
    duration: '3 Day Trip',
    summary: 'Coastal temple heritage paired with Gir sanctuary circuit.',
    pdfUrl: 'https://ispae2026.com/assets/images/travel/somnath.pdf',
    edition: '2026 Reference',
  },
  {
    id: 'rann-utsav',
    title: 'Rann Utsav Trip',
    duration: '2 Nights / 03 Days + 1 Optional Night',
    summary: 'White desert tented heritage itinerary.',
    pdfUrl: 'https://ispae2026.com/assets/images/travel/rannutsav.pdf',
    edition: '2026 Reference',
  },
  {
    id: 'lothal',
    title: 'Ahmedabad → Lothal → Ahmedabad',
    duration: '1 Day Trip',
    summary: 'Indus Valley archaeological dockyard day tour.',
    pdfUrl: 'https://ispae2026.com/assets/images/travel/lothal.pdf',
    edition: '2026 Reference',
  },
  {
    id: 'local-akshardham',
    title: 'Ahmedabad Local Sightseeing (Sabarmati & Akshardham)',
    duration: '1-Day Sightseeing Itinerary',
    summary: 'Heritage city walk, Sabarmati Ashram, and Akshardham circuit.',
    pdfUrl: 'https://ispae2026.com/assets/images/travel/sabarmatishram.pdf',
    edition: '2026 Reference',
  },
  {
    id: 'local-science-city',
    title: 'Ahmedabad Local Sightseeing (Science City)',
    duration: '1-Day Sightseeing Itinerary',
    summary: 'Family-friendly science museum and riverfront itinerary.',
    pdfUrl: 'https://ispae2026.com/assets/images/travel/sciencecity.pdf',
    edition: '2026 Reference',
  },
];

export const ACCOMMODATION_2026_REF = {
  venue: 'Hyatt Regency, Ahmedabad (2026 Reference Benchmark)',
  note: 'The organising committee offered limited rooms at preferential rates. 2027 preferential tariffs for Hotel Udayasamudra (Kovalam) and Poovar Island Resort (Poovar) will be announced upon registration launch.',
  rates: [
    {
      roomType: 'Single Occupancy (breakfast included)',
      earlyRate: '₹8,500 + 18% GST (up to 31 Aug 2026)',
      postCutoff: 'Book directly with the hotel',
    },
    {
      roomType: 'Double Occupancy (breakfast included)',
      earlyRate: '₹9,500 + 18% GST (up to 31 Aug 2026)',
      postCutoff: 'Book directly with the hotel',
    },
  ],
  policies: [
    'Check-in Time: 14:00 Hrs · Check-out Time: 12:00 Hrs',
    'Full Day Charges apply if arrival before 06:00 AM and departure after 06:00 PM',
    'Half Day Charges apply if arrival at 10:00 AM and departure after 02:00 PM',
  ],
  portalStatus: '2026 Accommodation booking portal is closed.',
};

export const DOWNLOADS_LIST = [
  {
    id: 'poster-2027',
    title: '10th ISPAE Biennial Meeting 2027 — Official Announcement Poster',
    subtitle: `Welcome to Keralam · Kovalam (${abbreviated(EVENT_FACTS.meetingDates)}) & PET Poovar (${abbreviated(EVENT_FACTS.petDates)})`,
    url: '/images/ispae-2027-poster.jpg',
    badge: '2027 Official',
    downloadName: 'ISPAE-2027-Keralam-Poster.jpg',
  },
  {
    id: 'prog-2026-pdf',
    title: '2026 reference — ISPAE Mid-Term Meeting 2026 Scientific Programme',
    subtitle: 'Complete Day 1 & Day 2 schedule PDF, shown until the 2027 programme is announced',
    url: 'https://ispae2026.com/assets/images/ISPAE-MID-TERM-MEETING-SCIENTIFIC-PROGRAM.pdf',
    badge: '2026 Reference PDF',
    downloadName: undefined,
  },
  {
    id: 'flyer-2026-pdf',
    title: 'First Flyer — ISPAE 2026',
    subtitle: 'Original conference announcement flyer from ispae2026.com',
    url: 'https://ispae2026.com/assets/images/FirstFlyer-ISPAE-June.pdf',
    badge: '2026 Reference PDF',
    downloadName: undefined,
  },
];

export const SECRETARIAT_CONTACT = {
  host2027: {
    heading: '2027 Host Organizations',
    line1: 'KAPE & IAP TVM (Thiruvananthapuram, Keralam)',
    line2: 'Hotel Udayasamudra, Kovalam · Poovar Island Resort, Poovar',
    line3: WHOLE_EVENT_DATES,
  },
};
