import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { ArrowRight } from 'lucide-react';
import { EVENT_2027, KERALA_DESTINATIONS } from '../data/conference';
import { BOAT_STOPS } from '../data/landing';
import type { PageView } from './Header';

/**
 * The scroll story that follows the hero and the mascot film, modelled on the team's motion concept:
 *   VenuesRoute   the mascot sails from Poovar to Kovalam, drawing the coastal route
 *   ExploreDeck   six places slide sideways while the page scrolls down
 *   VenueScene    dusk falls over Kovalam and Hotel Udayasamudra builds up level by level, lamps lighting
 *   ClosingMark   the sign-off before the footer
 * Pinned scenes write their scroll progress to --p (0 to 1) and CSS maps it to motion.
 * Under reduced motion every scene is shown finished and unpinned.
 */

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scroll progress through a tall section, written to --p on the section; optional per-frame callback. */
function usePin(ref: RefObject<HTMLElement | null>, onFrame?: (p: number) => void) {
  const frame = useRef(onFrame);
  frame.current = onFrame;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion()) {
      el.style.setProperty('--p', '1');
      frame.current?.(1);
      return;
    }
    let raf = 0;
    let last = '';
    const tick = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const p = clamp(-rect.top / Math.max(1, rect.height - window.innerHeight));
      const value = p.toFixed(4);
      // Off-screen scenes sit at 0 or 1: skip the write so the browser does not restyle them every frame.
      if (value === last) return;
      last = value;
      el.style.setProperty('--p', value);
      frame.current?.(p);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [ref]);
}

/** Adds .is-in once the element is a third into view. */
function useInView(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion() || !('IntersectionObserver' in window)) { el.classList.add('is-in'); return; }
    // Letters are only hidden once the script is here to reveal them.
    el.classList.add('is-armed');
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { el.classList.add('is-in'); io.disconnect(); }
    }, { threshold: 0.33 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
}

