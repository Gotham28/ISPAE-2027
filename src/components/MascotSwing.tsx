import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { EVENT_2027 } from '../data/conference';
import { scrollWindowTo } from '../smoothScroll';
import { download } from '../download';
import { useMotionPaused } from './MotionToggle';

// One fifteen-second film (film_site.py): Unni sails in, jumps ashore, waves and turns to face the countdown
// way. Its first picture is the hero's own beach. A wave then washes it off the page. Times are seconds into it.
const SEEN_KEY = 'ispae-unni-film-seen';
const PICTURE_LIMIT_MS = 3000; // the film goes after the hero's picture, but not if that is stuck
const START_LIMIT_MS = 2000; // the film is already here; a browser that still cannot play it gives the page back
const REPLAY_LIMIT_MS = 20000; // asked for by name, with its first picture and Skip on screen
const STALL_LIMIT_MS = 4000;
const FADE_MS = 900;
const FILM_SPEED = 1.5; // a little brisker than filmed; the times below are still film time
const WAVE_IN_MS = 800;
const WAVE_OUT_MS = 1200;
const SAIL_AT = 0.45; // the view eases out from the hero's framing
const SHORE_AT = 5; // and, where the screen is narrow, follows him ashore

const LINES = [
  { from: 1.3, to: 4.9, kicker: 'Meet', title: 'Unnikkuttan', sub: 'The official mascot\nof ISPAE 2027' },
  { from: 7, to: 11.2, kicker: 'Welcome to', title: 'ISPAE 2027', sub: `${EVENT_2027.mainDates}\n${EVENT_2027.mainVenue}` },
];

const FILM_W = 1920;
const FILM_H = 1080;
/** The hero loop is the top left of the same picture, placed with object-fit: cover at 42% 50%. */
const HERO_W = 1664;
const HERO_H = 936;
/** The wave (wave.py): its size, and how far down the picture its foam front has passed the whole width. */
const WAVE = { w: 1920, h: 1592, front: 0.789 };

type Shot = 'hero' | 'sail' | 'shore';
type Frame = { x: number; y: number; s: number };

const isTall = () => window.innerWidth / window.innerHeight < 0.8;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Where the film sits on the screen, so that it always covers it. Upright screens carry on below in sand. */
function frameFor(shot: Shot): Frame {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const hero = shot === 'hero' && document.querySelector('.beach-stage')?.getBoundingClientRect();
  if (hero) {
    const s = Math.max(hero.width / HERO_W, hero.height / HERO_H);
    return { x: hero.left + (hero.width - HERO_W * s) * 0.42, y: hero.top + (hero.height - HERO_H * s) * 0.5, s };
  }
  const s = isTall() ? vw / 1040 : Math.max(vw / FILM_W, vh / FILM_H);
  const seen = vw / s;
  const left = shot === 'sail' && seen < 1500 ? 1330 - seen / 2 : 860 - seen * (isTall() ? 0.5 : 0.62);
  return { x: -clamp(left, 0, FILM_W - seen) * s, y: isTall() ? 0 : (vh - FILM_H * s) / 2, s };
}
const place = (f: Frame) => `translate3d(${f.x}px, ${f.y}px, 0) scale(${f.s})`;

type Arrival = Pick<PerformanceResourceTiming, 'transferSize' | 'responseStart' | 'responseEnd'>;
const SLOW_MBPS = 2.5;
/**
 * Is this a slow line? Judged by how fast the page's own files came in, because browsers' figures are a guess on a
 * first visit (Chrome says about 1.6 Mbps on any line) and Safari gives none. Files from the cache say nothing.
 */
export function lineIsSlow(files: Arrival[]) {
  let bytes = 0;
  let busy = 0; // milliseconds in which anything was arriving
  let until = 0;
  for (const file of files.filter((f) => f.transferSize > 0).sort((a, b) => a.responseStart - b.responseStart)) {
    bytes += file.transferSize;
    busy += Math.max(0, file.responseEnd - Math.max(until, file.responseStart));
    until = Math.max(until, file.responseEnd);
  }
  return bytes > 100_000 && (bytes * 8) / 1000 / busy < SLOW_MBPS;
}

