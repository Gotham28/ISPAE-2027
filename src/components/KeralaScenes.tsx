import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import { EVENT_2027, KERALA_DESTINATIONS } from '../data/conference';
import { BOAT_STOPS } from '../data/landing';
import { scrollWindowTo } from '../smoothScroll';
import type { PageView } from './Header';
import { useAfterFilm } from './MascotSwing';
import { useMotionPaused } from './MotionToggle';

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
const DOCK_HOLD = 0.055;
const VOYAGE = 1 - DOCK_HOLD * 2;
// The boat slows into each stop and out again, so there is time to read its card.
const sailTo = (p: number) => {
  const leg = clamp(p) * (BOAT_STOPS.length - 1);
  const from = Math.min(Math.floor(leg), BOAT_STOPS.length - 2);
  return BOAT_STOPS[from].at + (BOAT_STOPS[from + 1].at - BOAT_STOPS[from].at) * ease(leg - from);
};

// unni-boat-sprite.webp: 27 frames of one rowing stroke, then 17 frames of the oar lifting out of the water.
const SPRITE = { cols: 7, rows: 7, stroke: 27, lift: 17 };
const STROKES = 9;

/**
 * Unni rows with the scroll. Sailing on turns the stroke, sailing back lifts the oar and holds it up,
 * and when the scroll rests he lowers it and finishes his stroke.
 */
function useRowing(boat: RefObject<HTMLElement | null>, paused: boolean) {
  const move = useRef<(t: number) => void>(() => {});
  useEffect(() => {
    const el = boat.current;
    if (!el) return;
    const { cols, rows, stroke, lift } = SPRITE;
    const show = (frame: number) => {
      el.style.backgroundPosition = `${(frame % cols) * 100 / (cols - 1)}% ${Math.floor(frame / cols) * 100 / (rows - 1)}%`;
      el.dataset.frame = String(frame);
    };
    show(0);
    if (paused || reducedMotion()) { move.current = () => {}; return; }

    let last: number | null = null;
    let phase = 0;
    let goal = 0;
    let raised = 0;
    let back = false;
    let raf = 0;
    let rest = 0;
    let time = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - time) / 1000);
      time = now;
      if (back && phase > 0) phase = Math.max(0, phase - dt * 90);
      else if (back) raised = Math.min(lift, raised + dt * 24);
      else if (raised > 0) raised = Math.max(0, raised - dt * 40);
      else phase = Math.min(goal, phase + dt * Math.min(60, Math.max(16, (goal - phase) * 5)));
      if (!back && phase >= stroke) { phase -= stroke; goal -= stroke; }
      show(raised > 0 ? stroke + Math.min(lift - 1, Math.floor(raised)) : Math.floor(phase) % stroke);
      const moving = back ? phase > 0 || raised < lift : raised > 0 || phase < goal;
      raf = moving ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (raf) return;
      time = performance.now();
      raf = requestAnimationFrame(tick);
    };
    move.current = (t) => {
      const step = last === null ? 0 : t - last;
      last = t;
      if (Math.abs(step) < 1e-5) return;
      if (step < 0) {
        back = true;
        goal = 0;
      } else {
        back = false;
        goal = Math.min(goal + step * STROKES * stroke, phase + stroke);
      }
      wake();
      window.clearTimeout(rest);
      rest = window.setTimeout(() => {
        goal = back ? 0 : Math.ceil(goal / stroke) * stroke;
        back = false;
        wake();
      }, 900);
    };
    return () => {
      move.current = () => {};
      cancelAnimationFrame(raf);
      window.clearTimeout(rest);
    };
  }, [boat, paused]);
  return move;
}

const stopNumber = (n: number) => String(n + 1).padStart(2, '0');

