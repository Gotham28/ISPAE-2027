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

export const stays = [
  {
    name: 'KTDC Samudra',
    area: 'Kovalam',
    image: '/images/trivandrum/samudra-beach.jpg',
    description: 'Garden lawns by the sea, close to the meeting venue on Samudra Beach.',
    url: 'https://www.ktdc.com/samudra/',
  },
  {
    name: 'The Leela Kovalam, A Raviz Hotel',
    area: 'Kovalam',
    image: '/images/trivandrum/kovalam.jpg',
    description: 'A clifftop stay overlooking the Arabian Sea and the Kovalam shore.',
    url: 'https://www.theleela.com/the-leela-kovalam-a-raviz-hotel',
  },
  {
    name: 'Estuary Sarovar Premiere',
    area: 'Poovar',
    image: '/images/trivandrum/poovar.jpg',
    description: 'Rooms and cottages by the estuary for an extra night in Poovar.',
    url: 'https://www.sarovarhotels.com/hotels-in-poovar-island-kerala/estuary-sarovar-premiere-poovar',
  },
];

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
