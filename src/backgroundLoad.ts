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
    'reetha-g', 'deepa-anirudhan', 'parvathy-l', 'sheeja-m', 'sreejith-kumar-k-c',
    'vijayalakshmi-bhatia', 'rajesh-t-v', 'dhanya-s-m', 'mahesh-maheshwari',
    'archana-dayal-arya', 'aashima-dabas', 'praveen-k-s'] as const)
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
/** A background picture that takes longer than this is given up, so that it does not hold back the others. */
const PICTURE_LIMIT = 60_000;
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
    const timer = setTimeout(() => { image.src = ''; fail(new Error(file)); }, PICTURE_LIMIT);
    image.onload = () => { clearTimeout(timer); done(); };
    image.onerror = () => { clearTimeout(timer); fail(new Error(file)); };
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

/** How long a picture in view may take before it is asked for again: the first time, then the second. */
const STALLS = [15_000, 30_000];
type Picture = Pick<HTMLImageElement, 'complete' | 'getAttribute'>;
const plainAddress = (src: string | null) => src?.replace(/[?&]again=\d+$/, '');

/**
 * Notices pictures in view that never finish: a dropped connection can leave one half drawn without an error.
 * Call the result every few seconds with the pictures now in view. `restart` gets each stuck picture, twice at most
 * for as long as it stays in view.
 */
export function stallWatch(restart: (file: string) => void) {
  const watched = new Map<string, { since: number; tries: number }>();
  return (inView: Picture[], now: number) => {
    const unfinished = new Set(inView.filter(image => !image.complete).map(image => plainAddress(image.getAttribute('src'))));
    for (const file of watched.keys()) if (!unfinished.has(file)) watched.delete(file);
    for (const file of unfinished) {
      if (!file?.startsWith('/')) continue;
      const { since, tries } = watched.get(file) ?? { since: now, tries: 0 };
      const stuck = tries < STALLS.length && now - since >= STALLS[tries];
      watched.set(file, stuck ? { since: now, tries: tries + 1 } : { since, tries });
      if (stuck) restart(file);
    }
  };
}

/** Browsers wait for a stuck download again when the address is the same, so each new try has its own. */
let restarts = 0;
function restartPicture(file: string) {
  const src = `${file}${file.includes('?') ? '&' : '?'}again=${++restarts}`;
  for (const image of document.images) if (plainAddress(image.getAttribute('src')) === file) image.setAttribute('src', src);
}

function restartStalledPictures() {
  let watch = stallWatch(restartPicture);
  setInterval(() => {
    const { connection } = navigator as Navigator & { connection?: Connection };
    if (document.hidden || !navigator.onLine || connection?.saveData || connection?.effectiveType?.includes('2g')) {
      watch = stallWatch(restartPicture); // held up for a reason: start counting afresh afterwards
      return;
    }
    watch([...document.images].filter(image => {
      const box = image.getBoundingClientRect();
      return box.width > 0 && box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth;
    }), performance.now());
  }, 3000);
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
  restartStalledPictures();
  void loadInBackground();
}
