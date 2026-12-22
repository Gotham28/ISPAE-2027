import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, MapPin, Pause, Play } from 'lucide-react';
import { EVENT_2027 } from '../data/conference';
import { EVENT_MESSAGING, REGISTER_CTA_LABEL } from '../data/landing';
import { useMotionPaused } from './MotionToggle';
import { MascotReveal, unniFilmSeen } from './MascotSwing';
import type { PageView } from './Header';

const BEACH_VIDEO = '/video/hero-kovalam-noon.mp4';
const BEACH_POSTER = '/video/hero-kovalam-noon-poster.jpg';

/**
 * Full-bleed looping video of an empty Kovalam beach at noon behind the title, made in Google Flow.
 * It is cropped and cross-faded end-to-start with FFmpeg so the loop has no seam. Under
 * prefers-reduced-motion it stays paused on its poster frame.
 *
 * When someone opens the site, the Meet Unni film (MascotReveal) plays before everything, once per visit,
 * then fades straight into this beach, whose lines rise in one after another.
 */
export function Hero({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useMotionPaused();
  const paused = useRef(false);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);
  // 'playing' covers the page; 'leaving' is the fade, with the hero already in place.
  const [film, setFilm] = useState<'playing' | 'leaving' | 'done'>(() => (unniFilmSeen() || reduced ? 'done' : 'playing'));
  const filmOn = film === 'playing' && !reduced;
  const filmLeaving = useCallback(() => setFilm('leaving'), []);
  const filmDone = useCallback(() => setFilm('done'), []);

  useEffect(() => {
    const el = video.current;
    if (!el || failed || reduced || filmOn) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || paused.current) el.pause();
      else void el.play().catch(() => setRunning(false));
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.pause();
    };
  }, [failed, reduced, filmOn]);

  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (!el.paused) {
      el.pause();
      paused.current = true;
    } else {
      // Call play in the click handler for browsers that block autoplay.
      paused.current = false;
      void el.play().catch(() => setRunning(false));
    }
  };

  return (
    <section className={`tana-hero beach-hero ${reduced ? 'is-still' : 'is-arriving'} ${filmOn ? 'has-intro' : ''}`} aria-labelledby="meeting-title">
      {film !== 'done' && !reduced && <MascotReveal onLeave={filmLeaving} onDone={filmDone} />}
      <div className="beach-stage" aria-hidden="true">
        {failed || reduced ? <img className="beach-video" src={BEACH_POSTER} alt="" /> : <video
          ref={video}
          className="beach-video"
          src={BEACH_VIDEO}
          poster={BEACH_POSTER}
          onError={() => setFailed(true)}
          muted
          loop
          playsInline
          preload={filmOn ? 'none' : 'auto'}
          onPlaying={() => setRunning(true)}
          onPause={() => setRunning(false)}
        />}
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
      {!filmOn && !reduced && !failed && (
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