const EDITION = '?2'; // changes with the files, so that no browser joins an old copy to a new one
/** 1.3 MB for a slow line, else 2.4 or 3.6 MB by screen. */
export function filmFor(screen: { width: number; height: number; density: number }, slow: boolean) {
  const size = slow ? 'light' : Math.max(screen.width, screen.height * 0.6) * Math.min(2, screen.density) <= 1500 ? 'small' : 'large';
  return `/video/unni-film-${size}.mp4${EDITION}`;
}

// The hero's own video and the big pictures further down wait for the film, so that it is ready sooner.
let filmSettled = false;
const waiting = new Set<() => void>();
function settleFilm() {
  filmSettled = true;
  for (const go of waiting) go();
}
const subscribeToFilm = (go: () => void) => { waiting.add(go); return () => { waiting.delete(go); }; };

/** The whole film, downloaded before it may start, so that it never runs dry partway. Kept for replays. */
let film: Promise<string> | undefined;
async function fetchFilm() {
  // In order: the hero's own picture, then the film, then (as the browser ranks them) pictures further down.
  const hero = new Image();
  hero.fetchPriority = 'high';
  hero.src = '/video/hero-kovalam-noon-poster.jpg';
  const late = await Promise.race([
    hero.decode().then(() => false, () => false),
    new Promise<boolean>(done => setTimeout(done, PICTURE_LIMIT_MS, true)),
  ]);
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  const slow = late || connection?.saveData === true || lineIsSlow(performance.getEntriesByType('resource') as PerformanceResourceTiming[]);
  const screen = { width: window.innerWidth, height: window.innerHeight, density: window.devicePixelRatio || 1 };
  return URL.createObjectURL(await download(filmFor(screen, slow)));
}
function loadFilm() {
  if (!film) {
    film = fetchFilm();
    film.catch(() => { film = undefined; }); // try again next time
    film.then(settleFilm, settleFilm);
  }
  return film;
}

/** The film plays once per visit: remembered for the tab, across page changes and reloads. */
export function unniFilmSeen() {
  try { return window.sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}
/** The visitor scrolled on before the film was ready. It is not marked seen, so it can still play from the hero. */
let passed = false;
export function letFilmPass() { passed = true; }
/** Unni's tour follows the film, or takes its place when the visitor got past it first. */
export const filmIsBehind = () => passed || unniFilmSeen();
/** Has the film arrived, failed, or been seen already? Background downloads wait for it. */
export const filmIsIn = () => filmSettled || unniFilmSeen();
function markSeen() {
  settleFilm();
  try { window.sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* storage blocked: plays again on the next load */ }
}

/** True once the film has arrived, failed or been seen, when other big downloads may start. */
export const useFilmIsIn = () => useSyncExternalStore(subscribeToFilm, filmIsIn, () => true);

/** May this element's big picture load? Once the film is in, over or not wanted, or the visitor gets here first. */
export function useAfterFilm(target: RefObject<HTMLElement | null>) {
  const still = useMotionPaused();
  const free = useFilmIsIn();
  const [reached, setReached] = useState(false);
  const ready = still || free || reached;
  useEffect(() => {
    const el = target.current;
    if (!el || ready) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setReached(true); });
    observer.observe(el);
    return () => observer.disconnect();
  }, [target, ready]);
  return ready;
}

/** Bring the countdown into view under the film, as near the middle as its height allows. */
function showCountdown() {
  const box = document.querySelector('.countdown')?.getBoundingClientRect();
  if (!box) return;
  const room = window.innerHeight - box.height;
  scrollWindowTo(box.top + window.scrollY - clamp(room / 2, 84, 150), false);
}

