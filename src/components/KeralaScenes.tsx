import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { ArrowRight } from 'lucide-react';
import { EVENT_2027, KERALA_DESTINATIONS } from '../data/conference';
import { BOAT_STOPS } from '../data/landing';
import type { PageView } from './Header';
import { sceneExit } from './sceneExit';
import { useMotionPaused } from './MotionToggle';
import { ProvenanceBadge } from './ProvenanceBadge';

/**
 * The scroll story that follows the hero and the mascot film, modelled on the team's motion concept:
 *   VenuesRoute   the mascot sails from Poovar to Kovalam, drawing the coastal route
 *   ExploreDeck   six places slide sideways while the page scrolls down
 *   VenueScene    the camera pulls back from the pool as the hotel terraces light up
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
      const p = clamp(-rect.top / Math.max(1, rect.height - (el.firstElementChild?.clientHeight ?? window.innerHeight)));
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

// The path fills the viewport. Only the waterline stretches: the boat and
// labels stay in CSS pixels, so both keep their proportions on a phone.
const ROUTE = 'M100 56 C230 6 340 95 500 55 S740 10 900 48';
const stopNumber = (n: number) => String(n + 1).padStart(2, '0');

export function VenuesRoute() {
  const section = useRef<HTMLElement>(null);
  const water = useRef<HTMLDivElement>(null);
  const route = useRef<SVGPathElement>(null);
  const [current, setCurrent] = useState(0);
  const [points, setPoints] = useState<{ x: number; y: number }[]>([]);
  const length = useRef(0);

  useLayoutEffect(() => {
    const path = route.current;
    if (!path) return;
    length.current = path.getTotalLength();
    setPoints(BOAT_STOPS.map(stop => {
      const { x, y } = path.getPointAtLength(length.current * stop.at);
      return { x: x / 10, y };
    }));
  }, []);

  usePin(section, (p) => {
    const path = route.current;
    const surface = water.current;
    if (!path || !surface) return;
    const t = ease(clamp((p - 0.055) / 0.89));
    const { x, y } = path.getPointAtLength(length.current * t);
    surface.style.setProperty('--boat-x', `${x / 10}%`);
    surface.style.setProperty('--boat-y', `${y}%`);
    surface.style.setProperty('--sail', String(t));
    let nearest = 0;
    BOAT_STOPS.forEach(({ at }, i) => {
      if (Math.abs(t - at) < Math.abs(t - BOAT_STOPS[nearest].at)) nearest = i;
    });
    setCurrent(nearest);
  });

  return (
    <section ref={section} className="ks-pin ks-route" aria-labelledby="ks-route-title">
      <div className="ks-stage">
        <div className="ks-backwaters" aria-hidden="true" />
        <div className="ks-route-head">
          <p className="ks-script">From Poovar to Kovalam</p>
          <h2 id="ks-route-title">Two venues. One coastline.</h2>
          <div className="ks-route-dates">
            <p><span>{EVENT_2027.petTitle} <time>{EVENT_2027.petDates}</time></span>{EVENT_2027.petVenue}</p>
            <p><span>Biennial meeting <time>{EVENT_2027.mainDates}</time></span>{EVENT_2027.mainVenue}</p>
          </div>
          <ProvenanceBadge collection="BOAT_STOPS" />
        </div>

        <div className="ks-water" ref={water}>
          <svg className="ks-route-art" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path d={ROUTE} className="ks-route-ghost" vectorEffect="non-scaling-stroke" />
            <path d={ROUTE} className="ks-route-line" ref={route} pathLength={1} />
          </svg>
          {points.map(({ x, y }, i) => (
            <span key={BOAT_STOPS[i].id} className={`ks-buoy ${i <= current ? 'is-reached' : ''}`}
              aria-hidden="true" style={{ left: `${x}%`, top: `${y}%` }} />
          ))}
          <div className="ks-vessel" aria-hidden="true">
            <img className="ks-boat" src="/images/mascot/mascot-boat.png" alt="" />
          </div>
        </div>
        <ol className="ks-stops-legend" aria-label="Route, in order">
          {BOAT_STOPS.map((stop, i) => (
            <li key={stop.id} className={i === current ? 'is-current' : ''} aria-current={i === current ? 'step' : undefined}>
              <span>{stopNumber(i)}</span>{stop.name}
            </li>
          ))}
        </ol>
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

/* The conference venue, lit from the pool up to the rooftop. */
const TERRACE_LIGHTS = [
  // x, y positions in the 1024 × 625 venue photograph, then the light-on cue
  [539, 473, 0.16], [645, 475, 0.19], [731, 472, 0.22], [808, 478, 0.25],
  [372, 428, 0.30], [422, 406, 0.33], [526, 357, 0.36], [663, 350, 0.39],
  [714, 358, 0.42], [769, 346, 0.45], [802, 364, 0.48],
  [380, 343, 0.52], [465, 312, 0.55], [526, 270, 0.58], [704, 135, 0.62],
];

export function VenueScene({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const section = useRef<HTMLElement>(null);
  const paused = useMotionPaused();
  useEffect(() => {
    const el = section.current;
    const stage = el?.firstElementChild;
    if (!el || !stage) return;
    if (paused || reducedMotion()) {
      el.style.setProperty('--p', '1');
      return;
    }

    const exit = sceneExit();
    let raf = 0;
    let lastTime = 0;
    let progress = 0;
    let target = 0;
    const draw = () => el.style.setProperty('--p', ease(progress).toFixed(4));
    const tick = (time: number) => {
      const step = clamp((time - lastTime) / 2850);
      lastTime = time;
      progress = Math.abs(target - progress) <= step ? target : progress + Math.sign(target - progress) * step;
      draw();
      if (progress === 1) exit.release();
      raf = progress === target ? 0 : requestAnimationFrame(tick);
    };
    const sync = () => {
      const rect = el.getBoundingClientRect();
      const position = exit.read(rect.top, Math.max(1, rect.height - stage.clientHeight), progress === 1);
      target = clamp(position / 0.88);
      if (position <= -0.4 || position >= 1) {
        progress = target;
        draw();
      }
      if (!raf && target !== progress) {
        lastTime = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    sync();
    draw();
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    return () => {
      exit.release();
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [paused]);

  return (
    <section ref={section} className="ks-pin ks-venue" aria-labelledby="ks-venue-title">
      <div className="ks-stage">
        <div className="vs-night" aria-hidden="true">
          <div className="vs-camera">
            <div className="vs-hotel">
              <img src="/images/hotel-udayasamudra.jpg" alt="" width="1024" height="625" loading="lazy" />
              <div className="vs-lighting" />
              {TERRACE_LIGHTS.map(([x, y, cue]) => (
                <i key={x} style={{ left: `${100 * x / 1024}%`, top: `${100 * y / 625}%`, '--cue': cue } as CSSProperties} />
              ))}
              <div className="vs-pool" />
            </div>
          </div>
        </div>
        <div className="vs-copy tana-shell">
          <p className="ks-script">The conference venue</p>
          <h2 id="ks-venue-title">Hotel Udayasamudra</h2>
          <p className="vs-place">Kovalam, {EVENT_2027.mainCity}</p>
          <p className="vs-dates">{EVENT_2027.mainDates}</p>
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
