/**
 * Unni's tour of the home page, as data. Every clip starts and ends on one resting pose (`out` starts on his countdown
 * pose, `sit` ends on the rower and `stand` is `sit` backwards), so they can follow each other in any order.
 * (`umbrella` ends behind his open umbrella; `unfurl` starts there and ends on the countdown pose. scripts/umbrella.py makes these two.)
 * Built by docs/design/unni-show-2026-12-24/scripts/build_clips.py, which prints these numbers: the size of the picture,
 * where his feet are in it (for `sit`, `stand` and `row`, the corner of the boat's picture), and its pixels for each drawing unit.
 */
export const CLIPS = {
  idle: { w: 432, h: 458, x: 273, y: 454, unit: 0.8, frames: 110 },
  talk: { w: 482, h: 452, x: 286, y: 447, unit: 0.8, frames: 80 },
  cheer: { w: 466, h: 520, x: 286, y: 513, unit: 0.8, frames: 63 },
  amazed: { w: 458, h: 466, x: 279, y: 462, unit: 0.8, frames: 67 },
  'swipe-up': { w: 524, h: 464, x: 287, y: 460, unit: 0.8, frames: 69 },
  'swipe-up-laughing': { w: 516, h: 454, x: 295, y: 449, unit: 0.8, frames: 65 },
  walk: { w: 472, h: 478, x: 270, y: 462, unit: 0.8, frames: 93 },
  out: { w: 462, h: 644, x: 277, y: 635, unit: 0.8, frames: 72 },
  sit: { w: 468, h: 382, x: -13, y: -11, unit: 0.85714, frames: 72 },
  stand: { w: 468, h: 382, x: -13, y: -11, unit: 0.85714, frames: 72 },
  row: { w: 480, h: 410, x: 0, y: 0, unit: 0.85714, frames: 28 },
  umbrella: { w: 576, h: 576, x: 331, y: 512, unit: 0.8, frames: 48 },
  unfurl: { w: 576, h: 576, x: 331, y: 512, unit: 0.8, frames: 84 },
} as const;
export type ClipName = keyof typeof CLIPS;
export const FPS = 24;
/** His height in drawing units, umbrella included. */
export const UNNI_UNITS = 551;
/** The rowing picture is 560 units wide. Standing in the boat, his feet and height as shares of that width. */
export const BOAT = { units: 560, feetX: 0.46116, feetY: 0.75625, height: 0.67891 };
/** His open umbrella where `umbrella` ends and `unfurl` begins: its middle, its radius, and how fast it is growing or shrinking (e to the power of this, each second). umbrella.svg, made by scripts/canopy.py, is the same umbrella in the same square. */
export const CANOPY = { x: 289.9, y: 287.4, r: 258, rate: 2.4 };
/** How far one frame of walking carries him, as a share of his height, so that his feet do not slide. */
export const STRIDE = 13.2 / UNNI_UNITS;

/** The frames in which he is off the ground (or stepping), or his hand is moving the page. */
export const ACTION: Partial<Record<ClipName, readonly [number, number]>> = {
  out: [17, 45],
  cheer: [14, 32],
  walk: [22, 76],
  'swipe-up': [16, 28],
  'swipe-up-laughing': [15, 27],
  amazed: [10, 40],
};

/** `ask`: beside his corner button. `desk`: beside his guide. `film`: where the guide's film of Mochi has him. `middle`: at the front, in the middle. `close`: right up to the screen. */
export type Spot = 'front' | 'corner' | 'stage' | 'boat' | 'bank' | 'ask' | 'leg' | 'desk' | 'film' | 'middle' | 'close' | 'button';
/** A place on the page: a section, and for pinned scenes how far through it (0 to 1), or which card of the Explore row. */
export interface Place {
  section: string;
  at?: number;
  card?: number;
  /** How long the page takes to get there. `line`: as long as the words take to read. */
  ms?: number | 'line';
}
export type Screen = 'start' | 'trip' | 'fit' | 'chat' | 'makers';
export type Answers = readonly [yes: string, no: string];
/** One step of the tour. The words are plain data: change `say` freely, and the timing follows from its length. */
export interface Beat {
  clip?: ClipName;
  /** Where he goes during the clip. */
  goes?: Spot;
  /** Where the page goes. */
  go?: Place;
  say?: string;
  /** Rest here at least this long, words or not. */
  ms?: number;
  /** He presses his corner button, and his guide opens. */
  press?: true;
  /** The screen of his guide to show, or null to close it. */
  guide?: Screen | null;
  /** The guide's card to lift. */
  lift?: Exclude<Screen, 'start'>;
  /** What he taps in the guide, one after another while the beat lasts. Never a button that saves or sends anything. */
  taps?: readonly string[];
  /** How far down the guide's own page he scrolls, 0 to 1. */
  scroll?: number;
  /** His umbrella covers the screen, and behind it the page goes back to the countdown. */
  cover?: true;
  /** Wait for the visitor's answer: go on, or not. */
  ask?: Answers;
}

const EXPLORE = '.ks-explore';
const ROUTE = '.ks-route';
const VENUE = '.ks-venue';
/** The boat's stops, as VenuesRoute places them on its scroll. */
export const stopAt = (stop: number) => 0.055 + (0.89 * stop) / 5;
const sail = (stop: number, say?: string): Beat => ({ go: { section: ROUTE, at: stopAt(stop) }, say });

/** Between two stops, where neither place's card is open. */
const SADYA = [stopAt(4.39), stopAt(4.61)];

