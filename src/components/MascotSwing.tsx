import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { EVENT_2027 } from '../data/conference';
import { MascotBackdrop } from './MascotBackdrop';
import { getLenis } from '../smoothScroll';

/**
 * Unni's film: two real videos that play between three resting points.
 *
 *   stop 0  he waves:                    "Meet Unni" / "The official mascot of ISPAE 2027"
 *   stop 1  he swings the umbrella open:  "Welcome to ISPAE 2027"
 *   stop 2  he lowers it, walks right:    "Welcome to Keralam"
 *
 * The first time the film comes into view in a visit it plays end to end by itself (wave, umbrella,
 * sign-off) while the page is held, resting 1.5 s on the umbrella stop so the title can be read; a scroll
 * or key after one second skips to the end. After that it
 * is scroll-linked: each step plays forward or backward between the stops.
 *
 * Why video: the browser decodes a 1600x900 clip, which stays sharp and smooth with almost no memory,
 * where a canvas of image frames was soft and held ~450 MB of bitmaps.
 *
 * Each clip file holds the take forward and then backward, keyed onto transparency (VP9 with alpha), so
 * a step in either direction starts at once with no seek:
 *   wave  (unni-wave-*)    forward frames 0–479, then 478 → 120 backward (48 fps)
 *   film  (mascot-film-*)  forward frames 0–188, then 187 → 0 backward (48 fps)
 * Each clip is two elements sharing one file: one parked in the forward half, one in the backward half.
 * Safari cannot show VP9 alpha, so it gets an H.264 copy on white, blended with `multiply`.
 *
 * One timeline joins the two clips: t = wave frame (0–479), then 479 + film frame. The wave ends with
 * the umbrella furled, the film begins with it furled, so the join is a short cross-fade.
 *
 * Input: with Lenis, the first wheel notch at a stop starts the step and the page glides to the next
 * stop in the same time (other input is held until it lands). On touch, the step plays when the page
 * has moved a little past the stop and the page scrolls natively. Reduced motion: a still card.
 */

const FPS = 48;
const LAST = 188; // last frame of the film's forward half; its backward half runs 187 → 0
const SOURCE_LAST = 95; // the film's last frame at 24 fps, used for the camera and text timings
const WAVE_LAST = 479; // last frame of the wave's forward half (10 s); its backward half runs 478 → 120
const WAVE_BACK_FLOOR = 120;
const WAVE_REST = 150; // the wave frame the first stop rests on: waving, "Meet Unni" fully formed
/** Timeline positions of the three stops. */
const STOPS = [WAVE_REST, WAVE_LAST + 104, WAVE_LAST + LAST];
const T_END = WAVE_LAST + LAST;
/** Playback speed: a little brisker than the original film; the wave runs at 1x in the first-visit
 *  autoplay and faster when it is only a scroll step. */
