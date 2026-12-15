import { Fragment, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { ArrowRight } from 'lucide-react';
import { EVENT_2027, KERALA_DESTINATIONS } from '../data/conference';
import type { PageView } from './Header';

/**
 * The scroll story that follows the hero and the mascot film, modelled on the team's motion concept:
 *   VenuesRoute   the mascot sails from Poovar to Kovalam, drawing the coastal route
 *   ExploreDeck   six places slide sideways while the page scrolls down
 *   MonsoonToArt  rain under Kerala eaves, a pookalam blooms, kasavu stripes sweep in
 *   CultureArt    Kathakali on maroon, lamps flickering
 *   VenueArch     circular wipe onto Hotel Udayasamudra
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
/** Poovar to Kovalam, as given for the Poovar entry in KERALA_DESTINATIONS. */
const ROUTE_KM = 18;

const tallQuery = '(max-aspect-ratio: 23 / 20)';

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

  usePin(section, (p) => {
    const path = route.current;
    if (!path) return;
    const t = ease(clamp((p - 0.14) / 0.66));
    const length = path.getTotalLength();
    const at = path.getPointAtLength(length * t);
    const ahead = path.getPointAtLength(Math.min(length, length * t + 4));
    const tilt = Math.atan2(ahead.y - at.y, ahead.x - at.x) * (180 / Math.PI);
    boat.current?.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) rotate(${(tilt * 0.35).toFixed(1)})`);
    reveal.current?.setAttribute('stroke-dashoffset', (1 - t).toFixed(4));
    if (chip.current) chip.current.textContent = `About ${Math.round(t * ROUTE_KM)} km along the coast`;
    const mid = path.getPointAtLength(length * Math.max(0.12, t * 0.55));
    chipGroup.current?.setAttribute('transform', `translate(${mid.x.toFixed(1)} ${(mid.y - 92).toFixed(1)})`);
  });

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
          viewBox={tall ? '170 320 1360 580' : '0 0 1600 900'}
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

          <g ref={chipGroup} className="ks-chip" transform="translate(420 560)">
            <g className="ks-chip-body">
              <rect x="-150" y="-22" width="300" height="44" rx="22" />
              <text ref={chip} textAnchor="middle" dominantBaseline="central">About 0 km along the coast</text>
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
          About {ROUTE_KM} km apart along the coast.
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
/* From monsoon skies to living artistry                               */
/* ------------------------------------------------------------------ */

function Pookalam() {
  const ring = (count: number, radius: number, d: string, cls: string, offset = 0) =>
    Array.from({ length: count }, (_, i) => (
      <path key={i} d={d} className={cls} transform={`rotate(${(360 / count) * i + offset}) translate(0 ${-radius})`} />
    ));
  return (
    <svg className="ks-pookalam" viewBox="-300 -300 600 600" aria-hidden="true" focusable="false">
      <g className="ks-ring" style={{ '--r': 6 } as CSSProperties}>{ring(28, 250, 'M0-30C18-14 18 12 0 22-18 12-18-14 0-30Z', 'ks-pk-outline')}</g>
      <g className="ks-ring" style={{ '--r': 5 } as CSSProperties}>{ring(20, 205, 'M0-34C16-12 14 14 0 26-14 14-16-12 0-34Z', 'ks-pk-orange', 9)}</g>
      <g className="ks-ring" style={{ '--r': 4 } as CSSProperties}>{ring(20, 160, 'M0-26L22 0 0 26-22 0Z', 'ks-pk-gold')}</g>
      <g className="ks-ring" style={{ '--r': 3 } as CSSProperties}>{ring(16, 118, 'M0-22C12-8 12 10 0 20-12 10-12-8 0-22Z', 'ks-pk-green', 11)}</g>
      <g className="ks-ring" style={{ '--r': 2 } as CSSProperties}>{ring(12, 78, 'M0-16L14 0 0 16-14 0Z', 'ks-pk-cream')}</g>
      <g className="ks-ring" style={{ '--r': 1 } as CSSProperties}>{ring(10, 46, 'M0-18C10-6 10 8 0 16-10 8-10-6 0-18Z', 'ks-pk-red', 18)}</g>
      <g className="ks-ring" style={{ '--r': 0 } as CSSProperties}>
        <circle r="24" className="ks-pk-red" />
        <circle r="14" className="ks-pk-cream" />
        <circle r="7" className="ks-pk-red" />
      </g>
    </svg>
  );
}

export function MonsoonToArt() {
  const section = useRef<HTMLElement>(null);
  usePin(section);
  return (
    <section ref={section} className="ks-pin ks-monsoon" aria-label="From monsoon skies to living artistry">
      <div className="ks-stage">
        <div className="ks-mist" />
        <div className="ks-rain" />
        <div className="ks-floor">
          {[12, 30, 52, 70, 88].map((x, i) => <i key={x} style={{ left: `${x}%`, animationDelay: `${i * -0.7}s` }} />)}
        </div>
        <svg className="ks-bird" viewBox="0 0 40 16" aria-hidden="true" focusable="false"><path d="M2 10q9-10 18 0q9-10 18 0" /></svg>
        <svg className="ks-eaves" viewBox="0 0 1600 140" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d="M0 0h430L310 70H0z" className="ks-roof" />
          <path d="M1600 0h-430l120 70h310z" className="ks-roof" />
          <path d="M0 70h310v10H0zM1290 70h310v10h-310z" className="ks-roof-edge" />
          {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${18 + i * 30} 80v18M${1310 + i * 30} 80v18`} className="ks-rafter" />)}
        </svg>
        <div className="ks-monsoon-copy">
          <p className="ks-script">From monsoon skies</p>
          <h2>To living artistry</h2>
        </div>
        <Pookalam />
        <div className="ks-stripes" aria-hidden="true">
          {['maroon', 'gold', 'cream', 'green', 'gold', 'maroon'].map((tone, i) => (
            <i key={i} className={`ks-stripe ks-${tone}`} style={{ '--s': i } as CSSProperties} />
          ))}
          <svg className="ks-sunburst" viewBox="-100 -100 200 200" focusable="false">
            {Array.from({ length: 16 }, (_, i) => <path key={i} d="M-4-62L0-96 4-62Z" transform={`rotate(${i * 22.5})`} className="ks-ray" />)}
            <circle r="56" className="ks-sb-maroon" />
            <circle r="38" className="ks-sb-gold" />
            <circle r="26" className="ks-sb-maroon" />
            <circle r="12" className="ks-sb-gold" />
          </svg>
        </div>
        <div className="ks-to-maroon" />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Culture & Art                                                       */