/** The approved script (docs/design/unni-show-2026-12-24/unni-script.md in the main folder), with what he does at each line. */
export const SHOW: readonly Beat[] = [
  { clip: 'out', goes: 'front' },
  { clip: 'talk', say: 'May I show you what we have planned for you?', ask: ['Yes, please', 'Maybe later'] },
  { clip: 'cheer', goes: 'corner', say: 'Wonderful! Come with me.' },

  { clip: 'swipe-up', go: { section: '.committee' } },
  { clip: 'talk', say: 'Every two years, doctors who care for children with growth, hormone and diabetes conditions meet to learn from each other. This is our 10th meeting.' },
  { clip: 'talk', say: 'Dr M Vijayakumar, Dr Riaz I and Dr Veena V Nair lead the team preparing it for you.' },

  { clip: 'swipe-up-laughing', go: { section: EXPLORE, at: 0.03 } },
  { clip: 'talk', go: { section: EXPLORE, card: 0 }, say: 'Three days of science: academic sessions, real case discussions, and colleagues from across India and abroad.' },
  { clip: 'talk', go: { section: EXPLORE, card: 1 }, say: 'PET School is three days of residential training in children’s endocrinology. You learn together and stay together.' },
  { clip: 'cheer', go: { section: EXPLORE, card: 2 }, say: 'Prefer to learn with your hands? The workshops are for you.' },
  { clip: 'talk', go: { section: EXPLORE, card: 3 }, say: 'Have research to share? Send us an abstract. Selected work is presented on stage or as an e-poster.' },
  { clip: 'amazed', go: { section: EXPLORE, card: 4 }, say: 'Our invited speakers will be announced here. Do come back and see who is joining us.' },
  { clip: 'walk', goes: 'stage', go: { section: EXPLORE, at: 0.94, ms: 3000 } },

  { clip: 'swipe-up', go: { section: ROUTE, at: 0.02 }, say: 'And after the science, my beautiful Keralam!' },
  { clip: 'amazed', say: 'Ooh, my boat! Come, there is room for you too.' },
  { clip: 'cheer', goes: 'boat' },
  { clip: 'sit' },
  sail(0, 'This is Poovar, where the Neyyar river meets the Arabian Sea. Boats glide through the mangroves to a golden sandbar.'),
  sail(1, 'See the red-and-white tower? From the top of Vizhinjam Lighthouse, the whole Kovalam coast lies below you.'),
  sail(2, 'Sree Padmanabhaswamy Temple, the heart of the old fort. Look for the carved stone corridors, and come in traditional dress.'),
  sail(3, 'Napier Museum, from the 19th century. Chola bronzes, temple carvings, and a garden to rest your feet.'),
  sail(4, 'Kanakakunnu Palace, built on a hill for the Travancore royals. Today the city celebrates its festivals here.'),
  { go: { section: ROUTE, at: SADYA[0] } },
  { go: { section: ROUTE, at: SADYA[1], ms: 'line' }, say: 'Hungry? You must try a sadya, a vegetarian feast on a banana leaf. Save room for the payasam!' },
  sail(5, 'And here we are. Kovalam, where we will all meet.'),
  { clip: 'stand' },
  { clip: 'cheer', goes: 'bank' },

  { clip: 'swipe-up', go: { section: VENUE, at: 0.04 } },
  // The hotel lights up as he looks at it.
  { clip: 'amazed', go: { section: VENUE, at: 0.92, ms: 2400 } },
  { clip: 'talk', say: 'Hotel Udayasamudra stands right on Samudra Beach. We meet here from 15 to 17 October 2027.' },
  { clip: 'cheer', say: 'Breakfast in the garden, a swim between sessions, and the sea just outside. Not a bad place to study!' },

  { clip: 'walk', goes: 'ask' },
  { clip: 'cheer', say: 'I can make your visit even better. Let me show you.' },
  { clip: 'talk', press: true },
  { clip: 'cheer', goes: 'desk', lift: 'trip' },
  { clip: 'talk', guide: 'trip', say: 'Tell me how many days you have and what you enjoy. I will plan every day around the meeting.', ms: 7400, taps: ['[name=trip-purpose]', '[name=trip-before]', '[name=trip-after]', '[name=trip-party]'], scroll: 0.75 },
  { guide: 'start', lift: 'fit', ms: 1500 },
  { clip: 'amazed', guide: 'fit', say: 'Not sure where to start? Three quick taps, and I will suggest what suits you.', ms: 7400, taps: ['.fit-options button', '.fit-options button', '.fit-options button'] },
  { guide: 'start', lift: 'chat', ms: 1500 },
  { clip: 'talk', guide: 'chat', say: 'Or just ask me about the meeting, the venue or the travel. I love a good question.' },
  { clip: 'talk', guide: 'start', lift: 'makers', say: 'And who built all of this? Come and meet my friend.' },
  { clip: 'cheer', goes: 'film', guide: 'makers' },
  { say: 'Mochi! You came!', ms: 4600 },
  { say: 'Mochi is from Gothos Labs, who designed and built this website.' },

  { clip: 'cheer', goes: 'middle', guide: null },
  { clip: 'talk', say: 'Thank you for spending this time with me. We would love to welcome you to Kovalam.' },
  { clip: 'talk', say: 'The countdown has begun. See you in October!' },
  { clip: 'cheer', goes: 'close', cover: true },
];
/** When the visitor tries to scroll. */
export const WAITING: { say: string; ask: Answers } = { say: 'Shall we carry on, or stop here?', ask: ['Carry on', 'Stop here'] };
/** When the visitor stops, or says maybe later. */
export const PARTING_LINE = 'Of course. I will be right here in the corner if you need me.';

/** Long enough to read a line without hurrying. */
export const readingTime = (line = '') => (line ? 800 + 270 * line.split(' ').length : 0);
