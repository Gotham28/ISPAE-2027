import { EVENT_FACTS } from '../config/event';
import { abbreviated, withoutYear } from './conference';
import { outings, venues } from './travel';

// Fixed rules for "Plan my Kerala trip". No AI, prices or bookings.
// Place facts were read on 2026-12-24 from the official page linked on each place. Drive times are from Kovalam, as
// listed by The Leela Kovalam (theleela.com/the-leela-kovalam-a-raviz-hotel/explore-destinations). Ponmudi is Kerala
// Tourism's 1 hr 47 min from the city plus the drive to the city.

/** "15–17 October 2027" → [15, 17]. The meeting and PET fall in the same month; a test checks this. */
const dayRange = (dates: string) => (/^(\d+)–(\d+) /.exec(dates)?.slice(1) ?? []).map(Number);
const MEETING = dayRange(EVENT_FACTS.meetingDates);
const PET = dayRange(EVENT_FACTS.petDates);
const MONTH = EVENT_FACTS.meetingStartIso.slice(0, 7);
const shortDates = (dates: string) => abbreviated(withoutYear(dates));

export const PURPOSES = [
  { id: 'meeting', label: 'The meeting', detail: shortDates(EVENT_FACTS.meetingDates) },
  { id: 'pet', label: 'PET', detail: shortDates(EVENT_FACTS.petDates) },
  { id: 'both', label: 'PET and the meeting', detail: `${PET[0]}–${shortDates(EVENT_FACTS.meetingDates).split('–')[1]}` },
  { id: 'kerala', label: 'Just Keralam', detail: `${shortDates(EVENT_FACTS.meetingDates)}, all free` },
] as const;
export const PARTIES = [
  { id: 'alone', label: 'On my own' },
  { id: 'partner', label: 'My partner' },
  { id: 'children', label: 'Children' },
  { id: 'parents', label: 'My parents' },
] as const;
export const LIKES = [
  { id: 'beach', label: 'Beach' },
  { id: 'backwaters', label: 'Backwaters' },
  { id: 'heritage', label: 'Heritage' },
  { id: 'nature', label: 'Nature' },
  { id: 'slow', label: 'Slow days' },
] as const;
export const MAX_EXTRA = 3;

type Like = typeof LIKES[number]['id'];
export interface Answers {
  purpose: typeof PURPOSES[number]['id'];
  before: number;
  after: number;
  party: typeof PARTIES[number]['id'];
  likes: Like[];
}
export const DEFAULT_ANSWERS: Answers = { purpose: 'meeting', before: 1, after: 1, party: 'alone', likes: [] };

export interface TripPlace {
  id: string;
  name: string;
  image: string;
  travel: string;
  how: string;
  /** Opening times, dress rule and anything else to know first. */
  notes: string[];
  likes: Like[];
  /** Order within a day, and the time of day it suits. */
  rank: number;
  best: string;
  second: string;
  /** A day of its own. */
  far?: boolean;
  /** Close enough for a spare hour on a meeting day or a PET day. */
  near?: 'meeting' | 'pet';
  appeal: number;
  pin: string;
  url: string;
}

const photo = (id: string) => outings.find(item => item.id === id)!.image;
const [hotel, resort] = venues;

/** Outings on the Venue page that the planner leaves out: the palace is named with the temple beside it, and no plan covers the others yet. */
export const NOT_PLANNED = ['kuthira-malika', 'shanghumukham', 'kanyakumari'] as const;

