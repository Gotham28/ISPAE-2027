export type VenueKey = 'kovalam' | 'poovar';

export interface VenueFact {
  icon: 'bed' | 'building' | 'waves' | 'plane' | 'sailboat';
  value: string;
  label: string;
  detail: string;
}

export interface VenuePhoto {
  src: string;
  alt: string;
  title: string;
  caption: string;
  aspect: 'wide' | 'portrait';
  credit: string;
  focus?: string;
}

export interface EventSpace {
  name: string;
  area?: string;
  theatre?: string;
  floating?: string;
  cluster?: string;
  classroom?: string;
  boardroom?: string;
  note?: string;
}

export interface DiningSpot {
  name: string;
  style: string;
  description: string;
}

export interface DistanceRow {
  place: string;
  distance: string;
  note?: string;
}

export interface VenueLink {
  label: string;
  url: string;
}

export interface VenueDossier {
  key: VenueKey;
  area: string;
  name: string;
  shortName: string;
  programme: string;
  badge: string;
  tagline: string;
  cardImage: string;
  cardFocus?: string;
  galleryLayout: 'bento' | 'editorial-portrait';
  galleryHeading: string;
  galleryKicker: string;
  gallerySubtitle: string;
  overview: string[];
  allocationNote: string;
  facts: VenueFact[];
  photos: VenuePhoto[];
  spacesHeading: string;
  spacesIntro: string;
  spaces: EventSpace[];
  avHighlights: string[];
  accommodationSummary: string;
  roomCategories: { name: string; detail: string }[];
  checkInOut: string;
  dining: DiningSpot[];
  wellness: string[];
  distances: DistanceRow[];
  address: string;
  phones: string[];
  email: string;
  officialLinks: VenueLink[];
  creditNote: string;
}

