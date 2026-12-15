import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { EVENT_2027 } from '../data/conference';
import { MascotBackdrop } from './MascotBackdrop';
import { getLenis } from '../smoothScroll';

/**
 * Scroll-scrubbed mascot film over a quiet kolam backdrop.
 *
 * The section is several screens tall and pins one screen while the visitor scrolls. Scroll position
 * picks a frame of the elephant animation and paints it on a canvas. The frames were cut from the
 * source video with FFmpeg and keyed out of their cream background so the scene shows behind him.
 * The fast swing (source frames 30–56) is motion-interpolated to 48 fps for smoothness; elsewhere the
 * in-between frames showed ghosting on his head turn, so only the original 24 fps frames are kept.
 *
 * Timing below is in source-video frames (0–95) so it reads against the original clip:
 *   0–30   he stands holding the furled umbrella
 *   30–46  he swings it toward the viewer
 *   46–53  it snaps open and fills the screen
 *   53–95  he walks to the right and stands under it
 *
 * Smoothness: Lenis (src/smoothScroll.ts) turns wheel steps into a glide and the film paints in the
 * same animation frame; neighbouring frames are blended so motion is continuous between them; and
 * frames are pre-decoded to bitmaps, loaded coarse-to-fine so the whole film is scrubbable early. Under reduced motion the scene renders as a still, unpinned card.
 */

const FRAME_COUNT = 189;
const SOURCE_LAST = 95;
const FRAME_W = 16;
const FRAME_H = 9;
/** Index into the 48 fps numbering (0–188). Even = original frame; odd = interpolated, kept only for the swing. */
const hasFrame = (i: number) => i % 2 === 0 || (i >= 60 && i <= 112);
const frameUrl = (set: 'lg' | 'sm', i: number) => `/images/mascot/swing/${set}/${String(i + 1).padStart(3, '0')}.webp`;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Scroll progress → source frame. The swing and the full-screen umbrella get more scroll than the rest. */
const TIMELINE: [number, number][] = [
  [0, 0], [0.12, 24], [0.28, 44], [0.5, 54], [0.66, 66], [0.92, 95], [1, 95],
];

/**
 * Camera per source frame: `focus` is the point across the frame (0–1) to follow, `screen` is where
 * that point sits across the viewport on wide screens, `zoom` pushes in (1 = frame fills the height).
 */
