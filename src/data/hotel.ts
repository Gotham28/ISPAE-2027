/**
 * Hotel Udayasamudra page: every fact, room and picture credit in one place.
 *
 * Not published yet. Turn HOTEL_PAGE_PUBLISHED on once the page's facts and delegate rates are final.
 */
export const HOTEL_PAGE_PUBLISHED: boolean = false;

/** Local development always shows the page; a production build shows it only once it is published. */
export const hotelPageVisible = (published: boolean, development: boolean) => published || development;

export const HOTEL_PATH = '/venue/udayasamudra';

/** Shown for every room until the hotel confirms delegate rates. */
export const ROOM_RATE = 'Rates to be announced';

const site = 'https://www.udshotels.com/uday-samudra-leisure-beach-hotel-spa';
export const HOTEL_SOURCES = {
  location: `${site}/location.html`,
  rooms: `${site}/rooms.html`,
  events: `${site}/events/events-in-kovalam.html`,
  facilities: `${site}/facilities/facilities-at-uday-samudra-leisure-beach-hotel.html`,
  spa: `${site}/rejuvenate/spa-in-kovalam.html`,
  dining: `${site}/dining.html`,
} as const;

/** Not a hotel figure: the distances this site already gives on its Venue page. */
const VENUE_PAGE = 'src/data/venueDetails.ts';

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'] as const;
export const inWords = (n: number) => WORDS[n] ?? String(n);

/** Indoor and outdoor event spaces, from the hotel's events page. */
export const EVENT_VENUES = 7;

export interface HotelFact {
  value: string;
  label: string;
  /** The hotel page the number comes from. */
  source: string;
  /** Set when the number is our own reading of that page, not a figure the hotel states. */
  note?: string;
}

export interface HotelStop {
  /** Name under the lamp on the boat line. */
  name: string;
  image: 'welcome' | 'beachfront' | 'room' | 'suite' | 'pool' | 'spa' | 'restaurant' | 'sunset' | 'veranda';
  /** Where the tour rests, and the stretch over which the words show, as positions from 0 to 1. */
  rest: number;
  from: number;
  to: number;
  title: string;
  text: string;
  facts?: HotelFact[];
  roomsLink?: boolean;
  place?: 'right' | 'high';
}

export const HOTEL_STOPS: readonly HotelStop[] = [
  { name: 'Welcome', image: 'welcome', rest: .012, from: 0, to: .06, title: 'A Kerala welcome',
    text: 'Marigolds, oil lamps and folded hands at the entrance to one of the largest beach hotels in Kerala.',
    facts: [
      { value: '5', label: 'star hotel', source: HOTEL_SOURCES.location },
      { value: String(EVENT_VENUES), label: 'event venues', source: HOTEL_SOURCES.events },
    ] },
  { name: 'Beach', image: 'beachfront', rest: .125, from: .105, to: .165, title: 'Straight off the beach',
    text: 'The hotel stands right on Samudra Beach, facing the Arabian Sea.' },
  { name: 'Rooms', image: 'room', rest: .245, from: .222, to: .285, title: 'Wake up to the sea',
    text: 'Carved wood, a sitting room of your own and a balcony facing the water.',
    facts: [{ value: '9', label: 'room types', source: HOTEL_SOURCES.rooms }], roomsLink: true },
  { name: 'Suites', image: 'suite', rest: .365, from: .342, to: .405, title: 'A suite with its own sunset',
    text: 'The Lounge Sea View Suite has a jacuzzi, a dining table and a balcony over the Arabian Sea.',
    facts: [
      { value: '4', label: 'suite types', source: HOTEL_SOURCES.rooms, note: 'Our own count of the suites in the hotel’s room list.' },
      { value: '6', label: 'guests in the largest', source: HOTEL_SOURCES.rooms },
    ] },
  { name: 'Pools', image: 'pool', rest: .485, from: .462, to: .535, title: 'Swim between sessions',
    text: 'Outdoor pools under the palms, with the sea just beyond.',
    facts: [{ value: '3', label: 'pools', source: HOTEL_SOURCES.facilities }] },
  { name: 'Spa', image: 'spa', rest: .605, from: .583, to: .645, title: 'Ayurveda in the courtyard', place: 'right',
    text: 'Ayur Ashram has its own physicians, therapists and herb garden. Ocean Spa adds massage, steam and a jacuzzi.',
    facts: [
      { value: '13', label: 'Ayurveda rooms', source: HOTEL_SOURCES.spa },
      { value: '6', label: 'spa rooms', source: HOTEL_SOURCES.spa },
    ] },
  { name: 'Dining', image: 'restaurant', rest: .725, from: .703, to: .77, title: 'Six places to eat',
    text: 'Buffets at Grasshopper, garden tables at Courtyard, pure vegetarian at Swastha and evenings at Reunion.',
    facts: [{ value: '6', label: 'restaurants and bars', source: HOTEL_SOURCES.dining }] },
  { name: 'Sunset', image: 'sunset', rest: .845, from: .822, to: .885, title: 'Dinner by the sea', place: 'high',
    text: 'Ask the team for a moonlit dinner by the beach, or a private party with your own theme.' },
  { name: 'Breakfast', image: 'veranda', rest: .972, from: .948, to: 1.01, title: 'Breakfast in the garden',
    text: 'Eat beside the bougainvillea, then walk to your first session. It is in the same hotel.', roomsLink: true },
];

