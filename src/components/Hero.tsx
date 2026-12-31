import { Fragment, useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import { EVENT_2027 } from '../data/conference';
import { EVENT_MESSAGING, REGISTER_CTA_LABEL } from '../data/landing';
import { HeroLogos } from './Associations';
import { LandingIntro } from './LandingIntro';
import { useMotionPaused } from './MotionToggle';
import { letFilmPass, MascotReveal, unniFilmSeen, useFilmIsIn } from './MascotSwing';
import type { PageView } from './Header';

const BEACH_VIDEO = '/video/hero-kovalam-noon-steady.mp4?2';
const BEACH_POSTER = '/video/hero-kovalam-noon-poster.jpg';

/**
 * Full-bleed looping video of an empty Kovalam beach at noon behind the title, made in Google Flow.
 * It is cropped and cross-faded end-to-start with FFmpeg so the loop has no seam. Under
 * prefers-reduced-motion it stays paused on its poster frame.
 *
 * On a fresh visit the landing screen (LandingIntro) sits over the hero; the first scroll flies through its
 * letters into this beach, whose lines rise in one after another. The next scroll down plays the Meet Unni
 * film (MascotReveal), which grows out of this same beach and ends in the countdown below. Until the film
 * has arrived the page scrolls as usual, and the film waits for the next scroll down from here.
 */
const INTRO_KEY = 'ispae-intro-seen';
/** The landing screen shows once per visit: remembered for the tab, across page changes and reloads. */
function introSeen() {
  try { return sessionStorage.getItem(INTRO_KEY) === '1'; } catch { return false; }
}
function markIntroSeen() {
  try { sessionStorage.setItem(INTRO_KEY, '1'); } catch { /* storage blocked: the in-memory state still holds */ }
}

const SETTLE_MS = 700; // after the landing screen, so its own scroll gesture does not also start the film
const GESTURE_GAP_MS = 200;
const DOWN_KEYS = ['ArrowDown', 'PageDown', ' ', 'End'];

/**
 * Once the film is ready, calls onLeave when the visitor scrolls down with the hero's buttons already in view, and
 * holds the page there. Before that it never holds the page.
 */
function useLeavingHero(hero: RefObject<HTMLElement | null>, active: boolean, ready: RefObject<boolean>, onLeave: () => void) {
  useEffect(() => {
    if (!active) return;
    const since = performance.now();
    let lastWheel = 0;
    let lastTab = 0;
    let lastY = window.scrollY;
    let touchY = 0;
    const atEnd = () => {
      if (!ready.current || document.documentElement.classList.contains('unni-is-out')) return false; // or he is giving his tour
      const buttons = hero.current?.querySelector('.hero-actions')?.getBoundingClientRect();
      return !!buttons && buttons.bottom <= window.innerHeight && hero.current!.getBoundingClientRect().bottom > window.innerHeight * 0.35;
    };
    const elsewhere = (e: Event) => e.target instanceof Element && !!e.target.closest('dialog, input, textarea, select');
    const settled = () => performance.now() - since > SETTLE_MS;
    const hold = (e: Event) => {
      if (e.cancelable) e.preventDefault();
      e.stopImmediatePropagation();
    };
    const wheel = (e: WheelEvent) => {
      if (e.deltaY <= 0 || e.ctrlKey || elsewhere(e) || !atEnd()) return;
      const now = performance.now();
      const fresh = now - lastWheel > GESTURE_GAP_MS || now - since > 2500;
      lastWheel = now;
      hold(e);
      if (settled() && fresh) onLeave();
    };
    const touchStart = (e: TouchEvent) => { touchY = e.touches[0]?.clientY ?? 0; };
    const touchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1 || touchY - e.touches[0].clientY < 8 || elsewhere(e) || !atEnd()) return;
      hold(e);
      if (settled()) onLeave();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Tab') lastTab = performance.now();
      if (!DOWN_KEYS.includes(e.key) || e.defaultPrevented || elsewhere(e) || !atEnd()) return;
      if (e.key === ' ' && (e.shiftKey || (e.target instanceof Element && e.target.closest('button, a')))) return;
      hold(e);
      if (settled()) onLeave();
    };
    // Scroll bar, touch momentum, and heroes taller than the screen.
    const scroll = () => {
      const y = window.scrollY;
      const down = y > lastY + 1;
      lastY = y;
      if (!ready.current && hero.current && hero.current.getBoundingClientRect().bottom <= window.innerHeight * 0.35) letFilmPass();
      if (down && settled() && atEnd() && performance.now() - lastTab > 800) onLeave();
    };
    const held = { capture: true, passive: false };
    window.addEventListener('wheel', wheel, held);
    window.addEventListener('touchstart', touchStart, { passive: true });
    window.addEventListener('touchmove', touchMove, held);
    window.addEventListener('keydown', key, true);
    window.addEventListener('scroll', scroll, { passive: true });
    return () => {
      window.removeEventListener('wheel', wheel, true);
      window.removeEventListener('touchstart', touchStart);
      window.removeEventListener('touchmove', touchMove, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('scroll', scroll);
    };
  }, [hero, active, ready, onLeave]);
}