const CAMERA: { f: number; focus: number; screen: number; zoom: number }[] = [
  { f: 0, focus: 0.38, screen: 0.34, zoom: 1 },
  { f: 30, focus: 0.4, screen: 0.4, zoom: 1 },
  { f: 42, focus: 0.45, screen: 0.5, zoom: 1.1 },
  { f: 47, focus: 0.5, screen: 0.5, zoom: 1.55 },
  { f: 53, focus: 0.5, screen: 0.5, zoom: 1.72 },
  { f: 56, focus: 0.4, screen: 0.46, zoom: 1.05 },
  { f: 62, focus: 0.55, screen: 0.62, zoom: 1 },
  { f: 74, focus: 0.6, screen: 0.72, zoom: 1 },
  { f: 95, focus: 0.6, screen: 0.7, zoom: 1.06 },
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

function sourceFrameAt(p: number) {
  const last = TIMELINE[TIMELINE.length - 1];
  if (p >= last[0]) return last[1];
  const i = Math.max(1, TIMELINE.findIndex(([at]) => at > p));
  const [p0, f0] = TIMELINE[i - 1];
  const [p1, f1] = TIMELINE[i];
  return mix(f0, f1, clamp((p - p0) / (p1 - p0)));
}

/** Every 8th frame first, then every 4th, 2nd and the rest, so the film plays end to end early. */
function loadOrder() {
  const order: number[] = [];
  const seen = new Set<number>();
  for (const step of [8, 4, 2, 1]) {
    for (let i = 0; i < FRAME_COUNT; i += step) if (hasFrame(i) && !seen.has(i)) { seen.add(i); order.push(i); }
  }
  if (!seen.has(FRAME_COUNT - 1)) order.splice(1, 0, FRAME_COUNT - 1);
  return order;
}

type Line = { id: string; kicker: string; title: string; tone: 'poster' | 'dark'; place: 'centre' | 'left'; in: [number, number]; out?: [number, number] };

const LINES: Line[] = [
  { id: 'welcome', kicker: 'Welcome to', title: 'ISPAE 2027', tone: 'poster', place: 'centre', in: [0.296, 0.335], out: [0.382, 0.406] },
  { id: 'meeting', kicker: '10th Biennial Meeting', title: 'Kovalam', tone: 'poster', place: 'centre', in: [0.406, 0.437], out: [0.469, 0.492] },
  { id: 'dates', kicker: EVENT_2027.mainDates, title: 'Hotel Udayasamudra', tone: 'dark', place: 'left', in: [0.61, 0.66], out: [0.71, 0.74] },
  { id: 'pet', kicker: EVENT_2027.petDates, title: 'PET at Poovar', tone: 'dark', place: 'left', in: [0.75, 0.79], out: [0.84, 0.87] },
  { id: 'final', kicker: 'Between the sea and the backwaters', title: 'See you in Keralam', tone: 'dark', place: 'left', in: [0.88, 0.94] },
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

export function MascotSwing() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lines = useRef<(HTMLDivElement | null)[]>([]);
  const [still, setStill] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setStill(motion.matches);
    motion.addEventListener('change', sync);
    return () => motion.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (still) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;

    // Phones get the lighter frame set.
    const set = window.innerWidth * Math.min(2, window.devicePixelRatio || 1) > 1100 ? 'lg' : 'sm';
    const frames: (ImageBitmap | HTMLImageElement | null)[] = Array(FRAME_COUNT).fill(null);
    let alive = true;
    let raf = 0;
    let shown = -1;
    let drawnKey = '';
    const lineState: string[] = [];
    let stageP = '';

    const target = () => {
      const el = section.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      return clamp(-rect.top / Math.max(1, rect.height - window.innerHeight));
    };

    const draw = (p: number) => {
      const vw = cv.clientWidth;
      const vh = cv.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(vw * dpr) || cv.height !== Math.round(vh * dpr)) {
        cv.width = Math.round(vw * dpr);
        cv.height = Math.round(vh * dpr);
        drawnKey = '';
      }

      const f = sourceFrameAt(p);
      const raw = (f / SOURCE_LAST) * (FRAME_COUNT - 1);
      // The two loaded frames either side of this position, and how far between them we are.
      let a = Math.floor(raw);
      while (a > 0 && !frames[a]) a--;
      let b = Math.ceil(raw);
      while (b < FRAME_COUNT - 1 && !frames[b]) b++;
      if (!frames[a]) a = b;
      if (!frames[b]) b = a;
      // Blend only through the middle half of each step, so a paused scroll rests on a sharp frame.
      const mixT = b > a ? ease(clamp(((raw - a) / (b - a) - 0.25) / 0.5)) : 0;
      const cam = cameraAt(f);

      // Wide screens: the frame fills the height. Tall screens: sized so he fits across, sitting low,
      // with a stronger push-in that recentres so the open umbrella fills the height too.
      const tall = vw / vh < 1.15;
      const baseW = tall ? Math.min((vh * 0.6 * FRAME_W) / FRAME_H, (vw * 0.92) / 0.49) : (vh * FRAME_W) / FRAME_H;
      const push = clamp((cam.zoom - 1) / 0.55);
      const zoom = tall ? cam.zoom * cam.zoom : cam.zoom;
      const w = baseW * zoom;
      const h = (w * FRAME_H) / FRAME_W;
      const x = (tall ? 0.5 : cam.screen) * vw - cam.focus * w;
      const y = (tall ? mix(0.6, 0.5, push) : 0.5) * vh - h / 2;

      const key = `${a}|${b}|${mixT.toFixed(2)}|${x.toFixed(1)}|${w.toFixed(1)}|${vw}x${vh}`;
      if (key !== drawnKey) {
        drawnKey = key;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, vw, vh);
        const from = frames[a];
        const to = frames[b];
        if (from) {
          // A weighted sum of the two cut-outs: 'lighter' adds premultiplied pixels, so where both are
          // opaque the result stays opaque and the motion between source frames is continuous.
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = to && to !== from ? 1 - mixT : 1;
          ctx.drawImage(from, x, y, w, h);
          if (to && to !== from && mixT > 0.01) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = mixT;
            ctx.drawImage(to, x, y, w, h);
          }
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
        }
      }

      LINES.forEach((line, i) => {
        const node = lines.current[i];
        if (!node) return;
        const inT = ease(clamp((p - line.in[0]) / (line.in[1] - line.in[0])));
        const outT = line.out ? ease(clamp((p - line.out[0]) / (line.out[1] - line.out[0]))) : 0;
        const visible = inT * (1 - outT);
        // ~40 letters hang off each line: only touch it when its state actually changes.
        const state = `${(1 - inT + outT).toFixed(3)}|${visible.toFixed(3)}`;
        if (lineState[i] === state) return;
        lineState[i] = state;
        node.style.setProperty('--burst', (1 - inT + outT).toFixed(3));
        node.style.opacity = visible.toFixed(3);
        node.style.visibility = visible > 0.01 ? 'visible' : 'hidden';
      });
      const pv = p.toFixed(4);
      if (pv !== stageP) { stageP = pv; stage.current?.style.setProperty('--p', pv); }
    };

    // Glide: ease the shown position toward the scroll position, so fast flicks still play every frame.
    let lastTime = 0;
    const tick = (now: number) => {
      raf = 0;
      const goal = target();
      const dt = lastTime ? Math.min(64, now - lastTime) : 16;
      lastTime = now;
      // With Lenis the page itself already glides, so follow it exactly: a second smoothing layer
      // only adds lag. Without it (touch, where native momentum applies), ease in over ~110 ms.
      const glide = !getLenis();
      shown = shown < 0 || !glide ? goal : shown + (goal - shown) * (1 - Math.exp(-dt / 48));
      if (Math.abs(goal - shown) < 0.0004) shown = goal;
      draw(shown);
      if (shown !== goal) raf = requestAnimationFrame(tick);
      else lastTime = 0;
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const redraw = () => { drawnKey = ''; schedule(); };

    const load = async (i: number) => {
      try {
        const response = await fetch(frameUrl(set, i));
        const blob = await response.blob();
        const bitmap = 'createImageBitmap' in window ? await createImageBitmap(blob) : null;
        if (!alive) { bitmap?.close(); return; }
        if (bitmap) frames[i] = bitmap;
        else {
          const img = new Image();
          img.src = URL.createObjectURL(blob);
          await img.decode();
          frames[i] = img;
        }
        redraw();
      } catch {
        // A missing frame falls back to its nearest neighbour.
      }
    };
    void (async () => {
      const order = loadOrder();
      for (let k = 0; k < order.length && alive; k += 6) {
        await Promise.all(order.slice(k, k + 6).map(load));
      }
    })();

    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', redraw);
    // Lenis moves the page inside its own animation frame: paint the film in that same frame.
    const offLenis = getLenis()?.on('scroll', () => { cancelAnimationFrame(raf); tick(performance.now()); });
    return () => {
      alive = false;
      offLenis?.();
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', redraw);
      frames.forEach((frame) => { if (frame && 'close' in frame) frame.close(); });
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
          <img src={frameUrl('sm', FRAME_COUNT - 1)} alt="The ISPAE 2027 mascot, an elephant holding a ceremonial umbrella, on Kovalam beach" />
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
        <canvas ref={canvas} className="ms-canvas" aria-hidden="true" />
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