/**
 * The Meet Unni film, full screen over the page. Mounted closed it only loads; open plays it.
 * From the hero it grows out of the hero's own beach; either way a wave washes over the screen at the
 * end and leaves the countdown, with Unni in it, as it drains. Skipping fades to the countdown.
 * `onReady` says that the film has arrived, so that opening it will not keep the visitor waiting.
 */
export function MascotReveal({ open = true, fromHero = false, onReady, onDone }: { open?: boolean; fromHero?: boolean; onReady?: () => void; onDone: () => void }) {
  const dialog = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const wave = useRef<HTMLImageElement>(null);
  const [src, setSrc] = useState<string>();
  const [line, setLine] = useState(-1);
  const [started, setStarted] = useState(false);
  const [shot, setShot] = useState<Shot>(fromHero ? 'hero' : 'sail');
  const [frame, setFrame] = useState<Frame>(() => frameFor(shot));
  const [leaving, setLeaving] = useState<'' | 'washed' | 'skipped'>('');
  const played = useRef(false);
  const finished = useRef(onDone);
  const arrived = useRef(onReady);
  useEffect(() => { finished.current = onDone; arrived.current = onReady; });
  const skip = useCallback(() => setLeaving((was) => was || 'skipped'), []);

  useEffect(() => {
    let alive = true;
    // If it fails, the hero never opens it and the page scrolls as usual.
    loadFilm().then((url) => {
      if (!alive) return;
      setSrc(url);
      arrived.current?.();
    }, () => undefined);
    return () => { alive = false; };
  }, []);

  // Hold the page still and keep the keyboard on the film while it covers the site.
  useLayoutEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const before = document.activeElement;
    root.style.setProperty('--film-gutter', `${window.innerWidth - root.clientWidth}px`);
    root.classList.add('film-lock', 'intro-lock');
    dialog.current?.focus({ preventScroll: true });
    return () => {
      root.classList.remove('film-lock', 'intro-lock');
      root.style.removeProperty('--film-gutter');
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const fit = () => setFrame(frameFor(shot));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open, shot, started]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') skip();
    if (e.key === 'Tab') {
      e.preventDefault();
      dialog.current?.querySelector('button')?.focus();
    }
  };

  useEffect(() => {
    const el = video.current;
    if (!el || !open) return;
    let playing = false;
    let lastTime = 0;
    let lastMotion = performance.now();
    const limit = fromHero ? START_LIMIT_MS : REPLAY_LIMIT_MS;

    const start = () => {
      if (playing) return;
      playing = true;
      lastMotion = performance.now();
      el.playbackRate = FILM_SPEED;
      el.play().then(() => { played.current = true; setStarted(true); }, (error: DOMException) => { if (error.name !== 'AbortError') skip(); });
    };
    const onEnded = () => setLeaving((was) => was || 'washed');

    const timer = window.setInterval(() => {
      const now = performance.now();
      const t = el.currentTime;
      if (t !== lastTime) { lastTime = t; lastMotion = now; }
      if (t > 0) {
        setLine(LINES.findIndex((l) => t >= l.from && t < l.to));
        setShot(t >= SHORE_AT ? 'shore' : t >= SAIL_AT || !fromHero ? 'sail' : 'hero');
      }
      if (!el.ended && now - lastMotion > (t > 0 ? STALL_LIMIT_MS : limit)) skip();
    }, 80);

    el.addEventListener('ended', onEnded);
    el.addEventListener('canplay', start);
    if (el.error) skip();
    else if (fromHero || el.readyState >= 3) start(); // iPhones load nothing more until asked to play
    return () => {
      window.clearInterval(timer);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('canplay', start);
      el.pause();
    };
  }, [open, fromHero, skip]);

  // The end: a wave covers the screen, the page is swapped in under it, and the wave drains back.
  useEffect(() => {
    if (!leaving) return;
    if (!played.current) { // nothing was shown: give the page back where it is
      letFilmPass();
      finished.current();
      return;
    }
    markSeen();
    const el = wave.current;
    if (leaving === 'skipped' || !view.current || !el?.complete || !el.naturalWidth) { // or the wave is not here yet
      showCountdown();
      const timer = window.setTimeout(() => finished.current(), FADE_MS);
      return () => window.clearTimeout(timer);
    }
    const film = view.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.max(vw * 1.05, (vh * 1.42 * WAVE.w) / WAVE.h);
    const height = (width * WAVE.h) / WAVE.w;
    const left = (vw - width) / 2;
    const over = vh * 1.05 - WAVE.front * height; // the front is just past the bottom edge
    const at = (x: number, y: number) => ({ transform: `translate3d(${left + x}px, ${y}px, 0)` });
    const sway = Math.min(10, vw * 0.02);
    el.style.width = `${width}px`;
    let alive = true;
    let motion: Animation | undefined;
    const wash = async () => {
      await el.decode().catch(() => undefined);
      if (!alive) return;
      el.style.visibility = 'visible';
      motion = el.animate([at(-sway, -height), at(0, over)], { duration: WAVE_IN_MS, easing: 'cubic-bezier(0.42, 0.1, 0.55, 0.95)', fill: 'both' });
      await motion.finished;
      showCountdown();
      film.style.visibility = 'hidden';
      motion = el.animate([
        { ...at(0, over), easing: 'ease-out' },
        { ...at(sway * 0.6, over + vh * 0.02), offset: 0.16, easing: 'cubic-bezier(0.5, 0, 0.45, 1)' },
        at(-sway, -height),
      ], { duration: WAVE_OUT_MS, fill: 'both' });
      await motion.finished;
      finished.current();
    };
    void wash().catch(() => undefined); // cancelled when the page changes
    return () => {
      alive = false;
      motion?.cancel();
      film.style.visibility = '';
      el.style.visibility = '';
    };
  }, [leaving]);

  const showing = open && (started || !fromHero) && leaving !== 'skipped';
  return createPortal(
    <div ref={dialog} className={`ms-scene ${open ? 'is-open' : ''} ${showing ? 'is-showing' : ''} ${leaving === 'washed' ? 'is-washed' : ''} ${isTall() ? 'is-tall' : ''}`}
      {...(open ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Meet Unnikkuttan, the official mascot of ISPAE 2027' } : { 'aria-hidden': true })}
      tabIndex={-1} onKeyDown={onKeyDown}>
      <p className="visually-hidden">
        Meet Unnikkuttan, the official mascot of ISPAE 2027. He sails to the beach in his boat, jumps ashore and waves. Welcome to
        ISPAE 2027, the 10th Biennial Meeting at {EVENT_2027.mainVenueFull}, {EVENT_2027.mainDates}.
      </p>
      <div ref={view} className="ms-view">
        <div className={`ms-film ${shot === 'hero' ? '' : 'is-easing'}`} style={{ transform: place(frame) } as CSSProperties} aria-hidden="true">
          <video ref={video} className="ms-video" src={src} poster={fromHero ? undefined : '/video/unni-film-poster.jpg'}
            muted playsInline preload="auto" onError={open ? skip : undefined} />
          {isTall() && <img className="ms-sand" src="/video/unni-film-sand.webp" alt="" />}
        </div>
        {LINES.map((l, i) => (
          <div key={l.title} className={`ms-line ${i === line ? 'is-visible' : ''}`} aria-hidden="true">
            <span className="ms-kicker">{l.kicker}</span>
            <span className="ms-title">{l.title}</span>
            <span className="ms-sub">{l.sub}</span>
          </div>
        ))}
        {open && <button type="button" className="ms-skip" onClick={skip}>Skip</button>}
      </div>
      <img ref={wave} className="ms-wave" src={src && '/video/unni-film-wave.webp'} alt="" aria-hidden="true" />
    </div>,
    document.body,
  );
}
