import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { EVENT_2027 } from '../data/conference';
import { MascotBackdrop } from './MascotBackdrop';
import { getLenis } from '../smoothScroll';

/**
 * Mascot film: a real video that plays between three resting points.
 *
 *   stop 0  he stands holding the furled umbrella
 *   stop 1  he swings it open and it fills the screen: "Welcome to ISPAE 2027"
 *   stop 2  he lowers it, walks right and stands: "See you in Keralam"
 *
 * Why a video: the earlier canvas of decoded image frames was soft when zoomed (720p frames pushed
 * in 1.6x) and held ~450 MB of bitmaps. The video is decoded by the browser at 1600x900, so it stays
 * sharp and smooth with almost no memory.
 *
 * The film file holds the clip forward (frames 0–188, 48 fps) and then backward (187–0), keyed onto
 * transparency (VP9 with alpha). Two elements share it: one parked on the current stop in the
 * forward half, one on the same stop in the backward half, so a step in either direction starts
 * playing at once with no seek. Safari cannot show VP9 alpha, so it gets an H.264 copy on white,
 * blended with `multiply` over the backdrop.
 *
 * Input: with Lenis, the first wheel notch at a stop starts the step and the page glides to the
 * next stop in the same time (other input is held until it lands). On touch, the step plays when the
 * page has moved a little past the stop and the page scrolls natively. Reduced motion: a still card.
 */

const FPS = 48;
const LAST = 188; // last frame of the forward half; the backward half runs 187 → 0
const SOURCE_LAST = 95; // the source clip's last frame at 24 fps, used for the timings below
/** Frame (48 fps numbering) each stop rests on. */
const STOPS = [48, 104, LAST];
/** Playback speed: a little brisker than the original clip. */
const RATE = 1.35;

const forwardTime = (k: number) => (k + 0.5) / FPS;
const backwardTime = (k: number) => (2 * LAST - k + 0.5) / FPS;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const FRAME_W = 16;
const FRAME_H = 9;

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

/** `in` and `out` are source-frame ranges: text forms as the film arrives at a stop and scatters as it leaves. */
type Line = { id: string; kicker: string; title: string; tone: 'poster' | 'dark'; place: 'centre' | 'left'; in: [number, number]; out?: [number, number] };

