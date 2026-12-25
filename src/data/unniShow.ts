/**
 * Unni's tour of the home page, as data. Every clip starts and ends on one resting pose (`out` starts on his countdown
 * pose, `sit` ends on the rower and `stand` is `sit` backwards), so they can follow each other in any order.
 * Built by docs/design/unni-show-2026-12-24/scripts/build_clips.py, which prints these numbers: the size of the picture,
 * where his feet are in it (for `sit`, `stand` and `row`, the corner of the boat's picture), and its pixels for each drawing unit.
 */
export const CLIPS = {
  idle: { w: 432, h: 458, x: 273, y: 454, unit: 0.8, frames: 96 },
  talk: { w: 482, h: 452, x: 286, y: 447, unit: 0.8, frames: 80 },
  cheer: { w: 466, h: 520, x: 286, y: 513, unit: 0.8, frames: 63 },
  amazed: { w: 458, h: 466, x: 279, y: 462, unit: 0.8, frames: 67 },
  'swipe-up': { w: 524, h: 464, x: 287, y: 460, unit: 0.8, frames: 69 },
  'swipe-up-laughing': { w: 516, h: 454, x: 295, y: 449, unit: 0.8, frames: 65 },
  'swipe-side': { w: 492, h: 454, x: 275, y: 450, unit: 0.8, frames: 68 },
  walk: { w: 472, h: 478, x: 270, y: 462, unit: 0.8, frames: 93 },
  out: { w: 462, h: 644, x: 277, y: 635, unit: 0.8, frames: 72 },
  sit: { w: 468, h: 382, x: -13, y: -11, unit: 0.85714, frames: 72 },
  stand: { w: 468, h: 382, x: -13, y: -11, unit: 0.85714, frames: 72 },
  row: { w: 480, h: 410, x: 0, y: 0, unit: 0.85714, frames: 28 },
} as const;
export type ClipName = keyof typeof CLIPS;
export const FPS = 24;
/** His height in drawing units, umbrella included. */
export const UNNI_UNITS = 551;
/** The rowing picture is 560 units wide. Standing in the boat, his feet and height as shares of that width. */
export const BOAT = { units: 560, feetX: 0.46116, feetY: 0.75625, height: 0.67891 };
/** How far one frame of walking carries him, as a share of his height, so that his feet do not slide. */
export const STRIDE = 13.2 / UNNI_UNITS;

/** The frames in which he is off the ground (or stepping), or his hand is moving the page. */
export const ACTION: Partial<Record<ClipName, readonly [number, number]>> = {
  out: [17, 45],
  cheer: [14, 32],
  walk: [22, 76],
  'swipe-up': [16, 28],
  'swipe-up-laughing': [15, 27],
  'swipe-side': [31, 38],
  amazed: [10, 40],
};

export type Spot = 'front' | 'corner' | 'stage' | 'boat' | 'bank' | 'button';
/** A place on the page: a section, and for pinned scenes how far through it (0 to 1). */
export interface Place { section: string; at?: number; /** How long the page takes to get there. */ ms?: number }
export interface Beat {
  clip?: ClipName;
  /** Where he goes during the clip. */
  goes?: Spot;
  /** Where the page goes. */
  go?: Place;
  say?: string;
  /** Wait for the visitor's answer. */
  ask?: boolean;
}

const EXPLORE = '.ks-explore';
const ROUTE = '.ks-route';
const VENUE = '.ks-venue';
/** The boat's stops, as VenuesRoute places them on its scroll. */
export const stopAt = (stop: number) => 0.055 + (0.89 * stop) / 5;
const sail = (stop: number, say?: string): Beat => ({ go: { section: ROUTE, at: stopAt(stop) }, say });

export const SHOW: readonly Beat[] = [
  { clip: 'out', goes: 'front' },
  { clip: 'talk', say: 'Hello! May I take you around our beautiful website?', ask: true },
  { clip: 'cheer', goes: 'corner', say: 'Wonderful! Please come with me.' },

  { clip: 'swipe-up', go: { section: '.committee' } },
  { clip: 'talk', say: 'Our Organising Committee looks forward to welcoming you.' },

  { clip: 'swipe-up-laughing', go: { section: EXPLORE, at: 0.03 } },
  { clip: 'talk', say: 'Everything about the Biennial Meeting and PET School is here.' },
  { clip: 'swipe-side', go: { section: EXPLORE, at: 0.5 } },
  { clip: 'cheer', say: 'Join a hands-on workshop, or present your research.' },
  { clip: 'walk', goes: 'stage', go: { section: EXPLORE, at: 0.94 }, say: 'Select any card to read more.' },

  { clip: 'swipe-up', go: { section: ROUTE, at: 0.02 }, say: 'Now, let me show you my beautiful Kerala!' },
  { clip: 'amazed', say: 'Ooh, my boat!' },
  { clip: 'cheer', goes: 'boat' },
  { clip: 'sit' },
  sail(1, 'Vizhinjam Lighthouse, with wide views along the Kovalam coast.'),
  sail(2, 'Sree Padmanabhaswamy Temple, at the heart of the old fort.'),
  sail(3, 'Do try a sadya, our traditional feast on a banana leaf.'),
  sail(4),
  sail(5, 'And here we are, in Kovalam!'),
  { clip: 'stand' },
  { clip: 'cheer', goes: 'bank' },

  { clip: 'swipe-up', go: { section: VENUE, at: 0.04 } },
  // The hotel lights up as he looks at it.
  { clip: 'amazed', go: { section: VENUE, at: 0.92, ms: 2400 } },
  { clip: 'talk', say: 'Our venue, Hotel Udayasamudra. We meet here from 15 to 17 October.' },
  // Until the four-option chat has landed, he ends by going into his corner button. The chat and Mochi come next.
  { clip: 'talk', say: 'If you need any help, you will always find me here.' },
];
/** From here on he is on his way into the boat. */
export const BOARDING = SHOW.findIndex((beat) => beat.clip === 'amazed');
/** Here he gets out of the boat; everything after it is on foot. */
export const LANDING = SHOW.findIndex((beat) => beat.clip === 'stand');
export const WAITING_LINE = 'Shall I go on?';

/** Long enough to read a line without hurrying. */
export const readingTime = (line = '') => (line ? 800 + 270 * line.split(' ').length : 0);

/**
 * Where to pick the tour up after the visitor has scrolled: the page may only go forward, so it is the first beat that
 * moves the page to `y` or beyond, starting from the last such beat already played. -1: the tour's places are all behind.
 */
export function resumeAt(beat: number, y: number, tops: readonly (number | undefined)[], slack: number) {
  let from = beat;
  while (from > 0 && tops[from] === undefined) from--;
  for (let i = from; i < tops.length; i++) {
    const top = tops[i];
    if (top !== undefined && top >= y - slack) return i;
  }
  return -1;
}