export const VENUE_DOSSIERS: Record<VenueKey, VenueDossier> = {
  kovalam: {
    key: 'kovalam',
    area: 'Kovalam',
    name: 'Uday Samudra Leisure Beach Hotel & Spa',
    shortName: 'Hotel Udayasamudra',
    programme: '10th Biennial Meeting',
    badge: '5-Star Beachfront Hotel',
    tagline: 'Flagship UDS beachfront resort overlooking Samudra Beach and the Arabian Sea.',
    cardImage: '/images/venues/uds-beachfront.jpg',
    cardFocus: 'center 45%',
    galleryLayout: 'bento',
    galleryKicker: 'Inside the hotel',
    galleryHeading: 'A glimpse of Hotel Udayasamudra',
    gallerySubtitle:
      'From Samudra Beach frontage and illuminated pool decks to grand indoor convention halls and sea-view rooms.',
    overview: [
      'The flagship property of the UDS Group of Hotels, Uday Samudra Leisure Beach Hotel & Spa sits across roughly 4 landscaped acres directly along Samudra Beach in Kovalam. Warm terracotta roofs, palm-shaded courtyards, and curved balconies frame panoramic views of the Arabian Sea.',
      'Designed to host large national and international gatherings, the hotel pairs 200+ rooms and suites with seven indoor and outdoor event venues, three freshwater swimming pools, six restaurants and bars, and dedicated Ayurveda and ocean-view spa wings—just a short drive from Trivandrum International Airport.',
    ],
    allocationNote:
      'Official ISPAE 2027 hall assignments and preferential delegate room rates will be announced by the organising committee.',
    facts: [
      {
        icon: 'bed',
        value: '200+ Rooms',
        label: 'Rooms & suites',
        detail: '9 categories · up to 500 resident guests',
      },
      {
        icon: 'building',
        value: '7 Venues',
        label: 'Convention & event spaces',
        detail: 'Up to 700 theatre · 1,000 floating in Vizhinjam Hall',
      },
      {
        icon: 'waves',
        value: '~4 Acres',
        label: 'Beachfront grounds',
        detail: 'Direct Samudra Beach access & 3 outdoor pools',
      },
      {
        icon: 'plane',
        value: '12–15 km',
        label: 'From TRV Airport',
        detail: 'Approx. 20–25 minutes by road',
      },
    ],
    photos: [
      {
        src: '/images/venues/uds-beachfront.jpg',
        alt: 'Beachfront exterior of Uday Samudra Leisure Beach Hotel framed by coconut palms on Samudra Beach sand',
        title: 'Samudra Beach frontage',
        caption: 'Terracotta-roofed wings and palm-lined balconies opening straight onto the quieter Samudra Beach stretch of Kovalam.',
        aspect: 'wide',
        credit: 'UDS Group of Hotels',
        focus: 'center 42%',
      },
      {
        src: '/images/venues/uds-lighthouse-hall.jpg',
        alt: 'Light House Hall at Uday Samudra arranged with classroom seating under warm golden cove lighting',
        title: 'Light House Hall',
        caption: 'A 2,274 sq. ft. convention hall under warm recessed lighting—seats up to 250 theatre or 100 cluster style.',
        aspect: 'wide',
        credit: 'UDS Group of Hotels',
      },
      {
        src: '/images/venues/uds-vizhinjam-hall.jpg',
        alt: 'Vizhinjam Hall plenary space with pitched timber beams, chandeliers, and round-table banquet seating',
        title: 'Vizhinjam Hall',
        caption: 'The largest indoor hall (5,904 sq. ft.) hosting up to 700 delegates in theatre seating or 1,000 floating.',
        aspect: 'wide',
        credit: 'UDS Group of Hotels',
      },
      {
        src: '/images/venues/uds-sea-view-room.jpg',
        alt: 'Premium Sea View Room with carved wooden bed, sitting lounge, and balcony facing the Arabian Sea',
        title: 'Premium Sea View Room',
        caption: 'Spacious 617 sq. ft. coastal rooms combining carved wood interiors with a private lounge and Arabian Sea balcony.',
        aspect: 'wide',
        credit: 'UDS Group of Hotels',
      },
      {
        src: '/images/venues/uds-facade-lamp.jpg',
        alt: 'Curved facade of Uday Samudra Leisure Beach Hotel showing the traditional Keralam oil-lamp mural beside the pool deck',
        title: 'Poolside wing & Keralam motif',
        caption: 'Signature terracotta eaves, colonnaded verandahs, and a sculpted Keralam nilavilakku mural rising over the central pool.',
        aspect: 'wide',
        credit: 'UDS Group of Hotels',
      },
      {
        src: '/images/venues/uds-bay-hall.jpg',
        alt: 'Bay Hall conference and dining room with pitched timber ceiling and wide windows facing palms and the coast',
        title: 'Bay Hall',
        caption: 'An airy 1,815 sq. ft. hall framed by coastal views and natural daylight for parallel sessions and faculty dinners.',
        aspect: 'wide',
        credit: 'UDS Group of Hotels',
      },
      {
        src: '/images/venues/uds-veranda-dining.jpg',
        alt: 'Open-air garden veranda dining terrace at Uday Samudra looking across bougainvillea and tiled roofs',
        title: 'Garden veranda dining',
        caption: 'Shaded open-air dining overlooking bougainvillea beds, tropical palms, and traditional sloping Keralam roofs.',
        aspect: 'wide',
        credit: 'UDS Group of Hotels',
      },
      {
        src: '/images/venues/uds-suite.jpg',
        alt: 'Suite bedroom at Uday Samudra with quilted gold headboard wall, dark teak desk, and sofa lounge',
        title: 'Executive & lounge suites',
        caption: 'Warm timber finishes and generous living space tailored for visiting faculty, speakers, and families.',
        aspect: 'wide',
        credit: 'UDS Group of Hotels',
      },
    ],
    spacesHeading: 'Convention & event spaces',
    spacesIntro:
      'Listed below are the published indoor hall capacities at Hotel Udayasamudra, alongside beachfront and poolside lawns.',
    spaces: [
      {
        name: 'Vizhinjam Hall',
        area: '5,904 sq. ft.',
        theatre: '700',
        floating: '1,000',
        cluster: '240',
        classroom: '170',
        boardroom: '54',
      },
      {
        name: 'Light House Hall',
        area: '2,274 sq. ft.',
        theatre: '250',
        floating: '500',
        cluster: '100',
        classroom: '80',
        boardroom: '36',
      },
      {
        name: 'Bay Hall',
        area: '1,815 sq. ft.',
        theatre: '200',
        floating: '250',
        cluster: '80',
        classroom: '75',
        boardroom: '42',
      },
      {
        name: 'Aqua Hall & Cascade Hall',
        area: '1,743 sq. ft. each',
        theatre: '150',
        floating: '250',
        cluster: '80',
        classroom: '80',
        note: 'Twin halls suited for parallel tracks and workshops',
      },
      {
        name: 'Waves Hall & Boardroom',
        theatre: '150 (Waves)',
        boardroom: '18 (Boardroom)',
        note: 'Plus open-air beachfront and three poolside venues',
      },
    ],
    avHighlights: [
      'JBL conference audio',
      'Wireless handheld & lapel mics',
      'LED video walls',
      'LCD & video projection',
      'Business centre support',
      'Complimentary Wi-Fi',
    ],
    accommodationSummary:
      'Nine room and suite categories spanning garden courtyards, pool decks, and direct Arabian Sea frontages.',
    roomCategories: [
      { name: 'Standard, Atrium & Pool View', detail: '236–359 sq. ft. · Courtyard or pool outlook' },
      { name: 'Coastal View & Premium Sea View', detail: '391–617 sq. ft. · Balcony facing the sea' },
      { name: 'Lounge & Lounge Seaview Suites', detail: '632–686 sq. ft. · Extended living space' },
      { name: 'Ocean Breeze & Grand Family Suites', detail: '766–1,620 sq. ft. · Separate living/dining' },
    ],
    checkInOut: 'Check-in typically from 2:00 PM · Check-out 11:00 AM (confirm with the hotel)',
    dining: [
      { name: 'Grasshopper', style: 'All-day dining & bar', description: 'Sumptuous buffets, live counters, and regional Keralam & global cuisine.' },
      { name: 'Courtyard', style: 'Garden à la carte', description: 'Indian, Continental, grills, and fresh local seafood beside the gardens.' },
      { name: 'Swastha', style: 'Pure vegetarian', description: 'Laid-back coastal dining overlooking the swimming pool and ocean.' },
      { name: 'Reunion', style: 'Gastropub', description: 'Relaxed evening hangout surrounded by lush tropical greenery.' },
      { name: 'Lounge & Horse Shoe Bar', style: 'Poolside & bar', description: 'Ocean-view bites, coffee, and evening beverages by the water.' },
    ],
    wellness: [
      'Three outdoor freshwater swimming pools',
      'Ayur Ashram for traditional Keralam Ayurveda',
      'Ocean Spa with steam & jacuzzi facilities',
      'Yoga pavilion, fitness centre & games room',
      'Direct beachfront walkway onto Samudra Beach',
      '24-hour front desk, concierge & doctor on call',
    ],
    distances: [
      { place: 'Trivandrum International Airport (TRV)', distance: '12–15 km', note: '20–25 min drive' },
      { place: 'Thiruvananthapuram Central Railway Station', distance: '~13 km', note: '25–30 min drive' },
      { place: 'Kovalam Lighthouse Beach', distance: '0.5 km', note: 'Short coastal walk south' },
      { place: 'Vizhinjam Harbour & town', distance: '~4.4 km', note: '10–15 min drive' },
      { place: 'Poovar Island Resort', distance: '~18 km', note: '~30 min drive south' },
    ],
    address: 'G. V. Raja Road, Samudra Beach, Kovalam, Thiruvananthapuram – 695 527, Keralam, India',
    phones: ['+91 471 248 3222', '+91 93872 17501'],
    email: 'crs@udshotels.com',
    officialLinks: [
      { label: 'Official hotel site', url: 'https://www.udshotels.com/uday-samudra-leisure-beach-hotel-spa/' },
      { label: 'Events & halls', url: 'https://www.udshotels.com/uday-samudra-leisure-beach-hotel-spa/events/events-in-kovalam.html' },
      { label: 'Dining guide', url: 'https://www.udshotels.com/uday-samudra-leisure-beach-hotel-spa/dining.html' },
      { label: 'Photo gallery', url: 'https://www.udshotels.com/uday-samudra-leisure-beach-hotel-spa/gallery.html' },
    ],
    creditNote: 'Official Hotel Udayasamudra photographs courtesy of UDS Group of Hotels (udshotels.com).',
  },
  poovar: {
    key: 'poovar',
    area: 'Poovar',
    name: 'Poovar Island Resort',
    shortName: 'Poovar Island Resort',
    programme: 'Nearby destination',
    badge: '25-Acre Estuary Island Resort',
    tagline: 'A quiet backwater island framed by the Neyyar River, mangroves, and golden sandbar.',
    cardImage: '/images/venues/poovar-ayurveda-village.jpg',
    cardFocus: 'center 55%',
    galleryLayout: 'editorial-portrait',
    galleryKicker: 'Inside the island resort',
    galleryHeading: 'A glimpse of Poovar Island Resort',
    gallerySubtitle:
      'Floating cottages, shaded mangrove channels, pitched-roof Keralam pavilions, and the dedicated Ayurveda Village.',
    overview: [
      'Spread across 25 lush acres where the Neyyar River meets the Arabian Sea, Poovar Island Resort sits on a secluded island. Guests arrive by a scenic ~10-minute boat crossing from the mainland Poovar Boat Jetty.',
      'Traditional red-tiled land cottages and distinctive floating cottages sit alongside the air-conditioned Emerald conference hall, multi-cuisine and floating restaurants, a swim-up pool bar, and the dedicated Poovar Ayurveda Village with its own medicinal herbarium.',
    ],
    allocationNote:
      'Check boat times and room availability directly with the resort before you travel.',
    facts: [
      {
        icon: 'bed',
        value: '86 Cottages',
        label: 'Cottages & suites',
        detail: 'Floating cottages, land cottages & Maharaja Suites',
      },
      {
        icon: 'building',
        value: '250 Pax',
        label: 'The Emerald hall',
        detail: 'Air-conditioned hall suited for residential training',
      },
      {
        icon: 'sailboat',
        value: '10-min Boat',
        label: 'Island arrival',
        detail: 'Scenic crossing from Poovar Boat Jetty',
      },
      {
        icon: 'plane',
        value: '~30 km',
        label: 'From TRV Airport',
        detail: 'Approx. 50–60 minutes by road to jetty',
      },
    ],
    photos: [
      {
        src: '/images/trivandrum/poovar-sunset.jpg',
        alt: 'Aerial view at sunset of the red-roofed floating cottages of Poovar Island Resort along the Neyyar, with boats heading toward the sea',
        title: 'Floating cottages at sunset',
        caption: 'Evening over the Neyyar estuary: the floating cottages line the river where it meets the Arabian Sea.',
        aspect: 'wide',
        credit: 'ISPAE 2027 archive',
        focus: 'center 60%',
      },
      {
        src: '/images/venues/poovar-ayurveda-village.jpg',
        alt: 'Traditional Keralam tiled roofs and circular red-leaf garden framing the Ayurveda Village entrance at Poovar Island Resort',
        title: 'Poovar Ayurveda Village',
        caption: 'Dedicated wellness courtyard surrounded by coconut palms, slate-tiled pavilions, and manicured medicinal gardens.',
        aspect: 'wide',
        credit: 'Poovar Island Resort',
        focus: 'center 52%',
      },
      {
        src: '/images/trivandrum/poovar.jpg',
        alt: 'Resort boat travelling down a shaded green mangrove channel in Poovar backwaters',
        title: 'Mangrove boat channel',
        caption: 'The serene Neyyar backwater approach leading guests from the mainland jetty to the island resort.',
        aspect: 'wide',
        credit: 'ISPAE 2027 archive',
        focus: 'center 55%',
      },
      {
        src: '/images/venues/poovar-pool-bar.jpg',
        alt: 'Turquoise swimming pool with thatched sunken pool bar reflecting Keralam-tiled cottages and tall palms',
        title: 'Swimming pool & sunken bar',
        caption: 'Central outdoor pool featuring a swim-up thatched pavilion, loungers, and a dedicated children’s pool.',
        aspect: 'portrait',
        credit: 'Poovar Island Resort',
      },
      {
        src: '/images/venues/poovar-floating-cottages.jpg',
        alt: 'Row of thatched timber floating cottages moored on the calm backwaters at Poovar Island Resort',
        title: 'Floating cottages',
        caption: 'Signature thatched timber cottages resting directly atop the peaceful Poovar estuary.',
        aspect: 'portrait',
        credit: 'Poovar Island Resort',
      },
      {
        src: '/images/venues/poovar-floating-view.jpg',
        alt: 'Interior of a Poovar floating cottage opening to a sunlit timber deck over wide blue backwaters',
        title: 'Lagoon deck views',
        caption: 'Private timber verandas opening straight onto the wide backwater channel and golden sandbar horizon.',
        aspect: 'portrait',
        credit: 'Poovar Island Resort',
      },
      {
        src: '/images/venues/poovar-dining-buffet.jpg',
        alt: 'Open-sided timber-roofed dining pavilion showcasing a vibrant tropical fruit buffet at Poovar Island Resort',
        title: 'Tropical dining pavilion',
        caption: 'Airy high-beam dining rooms offering fresh tropical produce, regional Keralam flavours, and buffet spreads.',
        aspect: 'portrait',
        credit: 'Poovar Island Resort',
      },
      {
        src: '/images/venues/poovar-lantern-hall.jpg',
        alt: 'Poovar dining hall illuminated by clustered brass hurricane lanterns under a soaring wooden roof',
        title: 'Lantern-lit dining hall',
        caption: 'Warm evening dining beneath pitched Keralam timber ceilings and clusters of brass lanterns.',
        aspect: 'portrait',
        credit: 'Poovar Island Resort',
      },
      {
        src: '/images/venues/poovar-land-cottage.jpg',
        alt: 'Traditional land cottage bedroom with carved teak bed, warm yellow walls, and exposed dark wood rafters',
        title: 'Land cottages',
        caption: 'Air-conditioned heritage-style cottages featuring pitched dark-wood roofs and tranquil garden surroundings.',
        aspect: 'portrait',
        credit: 'Poovar Island Resort',
      },
    ],
    spacesHeading: 'Conference & training space',
    spacesIntro:
      'Designed for focused residential meetings away from city traffic, Poovar Island Resort centres on The Emerald hall.',
    spaces: [
      {
        name: 'The Emerald Conference Hall',
        area: '~2,800 sq. ft. (71 × 40 ft)',
        theatre: '250',
        note: 'Air-conditioned, ethnic-styled hall with modern AV support—previously hosted multi-day international residential training programmes.',
      },
      {
        name: 'Outdoor estuary lawns',
        note: 'Scenic waterfront clearings and pavilion spaces suitable for group breaks, discussions, and evening gatherings.',
      },
    ],
    avHighlights: [
      'Audio-visual conference setup',
      'Flexible seating layouts',
      'Residential training experience',
      'Lobby Wi-Fi',
      'Business & guest relations desk',
      'On-call doctor & 24-hr security',
    ],
    accommodationSummary:
      '86 air-conditioned cottages and suites across 25 acres—choose between serene backwater living or garden land cottages.',
    roomCategories: [
      { name: 'Floating & Deluxe Floating Cottages', detail: 'Moored on the estuary with private decks' },
      { name: 'Superior & Premium Land Cottages', detail: 'Red-tiled Keralam roofs amid palm gardens' },
      { name: 'Ayurveda Village Cottages & Suites', detail: 'Quiet enclave beside the herbarium & therapy wing' },
      { name: 'Maharaja Suites', detail: 'Spacious signature suites with traditional furnishings' },
    ],
    checkInOut: 'Check-in from 2:00 PM · Check-out 11:00 AM',
    dining: [
      { name: "Tiffin's Restaurant", style: 'Multi-cuisine & coffee shop', description: 'Indian, Continental, Asian, and regional Keralam buffets and à la carte menus.' },
      { name: 'Floating Restaurant', style: 'Backwater dining', description: 'Scenic dining experience out on the calm estuary waters.' },
      { name: 'Ayurveda Restaurant', style: 'Wellness cuisine', description: 'Light, health-conscious meals tailored to Ayurveda Village guests.' },
      { name: 'Kappa Bar & Sunken Bar', style: 'Evening & poolside', description: 'Unwind by the water at the swim-up pool bar or evening lounge.' },
    ],
    wellness: [
      'Poovar Ayurveda Village with 46+ traditional therapies',
      'Medicinal herbarium & yoga / meditation sessions',
      'Outdoor swimming pool, kids’ pool & sunken bar',
      'Backwater mangrove & sunset boat cruises',
      'Library, indoor games & beach volleyball',
      'Airport pickup & boat jetty transfer assistance',
    ],
    distances: [
      { place: 'Poovar Boat Jetty (mainland embarkation)', distance: '10-min boat ride', note: 'Island reached exclusively by boat' },
      { place: 'Hotel Udayasamudra, Kovalam', distance: '~18 km', note: '~30 min drive north' },
      { place: 'Trivandrum International Airport (TRV)', distance: '~30 km', note: '50–60 min drive to jetty' },
    ],
    address: 'K.P. VII/911, Pozhiyoor, Poovar, Thiruvananthapuram – 695 513, Keralam, India',
    phones: ['+91 808 686 1111', '+91 471 221 2068'],
    email: 'reservations@poovarislandresort.com',
    officialLinks: [
      { label: 'Official resort site', url: 'https://www.poovarislandresorts.com/' },
      { label: 'Facilities & The Emerald', url: 'https://www.poovarislandresorts.com/facilities.php' },
      { label: 'Location & transfers', url: 'https://www.poovarislandresorts.com/location.php' },
    ],
    creditNote: 'Official Poovar Island Resort photographs courtesy of Poovar Island Resort (poovarislandresorts.com).',
  },
};
