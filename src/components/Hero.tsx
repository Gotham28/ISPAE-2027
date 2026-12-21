import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, MapPin, Pause, Play } from 'lucide-react';
import { EVENT_2027 } from '../data/conference';
import { EVENT_MESSAGING, REGISTER_CTA_LABEL } from '../data/landing';
import { LandingIntro } from './LandingIntro';
import type { PageView } from './Header';

const BEACH_VIDEO = '/video/hero-kovalam-shore.mp4';
const BEACH_POSTER = '/video/hero-kovalam-shore-poster.jpg';

/**
 * Full-bleed looping video of the Kovalam shore, bright and unshaded. The clip was cleaned of its
 * watermark and cross-faded end-to-start with FFmpeg so the loop has no seam. Under
 * prefers-reduced-motion it stays paused on its poster frame.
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
  const video = useRef<HTMLVideoElement>(null);
  // `reduced`: the visitor's system asks for less motion, so the video stays on its poster frame and
  // there is nothing to pause. `paused`: the visitor used the pause button (WCAG 2.2.2 Pause, Stop, Hide).
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [paused, setPaused] = useState(false);
  const playing = !reduced && !paused;
  // `running`: what the video element is really doing. It follows the element's own play/pause events and
  // the result of `play()`, so a refused autoplay or a pause from outside the button is reflected in the
  // button's name and icon instead of the button claiming the video plays. Optimistic until the first event.
  const [running, setRunning] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const [intro, setIntro] = useState(() => !introSeen() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [entering, setEntering] = useState(false);
  useEffect(() => { if (intro) markIntroSeen(); }, [intro]);
  const fly = useCallback(() => setEntering(true), []);
  const done = useCallback(() => setIntro(false), []);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(motion.matches);
    motion.addEventListener('change', sync);
    return () => motion.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (playing) void el.play().catch(() => setRunning(false)); // autoplay refused: the poster frame stays
    else el.pause();
  }, [playing]);

  /** One button, two jobs, decided by what the video is doing now (not by what we last asked of it). */
  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) {
      setPaused(false);
      void el.play().catch(() => setRunning(false));
    } else {
      setPaused(true);
      el.pause();
    }
  };

  return (
    <section className={`tana-hero beach-hero ${reduced ? 'is-still' : 'is-arriving'} ${intro ? 'has-intro' : ''} ${entering ? 'is-entering' : ''}`} aria-labelledby="meeting-title">
      {intro && <LandingIntro onFly={fly} onDone={done} />}
      <div className="beach-stage" aria-hidden="true">
        <video
          ref={video}
          className="beach-video"
          src={BEACH_VIDEO}
          poster={BEACH_POSTER}
          autoPlay={playing}
          muted
          loop
          playsInline
          preload="auto"
          onPlaying={() => setRunning(true)}
          onPause={() => setRunning(false)}
        />
      </div>
      <div className="tana-shell">
        <p className="welcome">Welcome to Keralam</p>
        <h1 id="meeting-title">10th ISPAE <span>Biennial Meeting 2027</span></h1>
        <p className="society">{EVENT_2027.societyFull}</p>
        <p className="hero-tagline">{EVENT_MESSAGING.tagline}</p>
        {/* aria-label is not announced on a paragraph, so the theme is plain text that screen readers
            read as written; only the decorative dots between the parts are hidden from them. */}
        <p className="hero-theme">
          {EVENT_MESSAGING.theme.map((part, i) => (
            <Fragment key={part}>
              {i > 0 && <>{' '}<i aria-hidden="true">·</i>{' '}</>}
              <span>{part}</span>
            </Fragment>
          ))}
        </p>
        <div className="meeting-facts">
          <span><CalendarDays />{EVENT_2027.mainDates}</span>
          <span><MapPin />{EVENT_2027.mainVenueFull}</span>
        </div>
        <div className="hero-actions">
          <button className="gold-button" onClick={() => onNavigate('contact')}>
            {REGISTER_CTA_LABEL} <ArrowRight size={18} />
          </button>
          <button className="glass-button" onClick={() => onNavigate('programme')}>View programme</button>
        </div>
        <p className="hosts">{EVENT_2027.hosts}</p>
      </div>
      {!intro && !reduced && (
        <button
          type="button"
          className="video-control"
          aria-label={running ? 'Pause background video' : 'Play background video'}
          onClick={toggle}
        >
          {running ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
        </button>
      )}
    </section>
  );
}