/** The hotel's own film on its YouTube channel. Nothing after 47 s is usable: end cards cover the picture. */
export const HOTEL_FILM = { id: 'QthOb6cCAjw', end: 47 } as const;

/** Moving shots inside the tour: from and to on the tour, then start and end seconds in the film. */
export const FILM_SHOTS: readonly (readonly [from: number, to: number, start: number, end: number])[] = [
  [.006, .055, 4.1, 6.9],
  [.476, .525, 37.3, 39.8],
  [.596, .64, 24.9, 28],
  [.716, .762, 20.6, 22.9],
];

/** Seats and areas are the hotel's own figures. */
export const HOTEL_HALLS = [
  { name: 'Vizhinjam Hall', image: '/images/venues/uds-vizhinjam-hall.jpg', text: 'Seats up to 700 in theatre style. The largest indoor hall, at 5,904 sq. ft.', source: HOTEL_SOURCES.events },
  { name: 'Light House Hall', image: '/images/venues/uds-lighthouse-hall.jpg', text: 'Seats up to 250 in theatre style, across 2,274 sq. ft.', source: HOTEL_SOURCES.events },
  { name: 'Bay Hall', image: '/images/venues/uds-bay-hall.jpg', text: 'Seats up to 200, with daylight and wide windows onto the palms.', source: HOTEL_SOURCES.events },
] as const;

const commons = 'https://commons.wikimedia.org/wiki/File:';
const bySa = { licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' } as const;

export const HOTEL_PLACES = [
  { id: 'kovalam', name: 'Kovalam Beach', focus: '78%', text: 'Half a kilometre from the hotel. Walk down for the lighthouse and the surf.', source: VENUE_PAGE,
    author: 'Georgeumartin', file: `${commons}Kovalam_beach_trivandrum_kerala.jpg`, ...bySa },
  { id: 'temple', name: 'Padmanabhaswamy Temple', focus: '52%', text: 'The great temple of the city, mirrored in its own bathing tank.',
    author: 'Prasanth Prakash', file: `${commons}Thiruvananthapuram_Padmanabhaswamy_Temple.jpg`, ...bySa },
  { id: 'vellayani', name: 'Vellayani Lake', focus: '70%', text: 'A wide freshwater lake with wooden boats and very little noise.',
    author: 'Athulvis', file: `${commons}Vellayani_Lake_June_29.jpg`, ...bySa },
  { id: 'poovar', name: 'Poovar', focus: '60%', text: 'Palm-lined backwaters, close to where the Neyyar river meets the sea.',
    author: 'Mpcadus', file: `${commons}Reflection_neyyar_01.jpg`, licence: 'CC0', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  { id: 'napier', name: 'Napier Museum', focus: '45%', text: 'A red-brick museum from the 1800s with steep Kerala gables, set in city gardens.',
    author: 'Shagil Muzhappilangad', file: `${commons}Napier_Museum_South_side_15_45_45_372000.jpeg`, ...bySa },
] as const;

/** The nine types and their guest numbers, all from HOTEL_SOURCES.rooms. Sizes are left out: the hotel gives two figures for most rooms. */
export const HOTEL_ROOMS = [
  { id: 'standard', name: 'Standard Room', detail: 'By the pool, up to 3 guests' },
  { id: 'atrium', name: 'Atrium Room', detail: 'Pool or garden view' },
  { id: 'pool-view', name: 'Pool View Room', detail: 'Part sea view, up to 3 guests' },
  { id: 'coastal', name: 'Coastal View Room', detail: 'Up to 4 guests' },
  { id: 'premium', name: 'Premium Sea View Room', detail: 'Arabian Sea view, king-size bed' },
  { id: 'lounge', name: 'Lounge Suite', detail: 'With sitting and dining space' },
  { id: 'lounge-sea', name: 'Lounge Sea View Suite', detail: 'Sea view, with a jacuzzi' },
  { id: 'ocean-breeze', name: 'Ocean Breeze Suite', detail: 'Separate living room, up to 5 guests' },
  { id: 'family', name: 'Grand Family Suite', detail: 'The largest suite, up to 6 guests' },
] as const;

/** The heading above these, "half an hour", rounds up the Venue page's 20–25 minute airport drive. */
export const HOTEL_DISTANCES = [
  { place: 'Trivandrum International Airport', distance: '12–15 km', source: VENUE_PAGE, note: 'The hotel’s location page says about 12 km.' },
  { place: 'Thiruvananthapuram Central station', distance: 'About 13 km', source: VENUE_PAGE },
  { place: 'Kovalam Lighthouse Beach', distance: '0.5 km', source: VENUE_PAGE },
] as const;

export const HOTEL_DIRECTIONS = 'https://www.google.com/maps/dir/?api=1&destination=Uday%20Samudra%20Leisure%20Beach%20Hotel%20Kovalam';
