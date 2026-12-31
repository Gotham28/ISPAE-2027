import { EVENT_2027, KERALA_DESTINATIONS } from './conference';

export const venues = [
  {
    area: 'Kovalam',
    name: EVENT_2027.mainVenue,
    programme: 'Biennial Meeting',
    dates: EVENT_2027.mainDates,
    image: '/images/hotel-udayasamudra.jpg',
    query: 'Uday Samudra Leisure Beach Hotel & Spa, GV Raja Road, Kovalam, Kerala, India',
    arrival: 'Find the hotel on G. V. Raja Road by Samudra Beach. The airport is about 15 km away.',
    url: 'https://www.udshotels.com/uday-samudra-leisure-beach-hotel-spa/location.html',
  },
  {
    area: 'Poovar',
    name: 'Poovar Island Resort',
    programme: 'PET School',
    dates: EVENT_2027.petDates,
    image: '/images/trivandrum/poovar.jpg',
    query: 'Poovar Island Resort, Poovar, Kerala, India',
    arrival: 'Confirm the boat pickup point with the resort before setting out.',
    url: 'https://www.poovarislandresorts.com/location.php',
  },
];

export interface Stay {
  name: string;
  area: string;
  /** Where the star rating comes from. "Official" means the Ministry of Tourism register, nidhi.tourism.gov.in. */
  stars: string;
  /** Road distance to the venue on Google Maps. */
  distance: string;
  /** Google guest rating on the date in STAYS_CHECKED. */
  rating: string;
  description: string;
  phone: string;
  /** Left out when the hotel has no working website. */
  url?: string;
}

/** When the hotels below were last checked: open, star rating, distance, reviews, phone and website. */
export const STAYS_CHECKED = 'January 2027';

/** Nearest first in each group. Check a hotel's recent reviews and official star rating before adding it. */
export const stayGroups: { title: string; stays: Stay[] }[] = [
  {
    title: '5-star',
    stays: [
      {
        name: 'Taj Green Cove Resort & Spa', area: 'Kovalam', stars: 'Official 5-star',
        distance: 'About 300 m from the venue', rating: '4.6',
        description: 'A garden resort on the same road as the venue, a few minutes away on foot.',
        phone: '+91 471 661 3000', url: 'https://www.tajhotels.com/en-in/hotels/taj-green-cove',
      },
      {
        name: 'Gokulam Grand Turtle on the Beach', area: 'Kovalam', stars: 'Official 5-star',
        distance: 'About 3 km from the venue', rating: '4.4',
        description: 'On Beach Road, a short walk from Kovalam beach.',
        phone: '+91 471 251 4000', url: 'https://gokulamhotels.com/gokulam-grand-turtle-on-the-beach-resort-kovalam',
      },
      {
        name: 'The Leela Kovalam, A Raviz Hotel', area: 'Kovalam', stars: 'Official 5-star deluxe',
        distance: 'About 4 km from the venue', rating: '4.6',
        description: 'A clifftop stay overlooking the Arabian Sea and the Kovalam shore.',
        phone: '+91 471 669 1111', url: 'https://www.theleela.com/the-leela-kovalam-a-raviz-hotel',
      },
    ],
  },
  {
    title: '4-star',
    stays: [
      {
        name: 'Aadisaktthi Leisure Resort', area: 'Vellar, Kovalam', stars: '4-star on booking sites',
        distance: 'About 2.5 km from the venue', rating: '4.4',
        description: 'A quiet resort with a pool, set back from the beach.',
        phone: '+91 96331 78787', url: 'https://www.aadisaktthiresorts.com/',
      },
      {
        name: 'Uday Suites', area: 'Shanghumugham, near the airport', stars: 'Official 4-star',
        distance: 'About 13 km from the venue', rating: '4.4',
        description: 'Run by the same group as the venue. Handy for a late arrival or an early flight.',
        phone: '+91 471 250 4333', url: 'https://www.udshotels.com/uday-suites-airport-hotel/',
      },
    ],
  },
  {
    title: '3-star',
    stays: [
      {
        name: 'KTDC Samudra', area: 'Kovalam', stars: '3-star on booking sites',
        distance: 'About 300 m from the venue', rating: '4.3',
        description: 'Garden lawns by the sea, close to the meeting venue on Samudra Beach.',
        phone: '+91 471 248 0089', url: 'https://www.ktdc.com/samudra/',
      },
      {
        name: 'Swagath Holiday Resorts', area: 'Kovalam', stars: '3-star on booking sites',
        distance: 'About 3 km from the venue', rating: '4.4',
        description: 'On Beach Road, with a pool and a rooftop restaurant.',
        phone: '+91 98470 60880', url: 'http://www.swagathresort.com/',
      },
      {
        name: 'Hotel Port Palace', area: 'Mukkola, Vizhinjam', stars: 'Official 3-star',
        distance: 'About 5 km from the venue', rating: '4.0',
        description: 'Inland near the highway. You will need a car or taxi to reach the beach.',
        phone: '+91 471 248 4242', url: 'https://www.portpalacekovalam.com/',
      },
    ],
  },
  {
    title: 'Budget',
    stays: [
      {
        name: 'Ganesh House Homestay', area: 'Kovalam', stars: 'Homestay',
        distance: 'About 600 m from the venue', rating: '4.8',
        description: 'A small family-run homestay near Samudra Beach, within walking distance of the venue.',
        phone: '+91 99950 12627', url: 'https://www.theganeshhouse.com/',
      },
      {
        name: "Rock 'n' Beach", area: 'Kovalam', stars: '2-star on booking sites',
        distance: 'About 3 km from the venue', rating: '4.2',
        description: "Simple rooms beside Eve's Beach.",
        phone: '+91 471 248 6677', url: 'http://www.hotelrocknbeach.com/',
      },
      {
        name: 'Hotel Marine Palace', area: 'Kovalam', stars: 'Official 2-star',
        distance: 'About 3.5 km from the venue', rating: '3.9',
        description: 'A minute from the beach, with a small pool.',
        phone: '+91 471 248 1428',
      },
    ],
  },
  {
    title: 'Poovar',
    stays: [
      {
        name: 'Estuary Sarovar Premiere', area: 'Poovar', stars: '5-star on booking sites',
        distance: 'About 1.5 km from Poovar Island Resort', rating: '4.3',
        description: 'Rooms and cottages by the estuary near the PET School venue.',
        phone: '+91 471 222 9222', url: 'https://www.sarovarhotels.com/hotels-in-poovar-island-kerala/estuary-sarovar-premiere-poovar',
      },
    ],
  },
];

