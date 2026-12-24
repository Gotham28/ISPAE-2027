import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Kasavu } from './KeralaScenes';

/**
 * The landing screen. ISPAE 2027 is set huge in Anton and cut out of a cream sheet, so the live hero
 * underneath (the beach, its moving sea) shows through the letters. The screen holds until the
 * visitor scrolls, swipes, presses a key or the cue; then the sheet scales up around the stem of the
 * "I" and the view flies through the letter into the hero.
 *
 * The sheet is one SVG scaled as a single composited layer, so the fly-through stays smooth.
 * Shown once per page load; never under reduced motion (Hero decides).
 */

const ROWS = ['ISPAE', '2027'];
const FLY_MS = 1600;

type Glyph = { ch: string; x: number; y: number; i: number };

function layout(w: number, h: number) {
  const size = Math.min(w * 0.34, h * 0.31);
  const capHeight = size * 0.86; // Anton's capitals are tall
  const step = size * 0.98;
  const top = h * 0.55 - (capHeight + step) / 2;
  return { size, baselines: [top + capHeight, top + capHeight + step], top };
}

export function LandingIntro({ onFly, onDone }: { onFly: () => void; onDone: () => void }) {
  const [view, setView] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [glyphs, setGlyphs] = useState<Glyph[]>([]);
  const [origin, setOrigin] = useState({ x: view.w / 2, y: view.h / 2 });
  const [flying, setFlying] = useState(false);
  const measure = useRef<(SVGTextElement | null)[]>([]);
  const fired = useRef(false);
  const enterRef = useRef<() => void>(() => {});
  const { size, baselines, top } = useMemo(() => layout(view.w, view.h), [view.w, view.h]);

  // Place every letter from the measured rows once Anton has loaded, and find the I's stem.
  useLayoutEffect(() => {
    let alive = true;
    const place = () => {
      if (!alive) return;
      const out: Glyph[] = [];
      let i = 0;
      measure.current.forEach((row, r) => {
        if (!row) return;
        [...ROWS[r]].forEach((ch, c) => {
          out.push({ ch, x: row.getStartPositionOfChar(c).x, y: baselines[r], i: i++ });
        });
      });
      const first = measure.current[0];
      if (first) {
        const box = first.getExtentOfChar(0);
        setOrigin({ x: box.x + box.width / 2, y: box.y + box.height * 0.55 });
      }
      setGlyphs(out);
    };
    void document.fonts.load(`${Math.round(size)}px Anton`).then(place, place);
    return () => { alive = false; };
  }, [baselines, size]);

  useEffect(() => {
    const resize = () => setView({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  // Hold the page still on the landing screen; the first scroll gesture flies in.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('intro-lock');
    window.scrollTo(0, 0);
    let touchY = 0;
    let exitTimer = 0;
    const go = () => {
      if (fired.current) return;
      fired.current = true;
      setFlying(true);
      onFly();
      exitTimer = window.setTimeout(() => { root.classList.remove('intro-lock'); onDone(); }, FLY_MS);
    };
    const wheel = (e: WheelEvent) => { if (e.deltaY > 0) go(); };
    const touchStart = (e: TouchEvent) => { touchY = e.touches[0]?.clientY ?? 0; };
    const touchMove = (e: TouchEvent) => { if (touchY - (e.touches[0]?.clientY ?? touchY) > 10) go(); };
    const key = (e: KeyboardEvent) => { if (['ArrowDown', 'PageDown', ' ', 'Enter', 'End'].includes(e.key)) go(); };
    window.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('touchstart', touchStart, { passive: true });
    window.addEventListener('touchmove', touchMove, { passive: true });
    window.addEventListener('keydown', key);
    enterRef.current = go;
    return () => {
      window.clearTimeout(exitTimer);
      root.classList.remove('intro-lock');
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('touchstart', touchStart);
      window.removeEventListener('touchmove', touchMove);
      window.removeEventListener('keydown', key);
    };
  }, [onFly, onDone]);

  const enter = () => enterRef.current();
  const ready = glyphs.length > 0;
  const font = { fontFamily: 'Anton, var(--font-display)', fontSize: size } as CSSProperties;

  return createPortal(
    <div style={{ '--fly-duration': `${FLY_MS}ms` } as CSSProperties} className={`landing-intro ${ready ? 'is-ready' : ''} ${flying ? 'is-flying' : ''}`}>
      <svg
        className="li-sheet"
        width={view.w}
        height={view.h}
        viewBox={`0 0 ${view.w} ${view.h}`}
        aria-hidden="true"
        focusable="false"
        style={{ transformOrigin: `${origin.x}px ${origin.y}px` }}
      >
        <defs>
          <mask id="li-window" maskUnits="userSpaceOnUse" x="0" y="0" width={view.w} height={view.h}>
            <rect width={view.w} height={view.h} className="li-mask-sheet" />
            {glyphs.map((g) => (
              <text key={g.i} x={g.x} y={g.y} style={{ ...font, '--i': g.i } as CSSProperties} className="li-hole">{g.ch}</text>
            ))}
          </mask>
        </defs>
        {/* Invisible rows, measured to place each letter */}
        {ROWS.map((row, r) => (
          <text
            key={row}
            ref={(node) => { measure.current[r] = node; }}
            x={view.w / 2}
            y={baselines[r]}
            textAnchor="middle"
            style={font}
            className="li-measure"
          >
            {row}
          </text>
        ))}
        <rect width={view.w} height={view.h} mask="url(#li-window)" className="li-paper" />
        <g className="li-ink-layer">
          {glyphs.map((g) => (
            <text key={g.i} x={g.x} y={g.y} style={{ ...font, '--i': g.i } as CSSProperties} className="li-ink">{g.ch}</text>
          ))}
        </g>
      </svg>

      <div className="li-head" style={{ top: Math.max(84, top - size * 0.42) }}>
        <p className="li-script">Welcome to Keralam</p>
        <Kasavu className="li-kasavu" />
      </div>

      <button type="button" className="li-cue" onClick={enter}>
        <span>Scroll to enter</span>
        <i aria-hidden="true" />
      </button>
    </div>,
    document.body,
  );
}
