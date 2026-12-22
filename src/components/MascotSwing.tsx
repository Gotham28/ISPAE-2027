import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { EVENT_2027 } from '../data/conference';

// One ten-second film (arrival_film.py): Unni sails in, jumps ashore and waves. Times are seconds into it.
const SEEN_KEY = 'ispae-unni-film-seen';
const LOAD_LIMIT_MS = 6000; // on a slow connection, go on to the site instead of waiting
const STALL_LIMIT_MS = 4000;
const LAST_POSE_MS = 900;
const FADE_MS = 900;

const LINES = [
  { from: 0.5, to: 4.8, kicker: 'Meet', title: 'Unni', sub: 'The official mascot of ISPAE 2027' },
  { from: 6.9, to: Infinity, kicker: 'Welcome to', title: 'ISPAE 2027', sub: `${EVENT_2027.mainDates}\n${EVENT_2027.mainVenueFull}` },
];

const FILMS = {
  wide: { src: '/video/unni-arrival-wide.mp4', poster: '/video/unni-arrival-wide-poster.jpg' },
  small: { src: '/video/unni-arrival-small.mp4', poster: '/video/unni-arrival-wide-poster.jpg' },
  tall: { src: '/video/unni-arrival-tall.mp4', poster: '/video/unni-arrival-tall-poster.jpg' },
};

/** Upright screens get their own cut, with Unni on the upper half and open sand below for the titles. */
function pickFilm(): keyof typeof FILMS {
  if (window.innerWidth / window.innerHeight < 0.8) return 'tall';
  return window.innerWidth * Math.min(2, window.devicePixelRatio || 1) <= 1200 ? 'small' : 'wide';
}

/** The film opens the site once per visit: remembered for the tab, across page changes and reloads. */
export function unniFilmSeen() {
  try { return window.sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}
function markSeen() {
  try { window.sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* storage blocked: plays again on the next load */ }
}

/**
 * The Meet Unni film, full screen over the page. It starts by itself, can be skipped, then fades out.
 * onLeave runs as the fade starts, so what comes next can already be in place; onDone when it is gone.
 */
export function MascotReveal({ onLeave, onDone }: { onLeave?: () => void; onDone: () => void }) {
  const dialog = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [film] = useState(pickFilm);
  const [line, setLine] = useState(-1);
  const [leaving, setLeaving] = useState(false);
  const callbacks = useRef({ onLeave, onDone });
  useEffect(() => { callbacks.current = { onLeave, onDone }; });

  const leave = useCallback(() => {
    markSeen();
    setLeaving(true);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    callbacks.current.onLeave?.();
    const timer = window.setTimeout(() => callbacks.current.onDone(), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  // Hold the page still and keep the keyboard on the film while it covers the site.
  useEffect(() => {
    const root = document.documentElement;
    const before = document.activeElement;
    root.classList.add('film-lock');
    dialog.current?.focus({ preventScroll: true });
    return () => {
      root.classList.remove('film-lock');
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') leave();
    if (e.key === 'Tab') {
      e.preventDefault();
      dialog.current?.querySelector('button')?.focus();
    }
  };

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let started = false;
    let hold = 0;
    let lastTime = 0;
    let lastMotion = performance.now();

    const start = () => {
      if (started) return;
      started = true;
      lastMotion = performance.now();
      void el.play().catch((error: DOMException) => { if (error.name !== 'AbortError') leave(); });
    };
    const onEnded = () => { hold = window.setTimeout(leave, LAST_POSE_MS); };

    const timer = window.setInterval(() => {
      const now = performance.now();
      const t = el.currentTime;
      if (t !== lastTime) { lastTime = t; lastMotion = now; }
      if (started) setLine(LINES.findIndex((l) => t >= l.from && t < l.to));
      if (!el.ended && now - lastMotion > (started ? STALL_LIMIT_MS : LOAD_LIMIT_MS)) leave();
    }, 100);

    el.addEventListener('ended', onEnded);
    el.addEventListener('canplaythrough', start);
    if (el.readyState >= 4) start();
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(hold);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('canplaythrough', start);
      el.pause();
    };
  }, [leave]);

  return createPortal(
    <div ref={dialog} className={`ms-scene ${film === 'tall' ? 'is-tall' : ''} ${leaving ? 'is-leaving' : ''}`} role="dialog" aria-modal="true" tabIndex={-1}
      aria-label="Meet Unni, the official mascot of ISPAE 2027" onKeyDown={onKeyDown}>
      <p className="visually-hidden">
        Meet Unni, the official mascot of ISPAE 2027. He sails to the beach in his boat, jumps ashore and waves. Welcome to
        ISPAE 2027, the 10th Biennial Meeting at {EVENT_2027.mainVenueFull}, {EVENT_2027.mainDates}.
      </p>
      <video ref={video} className="ms-video" src={FILMS[film].src} poster={FILMS[film].poster}
        muted playsInline preload="auto" onError={leave} aria-hidden="true" />
      {LINES.map((l, i) => (
        <div key={l.title} className={`ms-line ${i === line ? 'is-visible' : ''}`} aria-hidden="true">
          <span className="ms-kicker">{l.kicker}</span>
          <span className="ms-title">{l.title}</span>
          <span className="ms-sub">{l.sub}</span>
        </div>
      ))}
      <button type="button" className="ms-skip" onClick={leave}>Skip</button>
    </div>,
    document.body,
  );
}