const LINES: Line[] = [
  { id: 'welcome', kicker: 'Welcome to', title: 'ISPAE 2027', tone: 'poster', place: 'centre', in: [47, 52.4], out: [53.6, 57] },
  { id: 'final', kicker: `${EVENT_2027.mainDates}, Kovalam`, title: 'See you in Keralam', tone: 'dark', place: 'left', in: [88, 94.9] },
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

/** Safari plays WebM but drops VP9 alpha, so it gets the white-backed H.264 copy. */
function filmSource() {
  const small = window.innerWidth * Math.min(2, window.devicePixelRatio || 1) <= 1100;
  const size = small ? 960 : 1600;
  const safari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
  const probe = document.createElement('video');
  const alpha = !safari && probe.canPlayType('video/webm; codecs="vp9"') !== '';
  return { src: `/video/mascot-film-${size}.${alpha ? 'webm' : 'mp4'}`, blend: !alpha };
}

export function MascotSwing() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const fwd = useRef<HTMLVideoElement>(null);
  const back = useRef<HTMLVideoElement>(null);
  const lines = useRef<(HTMLDivElement | null)[]>([]);
  const [still, setStill] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [source] = useState(filmSource);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setStill(motion.matches);
    motion.addEventListener('change', sync);
    return () => motion.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (still) return;
    const el = section.current;
    const box = film.current;
    const a = fwd.current;
    const b = back.current;
    if (!el || !box || !a || !b) return;

    let at = 0; // the stop the film rests on, or is heading to
    let k = STOPS[0]; // the frame on screen (48 fps numbering, 0–188)
    let playing: { video: HTMLVideoElement; target: number; dir: 1 | -1 } | null = null;
    // A step is over only when the video has landed AND the page glide (Lenis) has landed; checking
    // the page position while it is still gliding would read "between stops" and play backwards.
    let gliding = false;
    let glideId = 0;
    const busy = () => playing !== null || gliding;
    let raf = 0;
    const lineState: string[] = [];
    let stageP = '';
    let camKey = '';

    /** Camera, text and backdrop for frame `k`. */
    const render = () => {
      const sf = (k / LAST) * SOURCE_LAST;
      const vw = stage.current?.clientWidth ?? window.innerWidth;
      const vh = stage.current?.clientHeight ?? window.innerHeight;
      const cam = cameraAt(sf);
      // Wide screens: the frame fills the height. Tall screens: sized so he fits across, sitting low,
      // recentring as the open umbrella fills the view.
      const tall = vw / vh < 1.15;
      const baseW = tall ? Math.min((vh * 0.6 * FRAME_W) / FRAME_H, (vw * 0.92) / 0.49) : (vh * FRAME_W) / FRAME_H;
      const push = clamp((cam.zoom - 1) / 0.06);
      const zoom = tall ? cam.zoom * 1.6 ** push : cam.zoom;
      const w = baseW * zoom;
      const h = (w * FRAME_H) / FRAME_W;
      const x = (tall ? 0.5 : cam.screen) * vw - cam.focus * w;
      const y = (tall ? mix(0.6, 0.5, push) : 0.5) * vh - h / 2;
      const key = `${baseW.toFixed(1)}|${x.toFixed(1)}|${y.toFixed(1)}|${zoom.toFixed(4)}`;
      if (key !== camKey) {
        camKey = key;
        box.style.width = `${baseW}px`;
        box.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${zoom})`;
      }

      LINES.forEach((line, i) => {
        const node = lines.current[i];
        if (!node) return;
        const inT = ease(clamp((sf - line.in[0]) / (line.in[1] - line.in[0])));
        const outT = line.out ? ease(clamp((sf - line.out[0]) / (line.out[1] - line.out[0]))) : 0;
        const visible = inT * (1 - outT);
        const state = `${(1 - inT + outT).toFixed(3)}|${visible.toFixed(3)}`;
        if (lineState[i] === state) return;
        lineState[i] = state;
        node.style.setProperty('--burst', (1 - inT + outT).toFixed(3));
        node.style.opacity = visible.toFixed(3);
        node.style.visibility = visible > 0.01 ? 'visible' : 'hidden';
      });
      const pv = (k / LAST).toFixed(4);
      if (pv !== stageP) { stageP = pv; stage.current?.style.setProperty('--p', pv); }
    };

    /** Rest both copies on frame `frame` and show the forward one. */
    const park = (frame: number) => {
      k = frame;
      a.pause();
      b.pause();
      a.currentTime = forwardTime(frame);
      b.currentTime = backwardTime(frame);
      a.classList.add('is-shown');
      b.classList.remove('is-shown');
      render();
    };

    // While a step plays, follow the video's clock every frame and stop exactly on the target.
    const follow = () => {
      raf = 0;
      if (!playing) return;
      const { video, target, dir } = playing;
      const n = Math.floor(video.currentTime * FPS);
      k = dir === 1 ? Math.min(n, LAST) : Math.max(2 * LAST - n, 0);
      const arrived = dir === 1 ? k >= target : k <= target;
      if (arrived) {
        playing = null;
        park(target);
        if (!getLenis()) onScroll(); // touch: the page may have moved on, so continue if it has
        return;
      }
      render();
      raf = requestAnimationFrame(follow);
    };

    /** Play from the current stop to stop `i`; with Lenis, glide the page there in the same time. */
    const playTo = (i: number) => {
      if (busy() || i === at) return;
      const target = STOPS[i];
      const dir: 1 | -1 = target > k ? 1 : -1;
      const video = dir === 1 ? a : b;
      at = i;
      playing = { video, target, dir };
      video.classList.add('is-shown');
      (dir === 1 ? b : a).classList.remove('is-shown');
      video.playbackRate = RATE;
      void video.play().catch(() => { playing = null; park(target); });
      const lenis = getLenis();
      if (lenis) {
        const g = geometry();
        const goal = g.top + g.stops[i];
        const seconds = Math.abs(target - k) / FPS / RATE;
        const step = ++glideId;
        gliding = true;
        // Lands only when Lenis says so; position checks wait until then, so a slow frame rate can
        // never read "short of the stop" and play the film back.
        const land = () => { if (step === glideId) gliding = false; };
        lenis.scrollTo(goal, { duration: seconds, easing: (t) => t, lock: true, force: true, onComplete: land });
        // If the glide is cut short or badly delayed, put the page on the stop rather than wait.
        window.setTimeout(() => {
          if (step !== glideId || !gliding) return;
          lenis.scrollTo(goal, { immediate: true, force: true });
          land();
        }, seconds * 1000 + 1500);
      }
      if (!raf) raf = requestAnimationFrame(follow);
    };

    // Section geometry: the stage pins for `travel` px of scroll; the stops sit at 0, half and all of it.
    const geometry = () => {
      const rect = el.getBoundingClientRect();
      const travel = Math.max(1, rect.height - window.innerHeight);
      return { y: -rect.top, travel, top: rect.top + window.scrollY, stops: [0, travel / 2, travel] };
    };

    /** Position-based steps: touch, keyboard, scrollbar, or arriving with momentum. */
    function onScroll() {
      if (busy()) return;
      const { y, travel, stops } = geometry();
      const nudge = Math.min(48, window.innerHeight * 0.05);
      const far = window.innerHeight * 0.5;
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
      if (y >= travel) at = 2;
      else if (y > 0) at = stops.reduce((best, s, i) => (Math.abs(s - y) < Math.abs(stops[best] - y) ? i : best), 0);
    }
    const ready = () => park(STOPS[at]);
    if (a.readyState >= 1) ready();
    else a.addEventListener('loadedmetadata', ready, { once: true });
    render();

    const onResize = () => { camKey = ''; render(); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    const lenis = getLenis();
    const offScroll = lenis?.on('scroll', onScroll);
    const offIntent = lenis?.on('virtual-scroll', onIntent);
    return () => {
      cancelAnimationFrame(raf);
      a.removeEventListener('loadedmetadata', ready);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      offScroll?.();
      offIntent?.();
      a.pause();
      b.pause();
    };
  }, [still]);

  if (still) {
    return (
      <section className="ms-still tana-shell" aria-label="See you in Keralam">
        <div>
          <p className="ms-kicker">Welcome to ISPAE 2027</p>
          <h2 className="ms-title">See you in Keralam</h2>
          <p>{EVENT_2027.mainDates}, {EVENT_2027.mainVenue}. PET programme {EVENT_2027.petDates}, {EVENT_2027.petVenue}.</p>
        </div>
        <div className="ms-still-art">
          <MascotBackdrop />
          <img src="/images/mascot/mascot-umbrella.webp" alt="The ISPAE 2027 mascot, an elephant holding a ceremonial umbrella" />
        </div>
      </section>
    );
  }

  return (
    <section ref={section} className="ms-scene" aria-label="Welcome to ISPAE 2027">
      <div ref={stage} className="ms-stage">
        <p className="visually-hidden">
          Welcome to ISPAE 2027, the 10th Biennial Meeting at {EVENT_2027.mainVenue}, {EVENT_2027.mainDates}.
          PET programme at Poovar, {EVENT_2027.petDates}. See you in Keralam.
        </p>
        <MascotBackdrop />
        <div ref={film} className={`ms-film ${source.blend ? 'is-blended' : ''}`} aria-hidden="true">
          {[fwd, back].map((ref, i) => (
            <video key={i} ref={ref} src={source.src} muted playsInline preload="auto" disablePictureInPicture tabIndex={-1} />
          ))}
        </div>
        {LINES.map((line, i) => (
          <div
            key={line.id}
            ref={(node) => { lines.current[i] = node; }}
            className={`ms-line ms-${line.tone} ms-${line.place}`}
          >
            <span className="ms-kicker"><Exploding text={line.kicker} offset={i * 40} /></span>
            <span className="ms-title"><Exploding text={line.title} offset={i * 40 + 20} /></span>
          </div>
        ))}
      </div>
    </section>
  );
}