/** Letters that rise in one after another; words never break. */
export function Letters({ text, start = 0 }: { text: string; start?: number }) {
  let n = start;
  return (
    <span className="ks-letters" aria-label={text}>
      {text.split(' ').map((word, w) => (
        <Fragment key={w}>
          {w > 0 && ' '}
          <span className="ks-word" aria-hidden="true">
            {[...word].map((ch, i) => <span key={i} className="ks-letter" style={{ '--i': n++ } as CSSProperties}>{ch}</span>)}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/** Gold kasavu border: two rules with a small woven zigzag between them. */
export function Kasavu({ className = '' }: { className?: string }) {
  return (
    <svg className={`ks-kasavu ${className}`} viewBox="0 0 400 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="ks-zig" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 9L6 3L12 9" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </pattern>
      </defs>
      <rect y="0" width="400" height="1.6" fill="currentColor" />
      <rect y="2.5" width="400" height="7" fill="url(#ks-zig)" />
      <rect y="10.4" width="400" height="1.6" fill="currentColor" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Two venues, one coastline                                           */
/* ------------------------------------------------------------------ */

const ROUTE = 'M300 650C470 780 640 540 860 610S1180 560 1350 470';

type StopLabel = { y: number; x: number; anchor: 'start' | 'middle' | 'end' };

/** Where each stop's name sits against its marker. Chosen so neighbouring names never overlap and the
 *  Poovar name clears the PET card at the bottom left. Keyed by the stop's `id` in BOAT_STOPS, so a
 *  reordered list keeps each name where it was placed; a stop with no entry (one added later) falls
 *  back to `DEFAULT_STOP_LABEL`, below its marker, instead of breaking the page. */
const STOP_LABELS: Record<string, StopLabel> = {
  poovar: { y: 122, x: 66, anchor: 'start' },
  vizhinjam: { y: 50, x: 0, anchor: 'middle' },
  padmanabhaswamy: { y: -28, x: 0, anchor: 'middle' },
  napier: { y: 50, x: 0, anchor: 'middle' },
  kanakakunnu: { y: 50, x: 0, anchor: 'middle' },
  udayasamudra: { y: -28, x: 18, anchor: 'end' },
};
const DEFAULT_STOP_LABEL: StopLabel = { y: 50, x: 0, anchor: 'middle' };

const tallQuery = '(max-aspect-ratio: 23 / 20)';
/** Visible part of the map on tall screens (x from 90 to 1570, the full height of the drawing). Wide enough
 *  for the boat, drawn 2.3x, to sit whole at both ends of the route (centres at x 300 and 1350), and tall
 *  enough for the boat and the chip above it at the Kovalam end (waterline y 470), whatever the screen's
 *  shape: a shorter view relied on spare room in the SVG box that near-square screens do not have. */
const TALL_VIEW = { x: 90, y: 0, w: 1480, h: 900 };
/** Half of the moving chip's width on tall screens: 380 / 2 * 2.4, plus a little air. */
const TALL_CHIP_HALF = 190 * 2.4 + 12;
/** Half of its height: 44 / 2 * 2.4, plus a little air. */
const TALL_CHIP_HALF_HEIGHT = 22 * 2.4 + 4;
/** How far above the boat's waterline the chip's centre sits on tall screens: the boat's height (151 * 2.3) plus half the chip (22 * 2.4) and air. */
const TALL_CHIP_LIFT = 151 * 2.3 + 22 * 2.4 + 14;

export function VenuesRoute() {
  const section = useRef<HTMLElement>(null);
  const [tall, setTall] = useState(() => window.matchMedia(tallQuery).matches);
  useEffect(() => {
    const media = window.matchMedia(tallQuery);
    const sync = () => setTall(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  const route = useRef<SVGPathElement>(null);
  const reveal = useRef<SVGPathElement>(null);
  const boat = useRef<SVGGElement>(null);
  const chip = useRef<SVGTextElement>(null);
  const chipGroup = useRef<SVGGElement>(null);
  const markers = useRef<(SVGGElement | null)[]>([]);
  const legend = useRef<(HTMLLIElement | null)[]>([]);
  const [points, setPoints] = useState<{ x: number; y: number }[]>([]);
  const reached = useRef(-1);

  // Where each stop sits on the path, measured once the path is in the document.
  useLayoutEffect(() => {
    const path = route.current;
    if (!path) return;
    const length = path.getTotalLength();
    setPoints(BOAT_STOPS.map((stop) => {
      const point = path.getPointAtLength(length * stop.at);
      return { x: Math.round(point.x), y: Math.round(point.y) };
    }));
  }, []);

  /** Lights the markers and legend entries up to `stop` and names it on the chip. */
  const paintStops = (stop: number) => {
    markers.current.forEach((node, i) => node?.classList.toggle('is-reached', i <= stop));
    legend.current.forEach((node, i) => node?.classList.toggle('is-reached', i <= stop));
    if (chip.current) chip.current.textContent = BOAT_STOPS[stop].name;
  };

  // On tall screens the map sits below the numbered list: tell the CSS where the list ends (it wraps
  // differently at every width), so the boat and the chip never slide under it.
  const legendList = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const list = legendList.current;
    const host = section.current;
    if (!list || !host) return;
    const measure = () => {
      if (tall && list.offsetHeight > 0) host.style.setProperty('--ks-art-top', `${list.offsetTop + list.offsetHeight + 12}px`);
      else host.style.removeProperty('--ks-art-top');
    };
    measure();
    if (!('ResizeObserver' in window)) return () => host.style.removeProperty('--ks-art-top');
    const watch = new ResizeObserver(measure);
    watch.observe(list);
    if (list.parentElement) watch.observe(list.parentElement);
    return () => { watch.disconnect(); host.style.removeProperty('--ks-art-top'); };
  }, [tall]);

  const lastP = useRef<number | null>(null);
  const update = (p: number) => {
    lastP.current = p;
    const path = route.current;
    if (!path) return;
    const t = ease(clamp((p - 0.14) / 0.66));
    const length = path.getTotalLength();
    const at = path.getPointAtLength(length * t);
    const ahead = path.getPointAtLength(Math.min(length, length * t + 4));
    const tilt = Math.atan2(ahead.y - at.y, ahead.x - at.x) * (180 / Math.PI);
    boat.current?.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) rotate(${(tilt * 0.35).toFixed(1)})`);
    reveal.current?.setAttribute('stroke-dashoffset', (1 - t).toFixed(4));
    // The stop the boat is at: the last one it has reached.
    let stop = 0;
    BOAT_STOPS.forEach((s, i) => { if (t >= s.at - 0.015) stop = i; });
    if (stop !== reached.current) {
      reached.current = stop;
      paintStops(stop);
    }
    const mid = path.getPointAtLength(length * Math.max(0.12, t * 0.55));
    // Tall screens draw the boat at 2.3x and the chip at 2.4x. The chip rides above the boat (otherwise
    // the boat covers its name) and its full width and height stay inside the visible map (TALL_VIEW),
    // which is as tall as the whole drawing so that no screen shape can push the chip or the boat out
    // of the SVG box.
    const chipX = tall ? Math.min(TALL_VIEW.x + TALL_VIEW.w - TALL_CHIP_HALF, Math.max(TALL_VIEW.x + TALL_CHIP_HALF, at.x)) : mid.x;
    const chipY = tall ? Math.max(TALL_VIEW.y + TALL_CHIP_HALF_HEIGHT, at.y - TALL_CHIP_LIFT) : mid.y - 92;
    chipGroup.current?.setAttribute('transform', `translate(${chipX.toFixed(1)} ${chipY.toFixed(1)})`);
  };
  usePin(section, update);

  // The markers are drawn after their positions are measured, and the screen shape can change: paint the
  // lit stops (and the chip) again then, so first paint, a reload part-way down and reduced motion
  // (which only ever runs `update` once, at progress 1) all show the right state.
  useLayoutEffect(() => {
    if (reached.current >= 0) paintStops(reached.current);
    if (lastP.current !== null) update(lastP.current);
  }, [points, tall]);

  const facts = [
    EVENT_2027.mainDates,
    'Kovalam, Poovar and Thiruvananthapuram',
    'Two venues',
    'On the Arabian Sea',
    'About 15 km from TRV airport',
    `PET programme ${EVENT_2027.petDates}`,
    EVENT_2027.hosts,
  ];

  return (
    <section ref={section} className="ks-pin ks-route" aria-labelledby="ks-route-title">
      <div className="ks-stage">
        <div className="tana-shell ks-route-head">
          <Kasavu />
          <p className="ks-script">From Poovar to Kovalam</p>
          <h2 id="ks-route-title">Two venues. One coastline.</h2>
        </div>

        <svg
          className="ks-route-art"
          viewBox={tall ? `${TALL_VIEW.x} ${TALL_VIEW.y} ${TALL_VIEW.w} ${TALL_VIEW.h}` : '0 0 1600 900'}
          preserveAspectRatio={tall ? 'xMidYMax meet' : 'xMidYMax slice'} aria-hidden="true" focusable="false">
          <defs>
            <clipPath id="ks-poovar-clip"><circle cx="300" cy="650" r="56" /></clipPath>
            <mask id="ks-route-mask">
              <path ref={reveal} d={ROUTE} pathLength={1} stroke="#fff" strokeWidth="14" fill="none" strokeDasharray="1 1" strokeDashoffset="1" />
            </mask>
          </defs>

          {/* Hills and sea, back to front */}
          <path className="ks-hill ks-hill-1" d="M0 700C240 640 420 690 640 650S1060 600 1300 640 1500 660 1600 640V900H0Z" />
          <path className="ks-hill ks-hill-2" d="M0 760C300 720 520 770 820 735S1300 700 1600 740V900H0Z" />
          <path className="ks-sea" d="M0 800C320 785 640 815 960 798S1400 790 1600 805V900H0Z" />
          <g className="ks-sea-lines">
            <path d="M120 840h90M420 860h70M760 845h110M1120 865h80M1380 842h90" />
          </g>

          {/* Lighthouse on the Kovalam headland */}
          <g className="ks-lighthouse" transform="translate(1460 330)">
            <path d="M-14 0h28l8 120h-44z" className="ks-lh-white" />
            <path d="M-12 24h24l2 22h-28zM-9 70h18l3 22h-24z" className="ks-lh-red" />
            <rect x="-17" y="-10" width="34" height="10" rx="2" className="ks-lh-cap" />
            <path d="M-11-10l11-14 11 14z" className="ks-lh-red" />
          </g>

          {/* House by the Poovar estuary */}
          <g transform="translate(205 600)" className="ks-house">
            <path d="M-30 0h60v38h-60z" className="ks-house-wall" />
            <path d="M-40 2L0-28 40 2z" className="ks-house-roof" />
            <rect x="-7" y="16" width="14" height="22" className="ks-house-door" />
          </g>

          {/* Chinese fishing net */}
          <g className="ks-net" transform="translate(560 770)">
            <path d="M0 0L60-70M60-70L130-20M60-70L20 10M60-70L100 15" />
            <path d="M-20 0q20 26 40 0" />
            <circle cx="130" cy="-20" r="5" />
          </g>

          {/* Snake boat paddling along the water */}
          <g className="ks-snakeboat">
            <path d="M0 0h170c20 0 34-8 40-20-10 22-30 30-60 30H20C8 10 0 6 0 0z" className="ks-snake-hull" />
            {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${22 + i * 16} -2v-10`} className="ks-snake-rower" />)}
          </g>

          {/* The route: a faint full dashed line, and the gold one drawn behind the boat */}
          <path d={ROUTE} className="ks-route-ghost" />
          <path d={ROUTE} className="ks-route-line" ref={route} mask="url(#ks-route-mask)" />

          {/* Poovar */}
          <circle cx="300" cy="650" r="64" className="ks-poovar-ring" />
          <image href="/images/trivandrum/poovar.jpg" x="244" y="594" width="112" height="112" preserveAspectRatio="xMidYMid slice" clipPath="url(#ks-poovar-clip)" />

          {/* One labelled marker per stop, lit as the boat passes */}
          {points.map((point, i) => {
            const stop = BOAT_STOPS[i];
            const label = STOP_LABELS[stop.id] ?? DEFAULT_STOP_LABEL;
            return (
              <g key={stop.id} ref={(node) => { markers.current[i] = node; }} className="ks-stop" transform={`translate(${point.x} ${point.y})`}>
                <circle r="13" className="ks-stop-dot" />
                <text className="ks-stop-label" textAnchor={label.anchor} x={label.x} y={label.y}>
                  {stop.name}
                </text>
              </g>
            );
          })}

          <g ref={chipGroup} className="ks-chip" transform="translate(420 560)">
            <g className="ks-chip-body">
              <rect x="-190" y="-22" width="380" height="44" rx="22" />
              <text ref={chip} textAnchor="middle" dominantBaseline="central">{BOAT_STOPS[0].name}</text>
            </g>
          </g>

          <g ref={boat} transform="translate(300 650)">
            <image className="ks-boat" href="/images/mascot/mascot-boat.png" x="-82" y="-150" width="164" height="151" />
          </g>
        </svg>

        <div className="ks-venue-card ks-card-pet">
          <span>{EVENT_2027.petDates}</span>
          <strong>{EVENT_2027.petTitle}</strong>
          <small>{EVENT_2027.petVenue}</small>
        </div>
        <div className="ks-venue-card ks-card-main">
          <span>{EVENT_2027.mainDates}</span>
          <strong>Biennial meeting</strong>
          <small>{EVENT_2027.mainVenue}</small>
        </div>

        <ol ref={legendList} className="ks-stops-legend" aria-label="Route, in order" style={{ '--ks-legend-rows': Math.ceil(BOAT_STOPS.length / 2) } as CSSProperties}>
          {BOAT_STOPS.map((stop, i) => (
            <li key={stop.id} ref={(node) => { legend.current[i] = node; }}>
              <b>{stop.name}</b>
              {stop.id === 'poovar' || stop.id === 'udayasamudra' ? <small>{stop.note}</small> : null}
            </li>
          ))}
        </ol>

        <div className="ks-ticker" aria-hidden="true">
          <div className="ks-ticker-track">
            {[0, 1].map((copy) => (
              <span key={copy} className="ks-ticker-run">
                {facts.map((fact) => <span key={fact}>{fact}</span>)}
              </span>
            ))}
          </div>
        </div>
        <p className="visually-hidden">
          {EVENT_2027.petTitle}, {EVENT_2027.petDates} at {EVENT_2027.petVenue}. Biennial meeting, {EVENT_2027.mainDates} at {EVENT_2027.mainVenue}.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Explore Keralam: sideways cards                                     */
/* ------------------------------------------------------------------ */

const PLACES = KERALA_DESTINATIONS.slice(0, 6);
const SHORT_NAME: Record<string, string> = {
  'kovalam-beach': 'Kovalam lighthouse beach',
  'poovar-estuary': 'Poovar backwaters',
  padmanabhaswamy: 'Sree Padmanabhaswamy Temple',
  'napier-museum': 'Napier Museum',
  'varkala-cliff': 'Varkala cliff',
  'ponmudi-hills': 'Ponmudi',
};

export function ExploreDeck({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);

  usePin(section, (p) => {
    const el = track.current;
    if (!el) return;
    const travel = Math.max(0, el.scrollWidth - el.clientWidth);
    const t = clamp((p - 0.06) / 0.88);
    el.style.setProperty('--shift', `${(-travel * t).toFixed(1)}px`);
    if (count.current) count.current.textContent = String(Math.min(PLACES.length, 1 + Math.floor(t * PLACES.length * 0.999))).padStart(2, '0');
  });

  return (
    <section ref={section} className="ks-pin ks-explore" aria-labelledby="ks-explore-title">
      <div className="ks-stage">
        <p className="ks-explore-word" aria-hidden="true">Kovalam Poovar Thiruvananthapuram</p>
        <div className="ks-explore-grid tana-shell">
          <div className="ks-explore-copy">
            <p className="ks-script">Explore</p>
            <h2 id="ks-explore-title">Keralam</h2>
            <p>Coast, backwaters, palaces and hills around Kovalam and Thiruvananthapuram.</p>
            <div className="ks-explore-count">
              <span><span ref={count}>01</span> / {String(PLACES.length).padStart(2, '0')}</span>
              <i className="ks-explore-bar" />
            </div>
          </div>
          <div className="ks-explore-window" ref={track}>
            <ul className="ks-explore-track">
              {PLACES.map((place, i) => (
                <li key={place.id}>
                  <button type="button" className="ks-place" onClick={() => onNavigate('venue')} aria-label={`${SHORT_NAME[place.id] ?? place.name}, ${place.distance}. Open venue and travel`}>
                    <img src={place.image} alt="" loading="lazy" />
                    <span className="ks-place-meta"><b>{String(i + 1).padStart(2, '0')}</b> {place.category}</span>
                    <strong>{SHORT_NAME[place.id] ?? place.name}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <Kasavu className="ks-explore-border" />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* The conference venue: dusk over Kovalam, the hotel builds up        */
/* ------------------------------------------------------------------ */

/** Levels from the ground up. Each is a curved terrace slab, a wall band, pillars, a railing and lamps. */
const LEVELS = [
  { left: 585, right: 1085, y: 720 },
  { left: 615, right: 1075, y: 628 },
  { left: 650, right: 1060, y: 536 },
  { left: 690, right: 1040, y: 444 },
];
const LAMPS_PER_LEVEL = 7;

function Palm({ x, y, flip = false, scale = 1, cls }: { x: number; y: number; flip?: boolean; scale?: number; cls: string }) {
  const fronds = ['M0 0C-60-30-120-10-170 50', 'M0 0C-40-60-100-70-150-30', 'M0 0C0-70-20-110-60-130', 'M0 0C40-60 100-70 150-30', 'M0 0C60-30 120-10 170 50', 'M0 0C20-50 70-90 120-90'];
  return (
    <g className={`vs-palm ${cls}`}>
      <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
        <path d="M0 0C14 120 6 260 22 420" className="vs-palm-trunk" />
        <g className="vs-palm-crown">{fronds.map((d, i) => <path key={i} d={d} className="vs-palm-frond" />)}</g>
      </g>
    </g>
  );
}

export function VenueScene({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const section = useRef<HTMLElement>(null);
  const [tall, setTall] = useState(() => window.matchMedia(tallQuery).matches);
  useEffect(() => {
    const media = window.matchMedia(tallQuery);
    const sync = () => setTall(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  usePin(section);

  return (
    <section ref={section} className="ks-pin ks-venue" aria-labelledby="ks-venue-title">
      <div className="ks-stage">
        <div className="vs-sky vs-sky-day" aria-hidden="true" />
        <div className="vs-sky vs-sky-dusk" aria-hidden="true" />
        <div className="vs-stars" aria-hidden="true">
          {Array.from({ length: 28 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 97 + 1}%`, top: `${(i * 23) % 46 + 3}%`, '--s': i % 5 } as CSSProperties} />
          ))}
        </div>

        <svg
          className="vs-art"
          viewBox={tall ? '580 250 700 650' : '0 0 1600 900'}
          preserveAspectRatio={tall ? 'xMidYMax meet' : 'xMidYMax slice'}
          aria-hidden="true"
          focusable="false"
        >
          <circle className="vs-sun" cx="420" cy="430" r="74" />
          <path className="vs-sea" d="M0 640H1600V900H0Z" />
          <path className="vs-sea-glint" d="M300 700h120M520 740h90M170 780h140M840 800h110" />

          {/* The Kovalam headland with the Vizhinjam lighthouse */}
          <g className="vs-headland">
            <path d="M1180 700C1250 600 1340 540 1450 520S1560 560 1600 600V700Z" className="vs-hill" />
            <g transform="translate(1448 410)">
              <path d="M-12 0h24l7 110h-38z" className="ks-lh-white" />
              <path d="M-10 22h20l2 20h-24zM-7 64h14l3 20h-20z" className="ks-lh-red" />
              <rect x="-15" y="-9" width="30" height="9" rx="2" className="ks-lh-cap" />
              <path d="M-10-9l10-13 10 13z" className="ks-lh-red" />
              <circle cx="0" cy="-4" r="5" className="vs-beacon" />
            </g>
          </g>

          {/* Pool and terrace at the foot of the hotel */}
          <g className="vs-pool">
            <ellipse cx="430" cy="800" rx="300" ry="44" className="vs-pool-water" />
            <path d="M200 800h470M260 818h350" className="vs-pool-glint" />
          </g>
          <path d="M520 742H1120l40 36H480z" className="vs-plaza" />

          {/* The hotel, level by level */}
          <g className="vs-hotel">
            {LEVELS.map((lv, i) => {
              const mid = (lv.left + lv.right) / 2;
              const wall = `M${lv.left + 14} ${lv.y - 74}H${lv.right - 14}V${lv.y}H${lv.left + 14}Z`;
              const slab = `M${lv.left} ${lv.y}C${lv.left + 80} ${lv.y + 44} ${lv.right - 80} ${lv.y + 44} ${lv.right} ${lv.y}L${lv.right - 10} ${lv.y - 16}C${lv.right - 90} ${lv.y + 22} ${lv.left + 90} ${lv.y + 22} ${lv.left + 10} ${lv.y - 16}Z`;
              const pillars = Array.from({ length: 6 }, (_, k) => lv.left + 40 + k * ((lv.right - lv.left - 80) / 5));
              const lamps = Array.from({ length: LAMPS_PER_LEVEL }, (_, k) => {
                const t = (k + 0.5) / LAMPS_PER_LEVEL;
                const x = lv.left + 30 + t * (lv.right - lv.left - 60);
                const y = lv.y - 6 + 22 * Math.sin(Math.PI * t) * 0.8;
                return { x, y };
              });
              return (
                <g key={i} className="vs-level" style={{ '--n': i } as CSSProperties}>
                  <path d={wall} className="vs-wall" />
                  <path d={`M${lv.left + 30} ${lv.y - 58}h${lv.right - lv.left - 60}`} className="vs-window" />
                  {pillars.map((x) => <path key={x} d={`M${x} ${lv.y - 72}V${lv.y - 2}`} className="vs-pillar" />)}
                  <path d={slab} className="vs-slab" pathLength={1} />
                  <path d={`M${lv.left + 22} ${lv.y - 84}h${lv.right - lv.left - 44}`} className="vs-rail" />
                  <g className="vs-lamps">{lamps.map((l, k) => <circle key={k} cx={l.x} cy={l.y} r="5" className="vs-lamp" />)}</g>
                  <ellipse cx={mid} cy={lv.y - 38} rx={(lv.right - lv.left) / 2 - 24} ry="34" className="vs-glow" />
                </g>
              );
            })}
            {/* The curved roof */}
            <path d="M672 408C760 330 960 330 1058 408L1040 424C950 370 780 370 690 424Z" className="vs-roof" />
          </g>

          <Palm x={170} y={500} scale={1.1} cls="vs-palm-l" />
          <Palm x={330} y={540} scale={0.8} flip cls="vs-palm-l2" />
          <Palm x={1500} y={470} scale={1.2} flip cls="vs-palm-r" />
        </svg>

        <div className="vs-copy tana-shell">
          <Kasavu />
          <p className="ks-script">The conference venue</p>
          <h2 id="ks-venue-title">Hotel Udayasamudra, Kovalam</h2>
          <p className="vs-dates">{EVENT_2027.mainDates}</p>
          <p className="vs-place">{EVENT_2027.mainVenueFull}</p>
          <button type="button" className="gold-button" onClick={() => onNavigate('venue')}>Plan your visit <ArrowRight size={18} aria-hidden="true" /></button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Sign-off                                                            */
/* ------------------------------------------------------------------ */

export function ClosingMark() {
  const section = useRef<HTMLElement>(null);
  useInView(section);
  return (
    <section ref={section} className="ks-closing tana-shell" aria-label="See you in Keralam">
      <Kasavu />
      <p className="ks-script">Welcome to Keralam</p>
      <p className="ks-closing-mark"><Letters text={EVENT_2027.shortName} /></p>
      <p className="ks-closing-line">10th Biennial Meeting, {EVENT_2027.mainDates}, Kovalam, Keralam</p>
      <p className="ks-closing-hosts">{EVENT_2027.hosts}</p>
      <Kasavu />
    </section>
  );
}