export const PLACES: TripPlace[] = [
  {
    id: 'samudra', name: 'Samudra Beach', image: photo('samudra'),
    travel: 'Beside Hotel Udayasamudra', how: 'Walk out from the beach side of the hotel.',
    notes: [], likes: ['beach', 'slow'], rank: 5, best: 'Late afternoon', second: 'Late afternoon', near: 'meeting', appeal: 5,
    pin: 'Samudra Beach, Kovalam', url: 'https://www.keralatourism.org/destination/samudra-beach-kovalam/134/',
  },
  {
    id: 'kovalam-beach', name: 'Kovalam and Lighthouse Beach', image: photo('kovalam-beach'),
    travel: 'A short way south of the hotel', how: 'Walk along the shore or take an auto-rickshaw.',
    notes: [], likes: ['beach'], rank: 5, best: 'Late afternoon', second: 'Late afternoon', near: 'meeting', appeal: 7,
    pin: 'Vizhinjam Lighthouse, Kovalam', url: 'https://www.dtpcthiruvananthapuram.com/destination/kovalam-beach',
  },
  {
    id: 'vellayani', name: 'Vellayani Lake', image: photo('vellayani'),
    travel: 'About 20 min by car', how: 'Take a taxi or an auto-rickshaw.',
    notes: ['Bring binoculars if you enjoy birds.'], likes: ['nature', 'slow'],
    rank: 3, best: 'Morning', second: 'Afternoon', appeal: 5,
    pin: 'Vellayani Lake, Thiruvananthapuram', url: 'https://www.keralatourism.org/kerala-article/2022/vellayani-thiruvananthapuram/1222',
  },
  {
    id: 'poovar-estuary', name: 'Poovar backwaters', image: photo('poovar-estuary'),
    travel: 'About 30 min by car', how: 'Take a taxi to Poovar, then a boat arranged there.',
    notes: ['The beach can only be reached by boat.'], likes: ['backwaters', 'beach'],
    rank: 2, best: 'Morning', second: 'Afternoon', near: 'pet', appeal: 8,
    pin: 'Poovar Golden Sand Beach, Poovar', url: 'https://www.keralatourism.org/destination/poovar-beach/350',
  },
  {
    id: 'padmanabhaswamy', name: 'Sree Padmanabhaswamy Temple', image: photo('padmanabhaswamy'),
    travel: 'About 25 min by car', how: 'Take a taxi to East Fort in the city.',
    notes: [
      'Morning worship is in short slots and ends at 12 noon. The temple is shut in the afternoon.',
      'Only Hindus may go inside. Everyone can see the tower from outside, and Kuthira Malika Palace beside it (closed on Mondays).',
      'To go inside, men wear a mundu or dhoti with no shirt. Women wear a sari, set-mundu, half-sari, or skirt and blouse. Dhotis can be hired at the entrance.',
    ],
    likes: ['heritage'], rank: 1, best: 'Morning', second: 'Morning', appeal: 7,
    pin: 'Sree Padmanabhaswamy Temple, Thiruvananthapuram',
    url: 'https://www.keralatourism.org/destination/padmanabha-swamy-temple-thiruvananthapuram/13',
  },
  {
    id: 'napier-museum', name: 'Napier Museum', image: photo('napier-museum'),
    travel: 'About 35 min by car', how: 'Take a taxi to the museum gardens in the city.',
    notes: ['Open 10 am to 4.45 pm, and from 1 pm on Wednesdays. Last ticket 4.30 pm. Closed on Mondays.'],
    likes: ['heritage'], rank: 4, best: 'Morning', second: 'Afternoon', appeal: 6,
    pin: 'Napier Museum, Thiruvananthapuram', url: 'https://www.keralatourism.org/destination/napier-museum-thiruvananthapuram/327',
  },
  {
    id: 'varkala-cliff', name: 'Varkala Cliff', image: photo('varkala-cliff'),
    travel: 'About 1 hr 30 min by car', how: 'Take a taxi for the day, or a train from Thiruvananthapuram Central to Varkala.',
    notes: [], likes: ['beach', 'nature'], rank: 1, best: 'Start early', second: 'Start early', far: true, appeal: 7,
    pin: 'Varkala Cliff', url: 'https://www.keralatourism.org/destination/varkala-beach/328',
  },
  {
    id: 'ponmudi-hills', name: 'Ponmudi Hills', image: photo('ponmudi-hills'),
    travel: 'More than 2 hours by car', how: 'Take a taxi for the day.',
    notes: ['Open 8 am to 5 pm.', 'Take a light jacket and good shoes.'], likes: ['nature'],
    rank: 1, best: 'Start early', second: 'Start early', far: true, appeal: 6,
    pin: 'Ponmudi Hill Station', url: 'https://www.dtpcthiruvananthapuram.com/destination/ponmudi',
  },
  {
    id: 'hotel', name: 'Slow time at your hotel', image: hotel.image,
    travel: 'No travel', how: 'Hotel Udayasamudra has a pool, a spa and the beach outside.',
    notes: [], likes: ['slow'], rank: 6, best: 'Any time', second: 'Any time', near: 'meeting', appeal: 1,
    pin: hotel.query, url: hotel.url,
  },
  {
    id: 'resort', name: 'Slow time at Poovar Island Resort', image: resort.image,
    travel: 'No travel', how: 'The resort has a pool and gardens beside the backwaters.',
    notes: [], likes: ['slow'], rank: 6, best: 'Any time', second: 'Any time', near: 'pet', appeal: 1,
    pin: resort.query, url: resort.url,
  },
];
const byId = new Map(PLACES.map(place => [place.id, place]));
export const placeOf = (id: string) => byId.get(id)!;