export function Hero({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useMotionPaused();
  const [failed, setFailed] = useState(false);
  const section = useRef<HTMLElement>(null);
  const [intro, setIntro] = useState(() => !introSeen() && !reduced);
  const [entering, setEntering] = useState(false);
  const introOn = intro && !reduced;
  useEffect(() => { if (introOn) markIntroSeen(); }, [introOn]);
  const fly = useCallback(() => setEntering(true), []);
  const landed = useCallback(() => setIntro(false), []);

  // 'waiting' only loads the film. It goes first: the beach stays on its still picture until the film is in.
  const [film, setFilm] = useState<'waiting' | 'playing' | 'done'>(() => (unniFilmSeen() ? 'done' : 'waiting'));
  const moving = useFilmIsIn();
  const filmReady = useRef(false);
  const filmArrived = useCallback(() => { filmReady.current = true; }, []);
  const playFilm = useCallback(() => setFilm('playing'), []);
  const filmDone = useCallback(() => setFilm('done'), []);
  useLeavingHero(section, !introOn && !reduced && film === 'waiting', filmReady, playFilm);

  useEffect(() => {
    const el = video.current;
    if (!el || failed || reduced || !moving) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) el.pause();
      else void el.play().catch(() => undefined);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.pause();
    };
  }, [failed, reduced, moving]);

  return (
    <section ref={section} className={`tana-hero beach-hero ${reduced ? 'is-still' : 'is-arriving'} ${introOn ? 'has-intro' : ''} ${entering ? 'is-entering' : ''}`} aria-labelledby="meeting-title">
      {introOn && <LandingIntro onFly={fly} onDone={landed} />}
      {!reduced && film !== 'done' && (
        <MascotReveal fromHero open={film === 'playing'} onReady={filmArrived} onDone={filmDone} />
      )}
      <div className="beach-stage" aria-hidden="true">
        {failed || reduced ? <img className="beach-video" src={BEACH_POSTER} alt="" /> : <video
          ref={video}
          className="beach-video"
          src={moving ? BEACH_VIDEO : undefined}
          poster={BEACH_POSTER}
          onError={() => setFailed(true)}
          muted
          loop
          playsInline
          preload="auto"
        />}
      </div>
      <div className="tana-shell">
        <p className="welcome">Welcome to Keralam</p>
        <p className="hero-edition">10th</p>
        <h1 id="meeting-title">ISPAE Biennial <span>Meeting - 2027</span></h1>
        <p className="society">{EVENT_2027.societyFull}</p>
        <p className="hero-tagline">{EVENT_MESSAGING.tagline.map((part) => <Fragment key={part}><span>{part}</span>{' '}</Fragment>)}</p>
        <p className="hero-theme">{EVENT_MESSAGING.theme}</p>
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
        <HeroLogos />
      </div>
    </section>
  );
}
