import { filmIsIn } from './components/MascotSwing';
import { shownAssociations, type Association } from './data/landing';

// `as const` lets `npm run validate` check every built-up name against the files.
const HOME: string[] = [
  '/images/mascot/unni-excited-still.webp', '/images/mascot/unni-face.webp',
  '/images/mascot/countdown-backwaters.webp', '/images/mascot/countdown-arch.svg', '/images/mascot/title-card.svg',
  '/video/hero-kovalam-noon-poster.jpg', '/video/unni-film-poster.jpg', '/video/unni-film-wave.webp', '/video/unni-film-sand.webp',
  '/images/ispae-2027-logo.jpg', '/images/committee/dr-veena.jpg', '/images/committee/dr-vijaykumar.jpg', '/images/committee/riyaz.jpg',
  ...(['programme', 'pet', 'workshops', 'abstracts', 'faculty', 'venue', 'hotel', 'registration', 'about'] as const)
    .map(name => `/images/explore/${name}.webp`),
  '/images/logos/associations/kape.svg', '/images/logos/associations/ispae.svg', // the About page
  '/images/mascot/unni-excited-loop.webp', '/images/mascot/unni-boat-sprite.webp',
  '/images/mascot/show/umbrella.svg', '/images/mascot/show/boat-near.webp', '/images/mascot/show/boat-empty.webp',
  ...(['poovar', 'poovar-sunset', 'kovalam', 'padmanabhaswamy', 'padmanabhaswamy-day', 'napier', 'kanakakunnu', 'ponmudi'] as const)
    .map(name => `/images/trivandrum/${name}.jpg`),
  '/images/hotel-udayasamudra.jpg', '/images/mascot/mascot-wave.png', '/images/mascot/mascot-namaste.png',
  '/images/footer-keralam-backwaters.jpg', '/images/logos/gothos-labs-logo.webp', '/images/ispae-2027-poster.jpg',
  '/video/unni-mochi-start.webp', '/video/unni-mochi-still.webp',
  ...(['lagoon', 'lotus', 'pad', 'river', 'river-flow', 'trip-left', 'trip-right',
    'backwaters', 'beach', 'heritage', 'nature', 'slow'] as const).map(name => `/images/trip/${name}.webp`),
];

const VENUE = [
  '/images/mascot/mascot-explore.png',
  ...(['uds-facade-lamp', 'uds-beachfront', 'uds-sea-view-room', 'uds-suite', 'uds-veranda-dining',
    'uds-vizhinjam-hall', 'uds-lighthouse-hall', 'uds-bay-hall',
    'poovar-ayurveda-village', 'poovar-floating-cottages', 'poovar-floating-view', 'poovar-land-cottage',
    'poovar-lantern-hall', 'poovar-pool-bar', 'poovar-dining-buffet'] as const).map(name => `/images/venues/${name}.jpg`),
  ...(['samudra-beach', 'varkala', 'vellayani-lake', 'kuthira-malika', 'shanghumukham', 'kanyakumari'] as const).map(name => `/images/trivandrum/${name}.jpg`),
];

const TOUR = ['welcome', 'beachfront', 'room', 'pool', 'restaurant', 'sunset', 'veranda'] as const;
const ROOMS = ['standard', 'atrium', 'pool-view', 'coastal', 'premium', 'lounge', 'lounge-sea', 'ocean-breeze', 'family'] as const;
const PLACES = ['kovalam', 'temple', 'vellayani', 'poovar', 'napier'] as const;

const OTHER_PAGES = [
  ...(['present', 'doctor', 'laptop', 'search', 'scroll'] as const).map(name => `/images/mascot/mascot-${name}.png`),
  ...(['p-raghupathy', 'psn-menon', 'vaman-khadilkar', 'anju-virmani', 'anurag-bajpai', 'ahila-ayyavoo', 'hemchand-prasad',
    'reetha-g', 'deepa-anirudhan', 'parvathy-l'] as const)
    .map(name => `/images/committee/${name}.webp`),
  ...([1, 3, 4, 5] as const).map(number => `/images/generated/spotlight-${number}.jpg`),
];