/* ------------------------------------------------------------------ */

function Lamp() {
  return (
    <svg className="ks-lamp" viewBox="0 0 120 220" aria-hidden="true" focusable="false">
      <g className="ks-flames">
        {[30, 45, 60, 75, 90].map((x, i) => (
          <path key={x} d={`M${x} 34c-6-8-2-18 0-24 2 6 6 16 0 24z`} className="ks-flame" style={{ animationDelay: `${i * -0.37}s` }} />
        ))}
      </g>
      <path d="M18 40h84c-6 18-22 26-42 26S24 58 18 40z" className="ks-brass" />
      <path d="M56 66h8v96h-8z" className="ks-brass" />
      <path d="M40 92h40l-6 10H46z" className="ks-brass" />
      <path d="M30 196c6-26 20-36 30-36s24 10 30 36z" className="ks-brass" />
      <rect x="22" y="196" width="76" height="8" rx="4" className="ks-brass" />
    </svg>
  );
}

export function CultureArt() {
  const section = useRef<HTMLElement>(null);
  useInView(section);
  return (
    <section ref={section} className="ks-culture" aria-labelledby="ks-culture-title">
      <div className="ks-frame" aria-hidden="true" />
      <div className="ks-sparks" aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} style={{ left: `${8 + ((i * 37) % 60)}%`, animationDelay: `${(i * -0.9).toFixed(1)}s`, animationDuration: `${6 + (i % 5)}s` }} />
        ))}
      </div>
      <div className="tana-shell ks-culture-grid">
        <div className="ks-culture-copy">
          <p className="ks-script">Culture &amp; Art</p>
          <h2 id="ks-culture-title"><Letters text="Kathakali, Keralam’s classical dance-drama" /></h2>
          <p className="ks-culture-sub">Painted faces, drums and storytelling: one of the arts you can see around Thiruvananthapuram.</p>
          <div className="ks-lamps"><Lamp /><Lamp /></div>
        </div>
        <img className="ks-kathakali" src={EVENT_2027.kathakaliPath} alt="A Kathakali performer in full costume and green pacha make-up" loading="lazy" />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* The conference venue                                                */
/* ------------------------------------------------------------------ */

/** From the travel notes in landing.ts: the airport is about 15 km from Kovalam. */
const AIRPORT_KM = 15;

export function VenueArch({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const section = useRef<HTMLElement>(null);
  const km = useRef<HTMLElement>(null);
  usePin(section, (p) => {
    if (km.current) km.current.textContent = String(Math.round(ease(clamp((p - 0.42) / 0.22)) * AIRPORT_KM));
  });
  return (
    <section ref={section} className="ks-pin ks-venue" aria-labelledby="ks-venue-title">
      <div className="ks-stage">
        <div className="ks-venue-wipe">
          <div className="tana-shell ks-venue-grid">
            <div className="ks-venue-copy">
              <Kasavu />
              <p className="ks-script">The conference venue</p>
              <h2 id="ks-venue-title">Hotel Udayasamudra, Kovalam</h2>
              <ul>
                <li style={{ '--i': 0 } as CSSProperties}>{EVENT_2027.mainDates}, main congress</li>
                <li style={{ '--i': 1 } as CSSProperties}>Samudra Beach, Kovalam, Thiruvananthapuram</li>
                <li style={{ '--i': 2 } as CSSProperties}>About <b ref={km}>{AIRPORT_KM}</b> km from Thiruvananthapuram International Airport (TRV)</li>
              </ul>
              <div className="ks-venue-actions">
                <button type="button" className="gold-button" onClick={() => onNavigate('contact')}>Register now <ArrowRight size={18} aria-hidden="true" /></button>
                <button type="button" className="ks-ghost-button" onClick={() => onNavigate('venue')}>Plan your visit</button>
                <img className="ks-namaste" src="/images/mascot/mascot-namaste.png" alt="" aria-hidden="true" />
              </div>
            </div>
            <div className="ks-arch">
              <img src="/images/hotel-udayasamudra.jpg" alt="Hotel Udayasamudra in Kovalam, lit up in the evening beside its pool" loading="lazy" />
            </div>
          </div>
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