export const stays = stayGroups.flatMap(group => group.stays);

export const outings = [
  {
    id: 'samudra',
    name: 'Samudra Beach',
    image: '/images/trivandrum/samudra-beach.jpg',
    category: 'Kovalam',
    description: 'Take a walk beside the fishing boats or settle in for a seaside meal near the conference hotel.',
    url: 'https://www.keralatourism.org/destination/samudra-beach-kovalam/134/',
  },
  {
    id: 'vellayani',
    name: 'Vellayani Lake',
    image: '/images/trivandrum/vellayani-lake.jpg',
    category: 'Near Kovalam',
    description: 'Trade the surf for still water. Bring binoculars for a morning of birdwatching along the lake.',
    url: 'https://www.keralatourism.org/kerala-article/2022/vellayani-thiruvananthapuram/1222',
  },
  ...KERALA_DESTINATIONS,
  {
    id: 'kuthira-malika',
    name: 'Kuthira Malika Palace',
    image: '/images/trivandrum/kuthira-malika.jpg',
    category: 'East Fort · Thiruvananthapuram',
    description: 'Travancore-era palace museum beside the temple.',
  },
  {
    id: 'shanghumukham',
    name: 'Shanghumukham Beach',
    image: '/images/trivandrum/shanghumukham.jpg',
    category: 'City beach · Thiruvananthapuram',
    description: 'City beach known for its sunsets.',
  },
  {
    id: 'kanyakumari',
    name: 'Kanyakumari',
    image: '/images/trivandrum/kanyakumari.jpg',
    category: 'Tamil Nadu',
    description: 'The southern tip of mainland India, where three seas meet.',
  },
];

// Use a single, searchable pin for excursions that combine multiple sights.
export const excursionGroups = [
  { name: 'Near the venues', places: [
    { id: 'samudra', pin: 'Samudra Beach, Kovalam' },
    { id: 'poovar-estuary', pin: 'Poovar Golden Sand Beach, Poovar' },
    { id: 'kovalam-beach', pin: 'Vizhinjam Lighthouse, Kovalam' },
    { id: 'vellayani', pin: 'Vellayani Lake, Thiruvananthapuram' },
  ] },
  { name: 'In the city', places: [
    { id: 'padmanabhaswamy', pin: 'Sree Padmanabhaswamy Temple, Thiruvananthapuram' },
    { id: 'kuthira-malika', pin: 'Kuthira Malika Palace Museum, Thiruvananthapuram' },
    { id: 'napier-museum', pin: 'Napier Museum, Thiruvananthapuram' },
    { id: 'shanghumukham', pin: 'Shanghumukham Beach, Thiruvananthapuram' },
  ] },
  { name: 'Day trips', places: [
    { id: 'varkala-cliff', pin: 'Varkala Cliff' },
    { id: 'ponmudi-hills', pin: 'Ponmudi Hill Station' },
    { id: 'kanyakumari', pin: 'Kanyakumari Beach, Tamil Nadu' },
  ] },
];