/** Every picture the site can show on this size of screen, in the order visitors are likely to need them. */
export function pictures(small: boolean, associations?: Association[]) {
  const size = small ? '-m' : '';
  const logos = shownAssociations(associations).flatMap(({ logo, mark }) => mark ? [logo, mark] : [logo]);
  return [
    ...HOME,
    ...logos.filter(file => !HOME.includes(file)),
    ...VENUE,
    '/images/hotel/front.webp', '/images/hotel/places/flower-ring.svg',
    ...TOUR.map(name => `/images/hotel/tour/${name}-m.webp`), // the tour's stop buttons use these on every screen
    ...(small ? [] : TOUR.map(name => `/images/hotel/tour/${name}.webp`)),
    ...ROOMS.map(name => `/images/hotel/rooms/${name}${size}.webp`),
    ...PLACES.flatMap(name => [`/images/hotel/places/${name}-s.webp`, `/images/hotel/places/${name}${size}.webp`]),
    '/images/hotel/arrival.webp',
    ...OTHER_PAGES,
  ];
}

const AT_ONCE = 2;
/** How long to wait before asking again for a picture that failed. */
const WAITS = [2000, 8000];
const sleep = (ms: number) => new Promise<void>(done => setTimeout(done, ms));

/**
 * Downloads files a few at a time while `mayRun` allows it. A file that fails keeps its place while it
 * waits to be tried again, so that a short outage costs nothing and a longer one loses only a few files.
 * Call the result to start, and again whenever `mayRun` may have changed. It returns false once all is done.
 */
export function queue(files: string[], load: (file: string) => Promise<unknown>, mayRun: () => boolean) {
  const line = [...files];
  let running = 0;
  const loadOne = async (file: string) => {
    for (let tries = 0; ; tries++) {
      try {
        await load(file);
        return;
      } catch {
        if (tries < WAITS.length) await sleep(WAITS[tries]);
        if (!mayRun()) { line.unshift(file); return; } // held up, or offline: that is not the file's fault
        if (tries === WAITS.length) return;
      }
    }
  };
  const run = () => {
    while (running < AT_ONCE && line.length && mayRun()) {
      running++;
      void loadOne(line.shift()!).finally(() => { running--; run(); });
    }
    return running > 0 || line.length > 0;
  };
  return run;
}

/** An image element, not fetch, so that the browser reuses the same saved copy for the page's own pictures. */
function loadPicture(file: string) {
  return new Promise<void>((done, fail) => {
    const image = new Image();
    image.fetchPriority = 'low';
    image.onload = () => done();
    image.onerror = () => fail(new Error(file));
    image.src = file;
  });
}

interface Connection { saveData?: boolean; effectiveType?: string }
/** Safari and Firefox do not report the connection; there it counts as fast. */
export const spareData = (connection?: Connection) =>
  Boolean(connection?.saveData) || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '');

/** The home page's opening film goes first. It is not wanted on other pages or with motion off. */
const filmFirst = () => window.location.pathname === '/' && !filmIsIn()
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

async function loadInBackground() {
  if (document.readyState !== 'complete') {
    await new Promise(done => window.addEventListener('load', done, { once: true }));
  }
  await sleep(1000);
  if (window.requestIdleCallback) await new Promise(done => window.requestIdleCallback(done, { timeout: 3000 }));

  const mayRun = () => navigator.onLine && !document.hidden && !filmFirst()
    && !spareData((navigator as Navigator & { connection?: Connection }).connection);
  const run = queue(pictures(window.matchMedia('(max-width:820px)').matches), loadPicture, mayRun);
  // Looking again now and then covers every reason to wait: the film, a hidden tab, a lost or slow connection.
  const timer = setInterval(() => { if (!run()) clearInterval(timer); }, 1000);
}

/** A picture on the page that fails is asked for again, twice, and once more when the connection returns. */
function retryPictures() {
  const failed = new Map<HTMLImageElement, { src: string; tries: number }>();
  const again = (image: HTMLImageElement, src: string) => {
    if (!image.isConnected) failed.delete(image);
    else if (image.getAttribute('src') === src) image.setAttribute('src', src); // the same address starts a new download
  };
  // Neither event bubbles, so listen on the way down.
  document.addEventListener('error', ({ target }) => {
    if (!(target instanceof HTMLImageElement)) return;
    const src = target.getAttribute('src');
    if (!src?.startsWith('/')) return;
    const before = failed.get(target);
    const tries = before?.src === src ? before.tries : 0;
    failed.set(target, { src, tries: tries + 1 });
    if (tries < WAITS.length) setTimeout(again, WAITS[tries], target, src);
  }, true);
  document.addEventListener('load', ({ target }) => {
    if (target instanceof HTMLImageElement) failed.delete(target);
  }, true);
  window.addEventListener('online', () => {
    for (const [image, { src }] of failed) {
      failed.set(image, { src, tries: WAITS.length });
      again(image, src);
    }
  });
}

export function startBackgroundLoad() {
  retryPictures();
  void loadInBackground();
}