export interface TripDay {
  date: string;
  kind: 'free' | 'meeting' | 'pet';
  title: string;
  /** Where the visitor sleeps. PET is residential, so PET guests are in Poovar until the meeting. */
  base: 'kovalam' | 'poovar';
}
const CORE = { meeting: MEETING, pet: PET, both: [PET[0], MEETING[1]], kerala: MEETING };

export function tripDays({ purpose, before, after }: Answers): TripDay[] {
  const [first, last] = CORE[purpose];
  return Array.from({ length: last - first + 1 + before + after }, (_, i) => {
    const day = first - before + i;
    const date = `${MONTH}-${String(day).padStart(2, '0')}`;
    const base = purpose === 'pet' || (purpose === 'both' && day < MEETING[0]) ? 'poovar' : 'kovalam';
    if (day < first || day > last || purpose === 'kerala') return { date, base, kind: 'free', title: 'Free day' };
    if (purpose === 'pet' || day < MEETING[0]) return { date, base, kind: 'pet', title: 'PET programme' };
    return { date, base, kind: 'meeting', title: `${purpose === 'both' && day === PET[1] ? 'PET ends · ' : ''}Meeting day ${day - MEETING[0] + 1}` };
  });
}

export const dayLabel = (date: string) =>
  new Date(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const weekday = (date: string) => new Date(date).getUTCDay();
const MONDAY = 1;
const WEDNESDAY = 3;
// The museum shuts for Mahanavami. The 2027 date is not on an official page we could read, so both likely days are left out.
const MUSEUM_HOLIDAYS = ['2027-10-09', '2027-10-10'];

export function allowed(id: string, day: TripDay) {
  const place = placeOf(id);
  if (id === 'napier-museum' && (weekday(day.date) === MONDAY || MUSEUM_HOLIDAYS.includes(day.date))) return false;
  return day.kind === 'free' ? id !== (day.base === 'poovar' ? 'hotel' : 'resort') : place.near === day.kind;
}
/** Whether these places can share a day. */
function fits(ids: string[], day: TripDay) {
  if (ids.length > (day.kind === 'free' ? 2 : 1)) return false;
  return ids.length < 2 || !ids.some(id => placeOf(id).far);
}
const inOrder = (ids: string[]) => [...ids].sort((a, b) => placeOf(a).rank - placeOf(b).rank);

export function timeOfDay(id: string, day: TripDay, index: number) {
  if (day.kind !== 'free') return 'If you have time';
  if (id === 'napier-museum' && weekday(day.date) === WEDNESDAY) return 'Afternoon, from 1 pm';
  return index ? placeOf(id).second : placeOf(id).best;
}
export const travelTo = (id: string, day: TripDay) =>
  day.base === 'kovalam' || id === 'resort' ? placeOf(id).travel
    : id === 'poovar-estuary' ? 'Around the resort'
      : placeOf(id).near === 'meeting' ? 'In Kovalam, about 30 min by car from Poovar' : `${placeOf(id).travel} from Kovalam`;
export const howTo = (id: string, day: TripDay) =>
  day.base === 'kovalam' || !placeOf(id).near || id === 'resort' ? placeOf(id).how
    : id === 'poovar-estuary' ? 'Ask the resort about a boat ride.' : 'Take a taxi to the beach.';
export const travelBase = ({ purpose }: Answers) => 'Travel times are rough and start from Hotel Udayasamudra, Kovalam.'
  + (purpose === 'pet' || purpose === 'both' ? ' Poovar is about 30 min further south.' : '');

/** Children and parents get one place a day and fewer long drives. */
const gentle = (answers: Answers) => answers.party === 'children' || answers.party === 'parents';

function score(id: string, answers: Answers, day: TripDay, edge: boolean) {
  const place = placeOf(id);
  const matches = place.likes.filter(like => answers.likes.includes(like)).length;
  const liked = matches ? 7 + matches * 3 : 0;
  // The small date term puts a PET suggestion on an early day, not after a run of bare ones.
  if (day.kind !== 'free') return 1 + (place.appeal + liked) / 20 - Number(day.date.slice(-2)) / 1000;
  // PET guests already stay on these backwaters, so a day trip there would be wasted.
  if (id === 'poovar-estuary' && ['pet', 'both'].includes(answers.purpose)) return -20;
  return place.appeal + liked - (place.far ? (edge ? 4 : 0) + (gentle(answers) ? 8 : 0) : 0);
}

const PAIRS: Record<string, string[]> = {
  padmanabhaswamy: ['napier-museum'],
  'napier-museum': ['padmanabhaswamy'],
  vellayani: ['kovalam-beach', 'samudra'],
};

/** The places for each day, as ids. Picks the best mix over the whole trip, so no day is starved by an earlier one. */
export function makePlan(answers: Answers): string[][] {
  const days = tripDays(answers);
  type Pick = { total: number; ids: string[] };
  // Best way to have used exactly these places so far, keyed by places used and whether the last day was a long trip.
  let best = new Map<number, Pick>([[0, { total: 0, ids: [] }]]);
  days.forEach((day, i) => {
    const edge = i === 0 || i === days.length - 1;
    const choices = PLACES.flatMap((place, bit) => allowed(place.id, day)
      ? [{ id: place.id, bit: 2 << bit, far: !!place.far, points: score(place.id, answers, day, edge) }] : []);
    const next = new Map<number, Pick>();
    const keep = (key: number, total: number, ids: string[], id: string) => {
      const rival = next.get(key);
      if (!rival || total > rival.total) next.set(key, { total, ids: [...ids, id] });
    };
    for (const [key, { total, ids }] of best) {
      const used = key & ~1;
      // Only PET days may go without: just two places are near the resort.
      if (day.kind === 'pet') keep(used, total, ids, '');
      for (const { id, bit, far, points } of choices) {
        if (used & bit) continue;
        keep(used | bit | (far ? 1 : 0), total + points - (far && key & 1 ? 6 : 0), ids, id);
      }
    }
    best = next;
  });
  const { ids } = [...best.values()].reduce((a, b) => b.total > a.total ? b : a);
  const plan = ids.map(id => id ? [id] : []);
  if (gentle(answers)) return plan;
  days.forEach((day, i) => {
    if (day.kind !== 'free') return;
    const partner = PAIRS[plan[i][0]]?.find(id => allowed(id, day) && !plan.flat().includes(id));
    if (partner) plan[i] = inOrder([...plan[i], partner]);
  });
  return plan;
}

const replace = (ids: string[], from: string, to: string) => inOrder([...ids.filter(id => id !== from), to]);

/** Places that could take this one's turn: an unused place, or one from another day if the two can trade. */
export function swapOptions(answers: Answers, plan: string[][], index: number, current = '') {
  const days = tripDays(answers);
  return PLACES.flatMap(({ id }) => {
    if (id === current || plan[index].includes(id)) return [];
    if (!allowed(id, days[index]) || !fits(replace(plan[index], current, id), days[index])) return [];
    const from = plan.findIndex(ids => ids.includes(id));
    if (from < 0) return [{ id, from }];
    const trade = current && allowed(current, days[from]) && fits(replace(plan[from], id, current), days[from]);
    return trade ? [{ id, from }] : [];
  });
}
export function swapPlace(plan: string[][], index: number, current: string, id: string) {
  const from = plan.findIndex(ids => ids.includes(id));
  return plan.map((ids, i) => i === index ? replace(ids, current, id) : i === from ? replace(ids, id, current) : ids);
}
export const removePlace = (plan: string[][], index: number, id: string) =>
  plan.map((ids, i) => i === index ? ids.filter(other => other !== id) : ids);

/** Rain is possible in mid-October, so each day out has something indoors or nearby. */
export function rainPlan(answers: Answers, plan: string[][], index: number): { id: string; text: string } | null {
  const day = tripDays(answers)[index];
  const ids = plan[index];
  if (day.kind !== 'free' || !ids.length || ids[0] === 'hotel' || ids[0] === 'resort') return null;
  if (ids.includes('napier-museum')) return { id: 'napier-museum', text: 'The museum is indoors, so keep that part.' };
  if (ids.includes('padmanabhaswamy') && weekday(day.date) !== MONDAY) {
    return { id: 'padmanabhaswamy', text: 'Kuthira Malika Palace, beside the temple, is indoors.' };
  }
  if (allowed('napier-museum', day) && !plan.flat().includes('napier-museum')) {
    return { id: 'napier-museum', text: `Try Napier Museum in the city, open ${weekday(day.date) === WEDNESDAY ? 'from 1 pm' : '10 am to 4.45 pm'}.` };
  }
  return { id: day.base === 'poovar' ? 'resort' : 'hotel', text: 'Stay near your hotel and enjoy a slow day.' };
}

export const DAY_REMINDER = 'Check times before you go.';
export function emptyText(day: TripDay) {
  if (day.kind === 'free') return 'Nothing planned for this day.';
  return `Your day is for the ${day.kind === 'pet' ? 'PET programme' : 'meeting'}. Rest in the evening.`;
}

export const mapLink = (id: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${placeOf(id).pin}${/Kerala/.test(placeOf(id).pin) ? '' : ', Kerala'}`)}`;

export function planText(answers: Answers, plan: string[][]) {
  const days = tripDays(answers).map((day, i) => {
    const rain = rainPlan(answers, plan, i);
    const places = plan[i].flatMap((id, k) => [
      `- ${timeOfDay(id, day, k)}: ${placeOf(id).name} (${travelTo(id, day)}). ${howTo(id, day)}`,
      ...placeOf(id).notes.map(note => `  ${note}`), `  ${placeOf(id).url}`,
    ]);
    return [`${dayLabel(day.date)} – ${day.title}`, ...(places.length ? places : [emptyText(day)]), ...(rain ? [`  If it rains: ${rain.text}`] : []), DAY_REMINDER].join('\n');
  });
  return ['My Keralam trip, ISPAE 2027', ...days, travelBase(answers)].join('\n\n');
}

const isOne = <T extends string>(list: readonly { id: T }[], value: unknown): value is T => list.some(item => item.id === value);
const isExtra = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MAX_EXTRA;

export interface SavedTrip { answers: Answers; plan: string[][] }

/** Reads a saved trip. Damaged answers give nothing; damaged days are planned again from the answers. */
export function readTrip(raw: string | null): SavedTrip | null {
  let data: { answers?: Partial<Record<keyof Answers, unknown>>; plan?: unknown } | null;
  try { data = JSON.parse(raw || 'null'); } catch { return null; }
  const a = data?.answers;
  if (!a || !isOne(PURPOSES, a.purpose) || !isOne(PARTIES, a.party) || !isExtra(a.before) || !isExtra(a.after) || !Array.isArray(a.likes)) return null;
  const likes: unknown[] = a.likes;
  const answers: Answers = {
    purpose: a.purpose, party: a.party, before: a.before, after: a.after,
    likes: LIKES.map(like => like.id).filter(id => likes.includes(id)),
  };
  const days = tripDays(answers);
  const plan = data?.plan;
  const sound = (value: unknown): value is string[][] => Array.isArray(value) && value.length === days.length
    && value.every((ids, i) => Array.isArray(ids) && ids.every(id => byId.has(id) && allowed(id, days[i])) && fits(ids, days[i]))
    && new Set(value.flat()).size === value.flat().length;
  return { answers, plan: sound(plan) ? plan.map(inOrder) : makePlan(answers) };
}
