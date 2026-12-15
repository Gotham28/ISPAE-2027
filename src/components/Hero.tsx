import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import { EVENT_2027 } from '../data/conference';
import { LandingIntro } from './LandingIntro';
import type { PageView } from './Header';

const BEACH_IMAGE = '/images/hero/kovalam-beach.jpg';

/**
 * Full-bleed Kovalam beach photograph. Only the sea is animated: an SVG ripple
 * (displacement filter) plus a slow surge toward the shore, clipped to the water.
 * Motion stops under prefers-reduced-motion.
 *
 * On a fresh page load the landing screen (LandingIntro) sits over the hero; the first scroll flies
 * through its letters into this section, whose lines then rise in one after another.
 */
const INTRO_KEY = 'ispae-intro-seen';
/** The landing screen plays once per visit: remembered for the tab, across page changes and reloads. */
function introSeen() {
  try { return sessionStorage.getItem(INTRO_KEY) === '1'; } catch { return false; }
}
function markIntroSeen() {
  try { sessionStorage.setItem(INTRO_KEY, '1'); } catch { /* storage blocked: the in-memory state still holds */ }
}

export function Hero({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const waves = useRef<SVGSVGElement>(null);
  const [playing, setPlaying] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const [intro, setIntro] = useState(() => !introSeen() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [entering, setEntering] = useState(false);
  useEffect(() => { if (intro) markIntroSeen(); }, [intro]);
  const fly = useCallback(() => setEntering(true), []);
  const done = useCallback(() => setIntro(false), []);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { if (motion.matches) setPlaying(false); };
    motion.addEventListener('change', sync);
    return () => motion.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const svg = waves.current;
    if (!svg) return;
    if (playing) svg.unpauseAnimations();
    else svg.pauseAnimations();
  }, [playing]);

  return (
    <section className={`tana-hero beach-hero ${playing ? 'is-arriving' : 'is-still'} ${intro ? 'has-intro' : ''} ${entering ? 'is-entering' : ''}`} aria-labelledby="meeting-title">
      {intro && <LandingIntro onFly={fly} onDone={done} />}
      <div className="beach-stage" aria-hidden="true">
        <div className="beach-frame">
          <img className="beach-base" src={BEACH_IMAGE} alt="" fetchPriority="high" />
          <div className="beach-water">
            <img src={BEACH_IMAGE} alt="" />
          </div>
        </div>
        <svg ref={waves} className="beach-filter" width="0" height="0" focusable="false">
          <filter id="beach-ripple" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.004 0.045" numOctaves="2" seed="7" result="noise">
              <animate
                attributeName="baseFrequency"
                dur="9s"
                values="0.004 0.045;0.0055 0.052;0.004 0.045"
                repeatCount="indefinite"
              />
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="10" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      </div>
      <div className="tana-shell">
        <p className="welcome">Welcome to Keralam</p>
        <h1 id="meeting-title">10th ISPAE <span>Biennial Meeting 2027</span></h1>
        <p className="society">{EVENT_2027.societyFull}</p>
        <div className="meeting-facts">
          <span><CalendarDays />{EVENT_2027.mainDates}</span>
          <span><MapPin />{EVENT_2027.mainVenue}</span>
        </div>
        <div className="hero-actions">
          <button className="gold-button" onClick={() => onNavigate('contact')}>
            Register now <ArrowRight size={18} />
          </button>
          <button className="glass-button" onClick={() => onNavigate('programme')}>View programme</button>
        </div>
        <p className="hosts">{EVENT_2027.hosts}</p>
      </div>
      <img className="hero-mascot" src="/images/mascot/mascot-wave.png" alt="" aria-hidden="true" />
    </section>
  );
}