export function VenuesRoute() {
  const section = useRef<HTMLElement>(null);
  const water = useRef<HTMLDivElement>(null);
  const route = useRef<SVGPathElement>(null);
  const boat = useRef<HTMLDivElement>(null);
  const paused = useMotionPaused();
  const row = useRowing(boat, paused);
  const drawn = useAfterFilm(boat);
  const [current, setCurrent] = useState(0);
  const [docked, setDocked] = useState(true);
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

  const paintRoute = (p: number) => {
    const path = route.current;
    const surface = water.current;
    if (!path || !surface) return;

    const t = sailTo((p - DOCK_HOLD) / VOYAGE);
    row.current(t);
    const { x, y } = path.getPointAtLength(length.current * t);
    surface.style.setProperty('--boat-x', `${x / 10}%`);
    surface.style.setProperty('--boat-y', `${y}%`);
    surface.style.setProperty('--sail', String(t));
    let nearest = 0;
    BOAT_STOPS.forEach(({ at }, i) => {
      if (Math.abs(t - at) < Math.abs(t - BOAT_STOPS[nearest].at)) nearest = i;
    });
    setCurrent(nearest);
    setDocked(Math.abs(t - BOAT_STOPS[nearest].at) < 0.06);
  };
  usePin(section, paintRoute);

  // Keep the floating guide clear of the final stop even at either end of the scroll.
  useEffect(() => {
    const scene = section.current;
    if (!scene || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      scene.classList.toggle('is-sailing', entry.isIntersecting);
    });
    observer.observe(scene);
    return () => observer.disconnect();
  }, []);

  // Invert the pinned timeline so a subsequent wheel or touch gesture continues from this stop.
  const visitStop = (index: number) => {
    const el = section.current;
    if (!el) return;
    const progress = DOCK_HOLD + VOYAGE * index / (BOAT_STOPS.length - 1);
    if (reducedMotion()) return paintRoute(progress);
    const bounds = el.getBoundingClientRect();
    const travel = bounds.height - (el.firstElementChild?.clientHeight ?? window.innerHeight);
    scrollWindowTo(window.scrollY + bounds.top + progress * travel, !paused);
  };

  return (
    <section ref={section} className="ks-pin ks-route" aria-labelledby="ks-route-title">
      <div className="ks-stage">
        <div className="ks-backwaters" aria-hidden="true" />
        <div className="ks-route-head">
          <p className="ks-script">From Poovar to Kovalam</p>
          <h2 id="ks-route-title">Two venues. One coastline.</h2>
          <div className="ks-route-dates">
            <p><span>{EVENT_2027.petTitle} <time>{EVENT_2027.petDates}</time></span><button type="button" onClick={() => visitStop(0)}>{EVENT_2027.petVenue}</button></p>
            <p><span>Biennial meeting <time>{EVENT_2027.mainDates}</time></span><button type="button" onClick={() => visitStop(BOAT_STOPS.length - 1)}>{EVENT_2027.mainVenue}</button></p>
          </div>
          <p className="ks-transfer"><strong>Poovar to UDS · about 18 km by road</strong><br />Allow about 10 minutes for the resort boat crossing.</p>
        </div>

        <div className="ks-water" ref={water}>
          <svg className="ks-route-art" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path d={ROUTE} className="ks-route-ghost" vectorEffect="non-scaling-stroke" />
            <path d={ROUTE} className="ks-route-line" ref={route} pathLength={1} />
          </svg>
          {points.map(({ x, y }, i) => (
            <button key={BOAT_STOPS[i].id} type="button" tabIndex={-1} onClick={() => visitStop(i)}
              className={`ks-buoy ${i <= current ? 'is-reached' : ''}`}
              aria-label={`Sail to ${BOAT_STOPS[i].name}`} style={{ left: `${x}%`, top: `${y}%` }} />
          ))}
          <div className="ks-vessel" aria-hidden="true">
            <div className={`ks-boat ${drawn ? '' : 'is-held'}`} ref={boat} />
          </div>
        </div>
        {/* The same text is in the list below for screen readers, so the moving cards are decorative. */}
        <div className="ks-cards" aria-hidden="true">
          {BOAT_STOPS.map((stop, i) => (
            <div key={stop.id} className={`ks-card ${docked && i === current ? 'is-open' : ''} ${stop.at > 0.5 ? 'is-left' : ''}`}
              style={{ '--stop-x': `${points[i]?.x ?? 50}%`, '--stop-y': points[i]?.y ?? 50 } as CSSProperties}>
              {stop.image && <img src={stop.image} alt="" loading="lazy" style={{ objectPosition: stop.focus }} />}
              <p><strong>{stop.name}</strong><span>{stop.distance}</span>{stop.about}</p>
            </div>
          ))}
        </div>
        <ol className="ks-stops-legend" aria-label="Choose a stop or scroll to sail">
          {BOAT_STOPS.map((stop, i) => (
            <li key={stop.id} className={i === current ? 'is-current' : ''}>
              <button type="button" onClick={() => visitStop(i)} aria-current={i === current ? 'step' : undefined}
                aria-describedby={`ks-about-${stop.id}`}>
                <span>{stopNumber(i)}</span>{stop.name}
                <small aria-hidden="true" className="ks-distance">{stop.distance}</small>
                <small aria-hidden="true" className="ks-distance-short">
                  {stop.distance.replace('Approx. ', '~').split(' km')[0]} km
                </small>
              </button>
              <small id={`ks-about-${stop.id}`} className="ks-stop-about">{stop.distance}. {stop.about}</small>
            </li>
          ))}
        </ol>
        <p className="ks-route-hint" aria-hidden="true">Scroll or select a stop to sail</p>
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

const VENUE_PREVIEWS = [
  { src: '/images/venues/uds-beachfront.jpg', label: 'Beachfront' },
  { src: '/images/venues/uds-lighthouse-hall.jpg', label: 'Light House Hall' },
  { src: '/images/venues/uds-sea-view-room.jpg', label: 'Sea View Room' },
];

export function VenueScene({ onNavigate }: { onNavigate: (view: PageView, query?: string) => void }) {
  const section = useRef<HTMLElement>(null);
  const [info, setInfo] = useState(false);
  usePin(section);

  return (
    <section ref={section} className="ks-pin ks-venue" aria-labelledby="ks-venue-title">
      <div className="ks-stage">
        <div className="vs-night" aria-hidden="true">
          <div className="vs-camera">
            <div className="vs-hotel">
              <img src="/images/hotel-udayasamudra.jpg" alt="" width="1024" height="625" loading="lazy" />
              <div className="vs-lighting" />
              {TERRACE_LIGHTS.map(([x, y, cue]) => (
                <i key={`${x}-${y}`} style={{ left: `${100 * x / 1024}%`, top: `${100 * y / 625}%`, '--cue': cue } as CSSProperties} />
              ))}
              <div className="vs-pool" />
            </div>
          </div>
        </div>
        <div className="venue-marker">
          <button type="button" aria-expanded={info} aria-label="Hotel arrival information" onClick={() => setInfo(!info)}>
            <MapPin size={21} />
          </button>
          {info && <div><strong>Samudra Beach · 5-Star</strong><p>G. V. Raja Road, Kovalam · ~12–15 km from TRV Airport</p>
            <button type="button" onClick={() => onNavigate('venue')}>Explore photos &amp; halls →</button></div>}
        </div>
        <div className="vs-copy tana-shell">
          <p className="ks-script">The conference venue</p>
          <h2 id="ks-venue-title">Hotel Udayasamudra</h2>
          <p className="vs-place">Kovalam, {EVENT_2027.mainCity}</p>
          <p className="vs-dates">{EVENT_2027.mainDates}</p>
          <ul className="vs-facts" aria-label="Hotel highlights">
            <li>5-star beachfront</li>
            <li>200+ rooms &amp; suites</li>
            <li>7 event venues</li>
            <li>12–15 km from TRV</li>
          </ul>
          <div className="vs-previews" aria-label="Hotel Udayasamudra photo previews">
            {VENUE_PREVIEWS.map((shot) => (
              <button key={shot.src} type="button" className="vs-preview-card" onClick={() => onNavigate('venue')}>
                <img src={shot.src} alt="" loading="lazy" />
                <span>{shot.label}</span>
              </button>
            ))}
          </div>
          <div className="vs-actions">
            <button type="button" className="gold-button" onClick={() => onNavigate('venue')}>Explore venue &amp; gallery <ArrowRight size={18} aria-hidden="true" /></button>
            <button type="button" className="vs-pet-link" onClick={() => onNavigate('venue', 'poovar')}>PET venue: Poovar →</button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Sign-off                                                            */
/* ------------------------------------------------------------------ */

export function ClosingMark({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const section = useRef<HTMLElement>(null);
  useInView(section);
  return (
    <section ref={section} className="ks-closing tana-shell" aria-label="See you in Keralam">
      <Kasavu />
      <div className="sunset-water" aria-hidden="true" />
      <svg className="sunset-birds" viewBox="0 0 100 48" aria-hidden="true">
        <path d="M2 29Q12 26 18 35Q21 25 33 22Q24 27 19 39Q11 31 2 29 M48 13Q56 13 60 19Q64 12 73 11Q64 15 60 22Q55 16 48 13 M75 33Q81 33 84 37Q88 31 96 31Q88 33 84 40Q81 36 75 33" />
      </svg>
      <button type="button" aria-label="Open Unni’s guide" aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event('unni-open'))}>
        <img className="farewell-unni" src="/images/mascot/mascot-wave.png" loading="lazy" alt="" />
      </button>
      <p className="ks-script">See you in Keralam</p>
      <p className="ks-closing-mark"><Letters text={EVENT_2027.shortName} /></p>
      <p className="ks-closing-line">10th Biennial Meeting, {EVENT_2027.mainDates}, Kovalam, Keralam</p>
      <p className="ks-closing-hosts">{EVENT_2027.hosts}</p>
      <button type="button" className="gold-button" onClick={() => onNavigate('contact')}>Register Now <ArrowRight size={18} /></button>
      <Kasavu />
    </section>
  );
}