const RATE_FILM = 1.35;
const RATE_WAVE_AUTO = 1;
const RATE_WAVE_STEP = 2.4;
const AUTO_SKIP_AFTER_MS = 1000;
/** Keys whose default action scrolls the page: when one of them skips the autoplay, its scroll is cancelled. */
const SCROLL_KEYS = new Set([' ', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End']);
/** A text field, a select, or an editable area: the keys typed there are not page scrolling. */
const isEditableTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
/** First-visit autoplay only: rest this long on the umbrella stop so "Welcome to ISPAE 2027" is fully
 *  assembled and readable before the film moves on. Scroll steps and reduced motion are unaffected. */
const AUTO_HOLD_MS = 1500;
const SEEN_KEY = 'ispae-unni-film-seen';

const fwdTime = (k: number) => (k + 0.5) / FPS;
const backTime = (last: number, k: number) => (2 * last - k + 0.5) / FPS;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const FRAME_W = 16;
const FRAME_H = 9;
const WAVE_W = 14;
const WAVE_H = 9;

/**
 * Camera per source frame (0–95): `focus` is the point across the frame to follow, `screen` where it
 * sits across a wide viewport, `zoom` the push-in (1 = the frame fills the height). The open
 * umbrella is shown near its native size so it stays crisp.
 */
const CAMERA: { f: number; focus: number; screen: number; zoom: number }[] = [
  { f: 0, focus: 0.38, screen: 0.34, zoom: 1 },
  { f: 30, focus: 0.4, screen: 0.4, zoom: 1 },
  { f: 42, focus: 0.45, screen: 0.5, zoom: 1.04 },
  { f: 47, focus: 0.5, screen: 0.5, zoom: 1.06 },
  { f: 53, focus: 0.5, screen: 0.5, zoom: 1.06 },
  { f: 58, focus: 0.45, screen: 0.5, zoom: 1 },
  { f: 66, focus: 0.55, screen: 0.62, zoom: 1 },
  { f: 78, focus: 0.6, screen: 0.72, zoom: 1 },
  { f: 95, focus: 0.6, screen: 0.72, zoom: 1 },
];

function cameraAt(f: number) {
  const last = CAMERA[CAMERA.length - 1];
  if (f >= last.f) return last;
  const i = Math.max(1, CAMERA.findIndex((c) => c.f > f));
  const a = CAMERA[i - 1];
  const b = CAMERA[i];
  const t = ease(clamp((f - a.f) / (b.f - a.f)));
  return { focus: mix(a.focus, b.focus, t), screen: mix(a.screen, b.screen, t), zoom: mix(a.zoom, b.zoom, t) };
}

/**
 * `in` and `out` are ranges in the line's own clip: text forms as the clip arrives at a stop and
 * scatters as it leaves. Wave lines count wave frames (48 fps); film lines count source frames.
 */
type Line = {
  id: string;
  clip: 'wave' | 'film';
  kicker?: string;
  title: string;
  sub?: string;
  tone: 'poster' | 'dark';
  place: 'centre' | 'left';
  in: [number, number];
  out?: [number, number];
};

const LINES: Line[] = [
  { id: 'meet', clip: 'wave', title: 'Meet Unni', sub: 'The official mascot of ISPAE 2027', tone: 'dark', place: 'left', in: [77, 125], out: [336, 394] },
  { id: 'welcome', clip: 'film', kicker: 'Welcome to', title: 'ISPAE 2027', tone: 'poster', place: 'centre', in: [47, 52.4], out: [53.6, 57] },
  { id: 'final', clip: 'film', kicker: EVENT_2027.mainDates, title: 'Welcome to Keralam', sub: EVENT_2027.mainVenueFull, tone: 'dark', place: 'left', in: [88, 94.9] },
];

/** Stable pseudo-random scatter per letter so every visit explodes the same way. */
function scatter(seed: number) {
  const r = (n: number) => { const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
  return { dx: (r(1) - 0.5) * 900, dy: (r(2) - 0.5) * 620, rot: (r(3) - 0.5) * 220, z: 0.4 + r(4) * 1.6 };
}

function Exploding({ text, offset }: { text: string; offset: number }) {
  let n = offset;
  // Letters fly independently, but each word stays together so lines only break between words.
  return (
    <span className="ms-letters" aria-hidden="true">
      {text.split(' ').map((word, w) => (
        <Fragment key={w}>
          {w > 0 && ' '}
          <span className="ms-word">
            {[...word].map((ch, i) => {
              const s = scatter(n++);
              return (
                <span key={i} className="ms-letter" style={{ '--dx': s.dx, '--dy': s.dy, '--rot': s.rot, '--z': s.z } as CSSProperties}>
                  {ch}
                </span>
              );
            })}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/**
 * Safari plays WebM but drops VP9 alpha, so it gets the white-backed H.264 copy. Every browser on an
 * iPhone or iPad (Safari, Chrome "crios", Firefox "fxios", Edge "edgios") is WebKit and drops it too, so
 * those are matched by device, not by the browser token. iPadOS 13+ reports a Mac UA, hence the touch check.
 * Not tested on a real iOS device (see HANDOFF.md).
 */
function clipSources() {
  const small = window.innerWidth * Math.min(2, window.devicePixelRatio || 1) <= 1100;
  const size = small ? 960 : 1600;
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const safari = ios || /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(ua);
  const probe = document.createElement('video');
  const alpha = !safari && probe.canPlayType('video/webm; codecs="vp9"') !== '';
  const ext = alpha ? 'webm' : 'mp4';
  return { film: `/video/mascot-film-${size}.${ext}`, wave: `/video/unni-wave-${size}.${ext}`, blend: !alpha };
}

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function seenBefore() {
  try { return window.sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}
function markSeen() {
  try { window.sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode: it just plays again */ }
}

export function MascotSwing() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const waveBox = useRef<HTMLDivElement>(null);
  const filmBox = useRef<HTMLDivElement>(null);
  const waveFwd = useRef<HTMLVideoElement>(null);
  const waveBack = useRef<HTMLVideoElement>(null);
  const filmFwd = useRef<HTMLVideoElement>(null);
  const filmBack = useRef<HTMLVideoElement>(null);
  const lines = useRef<(HTMLDivElement | null)[]>([]);
  const [still, setStill] = useState(prefersStill);
  const [source] = useState(clipSources);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setStill(motion.matches);
    motion.addEventListener('change', sync);
    return () => motion.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (still) return;
    const el = section.current;
    const wbox = waveBox.current;
    const fbox = filmBox.current;
    const wf = waveFwd.current;
    const wb = waveBack.current;
    const ff = filmFwd.current;
    const fb = filmBack.current;
    if (!el || !wbox || !fbox || !wf || !wb || !ff || !fb) return;
    const videos = [wf, wb, ff, fb];
    const root = document.documentElement;

    let at = 0; // the stop the film rests on, or is heading to
    let tl = STOPS[0]; // the timeline position on screen (0 … T_END)
    let reel: 'wave' | 'film' = 'wave';
    let playing: { dir: 1 | -1; target: number; waveRate: number } | null = null;
    // First visit: the film plays itself once, end to end, while the page is held.
    let autoPending = !seenBefore();
    let auto: { start: number; y0: number; goal: number; t0: number } | null = null;
    // The autoplay's rest on the umbrella stop: 0 = not reached yet, then the time it ends, 1 = done.
    let holdUntil = 0;
    // A step is over only when the video has landed AND the page glide (Lenis) has landed; checking
    // the page position while it is still gliding would read "between stops" and play backwards.
    let gliding = false;
    let glideId = 0;
    let glideTimer = 0; // fallback timeout for a glide that never lands
    let watchdog = 0; // first-visit hold: frees the page if the film never reaches its end
    let disposed = false; // set by the cleanup: nothing may touch the page after it
    const busy = () => playing !== null || gliding;
    let raf = 0;
    const lineState: string[] = [];
    let stageP = '';
    let filmKey = '';
    let waveKey = '';

    const waveFrame = () => Math.min(tl, WAVE_LAST);
    const filmFrame = () => Math.max(0, tl - WAVE_LAST);

    /** Camera, text and backdrop for the current timeline position. */
    const render = () => {
      const vw = stage.current?.clientWidth ?? window.innerWidth;
      const vh = stage.current?.clientHeight ?? window.innerHeight;
      const tall = vw / vh < 1.15;

      // Wave clip: Unni to the right on wide screens (text on the left), centred and low on tall ones.
      {
        const baseW = tall ? Math.min((vh * 0.62 * WAVE_W) / WAVE_H, (vw * 0.92) / 0.6) : (vh * 0.8 * WAVE_W) / WAVE_H;
        const h = (baseW * WAVE_H) / WAVE_W;
        const x = (tall ? 0.5 : 0.7) * vw - (tall ? 0.5 : 0.47) * baseW;
        const y = (tall ? 0.6 : 0.54) * vh - h / 2;
        const key = `${baseW.toFixed(1)}|${x.toFixed(1)}|${y.toFixed(1)}`;
        if (key !== waveKey) {
          waveKey = key;
          wbox.style.width = `${baseW}px`;
          wbox.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        }
      }

      const sf = (filmFrame() / LAST) * SOURCE_LAST;
      const cam = cameraAt(sf);
      // Wide screens: the frame fills the height. Tall screens: sized so he fits across, sitting low,
      // recentring as the open umbrella fills the view.
      const baseW = tall ? Math.min((vh * 0.6 * FRAME_W) / FRAME_H, (vw * 0.92) / 0.49) : (vh * FRAME_W) / FRAME_H;
      const push = clamp((cam.zoom - 1) / 0.06);
      const zoom = tall ? cam.zoom * 1.6 ** push : cam.zoom;
      const w = baseW * zoom;
      const h = (w * FRAME_H) / FRAME_W;
      const x = (tall ? 0.5 : cam.screen) * vw - cam.focus * w;
      const y = (tall ? mix(0.6, 0.5, push) : 0.5) * vh - h / 2;
      const key = `${baseW.toFixed(1)}|${x.toFixed(1)}|${y.toFixed(1)}|${zoom.toFixed(4)}`;
      if (key !== filmKey) {
        filmKey = key;
        fbox.style.width = `${baseW}px`;
        fbox.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${zoom})`;
      }

      LINES.forEach((line, i) => {
        const node = lines.current[i];
        if (!node) return;
        const v = line.clip === 'wave' ? waveFrame() : sf;
        const inT = ease(clamp((v - line.in[0]) / (line.in[1] - line.in[0])));
        const outT = line.out ? ease(clamp((v - line.out[0]) / (line.out[1] - line.out[0]))) : 0;
        const visible = inT * (1 - outT);
        const state = `${(1 - inT + outT).toFixed(3)}|${visible.toFixed(3)}`;
        if (lineState[i] === state) return;
        lineState[i] = state;
        node.style.setProperty('--burst', (1 - inT + outT).toFixed(3));
        node.style.opacity = visible.toFixed(3);
        node.style.visibility = visible > 0.01 ? 'visible' : 'hidden';
      });
      const pv = (tl / T_END).toFixed(4);
      if (pv !== stageP) { stageP = pv; stage.current?.style.setProperty('--p', pv); }
    };

    const clipVideos = (r: 'wave' | 'film', dir: 1 | -1) => (r === 'wave' ? (dir === 1 ? wf : wb) : (dir === 1 ? ff : fb));

    /** Show one clip (cross-fade between the two boxes) and, inside it, the forward or backward copy. */
    const show = (r: 'wave' | 'film', dir: 1 | -1) => {
      reel = r;
      wbox.classList.toggle('is-on', r === 'wave');
      fbox.classList.toggle('is-on', r === 'film');
      const [fw, bw] = r === 'wave' ? [wf, wb] : [ff, fb];
      clipVideos(r, dir).classList.add('is-shown');
      (dir === 1 ? bw : fw).classList.remove('is-shown');
    };

    /** Rest every video on timeline position `to` and show the forward copy of the clip it belongs to. */
    const park = (to: number) => {
      tl = to;
      videos.forEach((v) => v.pause());
      const kw = waveFrame();
      const kf = filmFrame();
      wf.currentTime = fwdTime(kw);
      wb.currentTime = backTime(WAVE_LAST, Math.max(kw, WAVE_BACK_FLOOR));
      ff.currentTime = fwdTime(kf);
      fb.currentTime = backTime(LAST, kf);
      show(to < WAVE_LAST ? 'wave' : 'film', 1);
      render();
    };

    const holdOn = () => root.classList.add('ms-hold');
    const holdOff = () => root.classList.remove('ms-hold');

    /** The step is over: land exactly on the stop. */
    const arrive = (target: number) => {
      if (disposed) return;
      playing = null;
      park(target);
      if (auto) { auto = null; window.clearTimeout(watchdog); holdOff(); }
      if (!getLenis()) onScroll(); // touch: the page may have moved on, so continue if it has
    };

    // While a step plays, follow the video's clock every frame and stop exactly on the target.
    const follow = () => {
      raf = 0;
      if (disposed || !playing) return;
      const { dir, target, waveRate } = playing;
      const video = clipVideos(reel, dir);
      const last = reel === 'wave' ? WAVE_LAST : LAST;
      const n = Math.floor(video.currentTime * FPS);
      const local = dir === 1 ? Math.min(n, last) : Math.max(2 * last - n, reel === 'wave' ? WAVE_BACK_FLOOR : 0);
      tl = reel === 'wave' ? local : WAVE_LAST + local;

      // Hand over between the two clips where they meet (umbrella furled in both).
      if (dir === 1 && reel === 'wave' && local >= WAVE_LAST) {
        wf.pause();
        show('film', 1);
        ff.playbackRate = RATE_FILM;
        void ff.play().catch(() => (auto ? skipAuto() : arrive(target)));
      } else if (dir === -1 && reel === 'film' && local <= 0) {
        fb.pause();
        show('wave', -1);
        wb.playbackRate = waveRate;
        void wb.play().catch(() => (auto ? skipAuto() : arrive(target)));
      }

      // First-visit autoplay: rest on the umbrella stop for AUTO_HOLD_MS. The film is paused and snapped to
      // the stop's exact frame (a paused video can have run a frame past it), so the title stays assembled.
      if (auto && dir === 1 && reel === 'film' && target > STOPS[1] && holdUntil !== 1 && tl >= STOPS[1]) {
        const now = performance.now();
        if (holdUntil === 0) {
          holdUntil = now + AUTO_HOLD_MS;
          ff.pause();
          ff.currentTime = fwdTime(STOPS[1] - WAVE_LAST);
        }
        if (now < holdUntil) {
          tl = STOPS[1];
          render();
          raf = requestAnimationFrame(follow);
          return;
        }
        holdUntil = 1;
        void ff.play().catch(() => skipAuto());
      }

      const arrived = dir === 1 ? tl >= target : tl <= target;
      if (arrived) { arrive(target); return; }
      if (auto && !getLenis()) {
        // No smooth scroll library (touch): drive the page ourselves so it ends at the last stop.
        const p = clamp((tl - auto.t0) / Math.max(1, target - auto.t0));
        window.scrollTo({ top: mix(auto.y0, auto.goal, p), behavior: 'instant' });
      }
      render();
      raf = requestAnimationFrame(follow);
    };

    /** Seconds a run from `from` to `to` takes, given the wave speed. */
    const seconds = (from: number, to: number, waveRate: number) => {
      const lo = Math.min(from, to);
      const hi = Math.max(from, to);
      const wavePart = Math.max(0, Math.min(hi, WAVE_LAST) - Math.min(lo, WAVE_LAST));
      const filmPart = Math.max(0, Math.max(hi, WAVE_LAST) - Math.max(lo, WAVE_LAST));
      return (wavePart / waveRate + filmPart / RATE_FILM) / FPS;
    };

    /** Play from the current position to stop `i`; with Lenis, glide the page there in the same time. */
    const playTo = (i: number, isAuto = false) => {
      if (disposed || busy() || (i === at && !isAuto)) return;
      const target = STOPS[i];
      const dir: 1 | -1 = target > tl ? 1 : -1;
      const waveRate = isAuto ? RATE_WAVE_AUTO : RATE_WAVE_STEP;
      const startReel: 'wave' | 'film' = dir === 1 ? (tl < WAVE_LAST ? 'wave' : 'film') : (tl > WAVE_LAST ? 'film' : 'wave');
      at = i;
      playing = { dir, target, waveRate };
      // Cue the clip that takes over at the join, so the hand-over needs no seek.
      if (dir === 1 && startReel === 'wave') ff.currentTime = fwdTime(0);
      if (dir === -1 && startReel === 'film') wb.currentTime = backTime(WAVE_LAST, WAVE_LAST);
      show(startReel, dir);
      const video = clipVideos(startReel, dir);
      video.playbackRate = startReel === 'wave' ? waveRate : RATE_FILM;
      // A clip that cannot play (blocked, 404, undecodable) must never leave the page held.
      void video.play().catch(() => {
        if (disposed) return;
        if (auto) { skipAuto(); return; }
        playing = null;
        park(target);
      });

      const g = geometry();
      const goal = g.top + g.stops[i];
      // The autoplay run rests AUTO_HOLD_MS on the umbrella stop, so its page glide and watchdog allow for it.
      const holds = isAuto && dir === 1 && tl < STOPS[1] && target > STOPS[1];
      const duration = seconds(tl, target, waveRate) + (holds ? AUTO_HOLD_MS / 1000 : 0);
      if (isAuto) {
        auto = { start: performance.now(), y0: window.scrollY, goal, t0: tl };
        holdOn();
        // Watchdog: if the film has not reached its end within its own length, the hold and 2 s more
        // (stalled download, throttled tab), take the skip path so the page is never left held.
        window.clearTimeout(watchdog);
        watchdog = window.setTimeout(() => { if (auto) skipAuto(); }, duration * 1000 + 2000);
      }
      const lenis = getLenis();
      if (lenis) {
        const step = ++glideId;
        gliding = true;
        // Lands only when Lenis says so; position checks wait until then, so a slow frame rate can
        // never read "short of the stop" and play the film back.
        const land = () => { if (step === glideId) gliding = false; };
        lenis.scrollTo(goal, { duration, easing: (t) => t, lock: true, force: true, onComplete: land });
        // If the glide is cut short or badly delayed, put the page on the stop rather than wait.
        window.clearTimeout(glideTimer);
        glideTimer = window.setTimeout(() => {
          if (disposed || step !== glideId || !gliding) return;
          lenis.scrollTo(goal, { immediate: true, force: true });
          land();
        }, duration * 1000 + 1500);
      }
      if (!raf) raf = requestAnimationFrame(follow);
    };

    // Section geometry: the stage pins for `travel` px of scroll; the stops sit at 0, half and all of it.
    const geometry = () => {
      const rect = el.getBoundingClientRect();
      const travel = Math.max(1, rect.height - window.innerHeight);
      return { y: -rect.top, travel, top: rect.top + window.scrollY, stops: [0, travel / 2, travel] };
    };

    /** Forget the page glide this component started: its fallback timeout, and the land of the old glide. */
    const forgetGlide = () => {
      window.clearTimeout(glideTimer);
      glideId++; // a pending land/fallback of the old glide now does nothing
      gliding = false;
    };

    /** The first-visit sequence was cut short (scroll, key, a failed clip or the watchdog): jump to the sign-off and let the page go. */
    const skipAuto = () => {
      if (!auto || disposed) return;
      const { goal } = auto;
      auto = null;
      window.clearTimeout(watchdog);
      forgetGlide();
      playing = null;
      cancelAnimationFrame(raf);
      raf = 0;
      holdOff();
      at = 2;
      park(T_END);
      const lenis = getLenis();
      // An immediate scrollTo also stops the running glide and frees its input lock (Lenis `internalReset`).
      if (lenis) lenis.scrollTo(goal, { immediate: true, force: true });
      else window.scrollTo({ top: goal, behavior: 'instant' });
    };
    const onUserInput = () => {
      if (auto && performance.now() - auto.start > AUTO_SKIP_AFTER_MS) skipAuto();
    };
    /** A key that skips the autoplay is only the skip: its own default (a 40 px ArrowDown scroll, a Space page) must not also move the page. */
    const onKey = (event: KeyboardEvent) => {
      // Browser and system shortcuts (Ctrl/Cmd+F, Alt+Left, Ctrl+R) are not the visitor scrolling, and keys typed
      // into a field or an editable area belong to that field: neither skips the sequence or loses its default.
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || isEditableTarget(event.target)) return;
      const skipping = !!auto && performance.now() - auto.start > AUTO_SKIP_AFTER_MS;
      onUserInput();
      if (skipping && SCROLL_KEYS.has(event.key) && event.cancelable) event.preventDefault();
    };

    /** Position-based steps: touch, keyboard, scrollbar, or arriving with momentum. */
    function onScroll() {
      if (disposed || busy()) return;
      const { y, travel, stops } = geometry();
      const vh = window.innerHeight;

      // First visit: the moment the stage is nearly pinned, play the whole sequence once.
      if (autoPending && y >= -0.12 * vh) {
        autoPending = false;
        markSeen();
        if (y < 0.4 * vh) { at = 0; playTo(2, true); return; }
        // Arrived far inside the section (anchor, reload): no autoplay, rest on the nearest stop.
        at = stops.reduce((best, s, i) => (Math.abs(s - y) < Math.abs(stops[best] - y) ? i : best), 0);
        park(STOPS[at]);
        return;
      }

      const nudge = Math.min(48, vh * 0.05);
      const far = vh * 0.5;
      if (y <= 0) {
        if (at !== 0) { if (y < -far) { at = 0; park(STOPS[0]); } else playTo(0); }
        return;
      }
      if (y >= travel) {
        if (at !== 2) { if (y > travel + far) { at = 2; park(STOPS[2]); } else playTo(2); }
        return;
      }
      if (y > stops[at] + nudge && at < 2) playTo(at + 1);
      else if (y < stops[at] - nudge && at > 0) playTo(at - 1);
    }

    /** Wheel intent (Lenis): at a stop, the very first notch starts the step, before the page moves. */
    const onIntent = ({ deltaY, event }: { deltaY: number; event: Event }) => {
      if (busy() || !event.type.includes('wheel') || deltaY === 0) return;
      const { y, stops } = geometry();
      if (Math.abs(y - stops[at]) > 24) return; // not resting on a stop (approaching or leaving)
      const next = deltaY > 0 ? at + 1 : at - 1;
      if (next < 0 || next > 2) return;
      // This notch starts the step: Lenis must not also scroll with it, or its own glide replaces the
      // timed one and the page lands short of the stop.
      (event as Event & { lenisStopPropagation?: boolean }).lenisStopPropagation = true;
      if (event.cancelable) event.preventDefault();
      playTo(next);
    };

    // Start on the stop nearest to where the page already is (a reload mid-section).
    {
      const { y, travel, stops } = geometry();
      if (y >= -0.12 * window.innerHeight) autoPending = false; // already inside the section: no autoplay
      if (y >= travel) at = 2;
      else if (y > 0) at = stops.reduce((best, s, i) => (Math.abs(s - y) < Math.abs(stops[best] - y) ? i : best), 0);
    }
    // Waiting for the first visit, the film rests on the opening frame; otherwise on its stop.
    const restAt = () => (autoPending ? 0 : STOPS[at]);
    const ready = () => { if (!playing) park(autoPending && at === 0 ? 0 : tl); };
    tl = restAt();
    videos.forEach((v) => { if (v.readyState >= 1) ready(); else v.addEventListener('loadedmetadata', ready, { once: true }); });
    show(tl < WAVE_LAST ? 'wave' : 'film', 1);
    render();

    const onResize = () => { filmKey = ''; waveKey = ''; render(); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('wheel', onUserInput, { passive: true });
    window.addEventListener('touchmove', onUserInput, { passive: true });
    window.addEventListener('keydown', onKey);
    const lenis = getLenis();
    const offScroll = lenis?.on('scroll', onScroll);
    const offIntent = lenis?.on('virtual-scroll', onIntent);
    onScroll();
    // Cleanup runs on navigation, unmount and a runtime reduced-motion flip (`still` is a dependency).
    // Nothing started here may outlive it: a delayed scrollTo would land on whatever page is next.
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(watchdog);
      // Lenis keeps a running glide (and its wheel lock) going toward its old target on whatever page is next;
      // `reset()` is its documented way to stop it where the page is now. The `disposed` flag makes the scroll
      // event that `reset()` emits a no-op for this component.
      const wasGliding = gliding;
      forgetGlide(); // clears the glide timeout and bumps glideId
      if (wasGliding) getLenis()?.reset(); // stops the glide where the page is and releases the lock
      playing = null;
      auto = null;
      videos.forEach((v) => { v.removeEventListener('loadedmetadata', ready); v.pause(); });
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('wheel', onUserInput);
      window.removeEventListener('touchmove', onUserInput);
      window.removeEventListener('keydown', onKey);
      offScroll?.();
      offIntent?.();
      holdOff();
    };
  }, [still]);

  if (still) {
    return (
      <section className="ms-still tana-shell" aria-label="Meet Unni, the official mascot of ISPAE 2027">
        <div>
          <p className="ms-kicker">Meet Unni</p>
          <h2 className="ms-title">Welcome to Keralam</h2>
          <p className="ms-still-line">Unni is the official mascot of ISPAE 2027.</p>
          <p className="ms-still-line">Welcome to ISPAE 2027, the 10th Biennial Meeting.</p>
          <p>{EVENT_2027.mainDates}, {EVENT_2027.mainVenueFull}. PET programme {EVENT_2027.petDates}, {EVENT_2027.petVenue}.</p>
        </div>
        <div className="ms-still-art">
          <MascotBackdrop />
          <img src="/images/mascot/mascot-umbrella.webp" alt="Unni, the official ISPAE 2027 mascot, an elephant holding a ceremonial umbrella" />
        </div>
      </section>
    );
  }

  return (
    <section ref={section} className="ms-scene" aria-label="Meet Unni, the official mascot of ISPAE 2027">
      <div ref={stage} className="ms-stage">
        <p className="visually-hidden">
          Meet Unni, the official mascot of ISPAE 2027. Welcome to ISPAE 2027, the 10th Biennial Meeting at {EVENT_2027.mainVenueFull},{' '}
          {EVENT_2027.mainDates}. PET programme at {EVENT_2027.petVenue}, {EVENT_2027.petDates}. Welcome to Keralam.
        </p>
        <MascotBackdrop />
        <div ref={waveBox} className={`ms-film ms-wave ${source.blend ? 'is-blended' : ''}`} aria-hidden="true">
          {[waveFwd, waveBack].map((ref, i) => (
            <video key={i} ref={ref} src={source.wave} muted playsInline preload="auto" disablePictureInPicture tabIndex={-1} />
          ))}
        </div>
        <div ref={filmBox} className={`ms-film ${source.blend ? 'is-blended' : ''}`} aria-hidden="true">
          {[filmFwd, filmBack].map((ref, i) => (
            <video key={i} ref={ref} src={source.film} muted playsInline preload="auto" disablePictureInPicture tabIndex={-1} />
          ))}
        </div>
        {LINES.map((line, i) => (
          <div
            key={line.id}
            ref={(node) => { lines.current[i] = node; }}
            className={`ms-line ms-${line.tone} ms-${line.place}`}
          >
            {line.kicker && <span className="ms-kicker"><Exploding text={line.kicker} offset={i * 40} /></span>}
            <span className="ms-title"><Exploding text={line.title} offset={i * 40 + 20} /></span>
            {line.sub && <span className="ms-sub" aria-hidden="true">{line.sub}</span>}
          </div>
        ))}
      </div>
    </section>
  );
}
