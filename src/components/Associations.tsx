import { useCallback, useEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react';
import { Pause, Play } from 'lucide-react';
import { shownAssociations, type Association } from '../data/landing';

// Someone who pauses the logos in one place does not want them moving in the other, so both share one switch.
let paused = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const usePaused = () => useSyncExternalStore(subscribe, () => paused, () => false);

/** Not shown under prefers-reduced-motion, where nothing moves. */
function PauseButton() {
  const isPaused = usePaused();
  return (
    <button type="button" className="logo-pause" onClick={() => { paused = !paused; listeners.forEach(listener => listener()); }}>
      {isPaused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
      {isPaused ? 'Play logos' : 'Pause logos'}
    </button>
  );
}

function Logos({ items, copy }: { items: Association[]; copy: boolean }) {
  return (
    <ul className="assoc-group" aria-hidden={copy || undefined} aria-label={copy ? undefined : 'Association logos'}>
      {items.map(({ name, short, logo, width, height }) => (
        <li key={short}>
          <img src={logo} alt={copy ? '' : `${name} (${short})`} width={width} height={height} decoding="async" draggable={false} />
        </li>
      ))}
    </ul>
  );
}

/**
 * The logos as round medallions, riding a gold arc over the hero's beach: a quarter circle from the top-right corner
 * on wide screens, a rising half circle under the text on small ones. The wheel turns one way and each medallion the
 * other, so the logos stay upright. Both are plain CSS transforms, and stop together. Three rounds of the logos fill
 * the wheel, so several are always in view.
 */
export function HeroLogos({ associations }: { associations?: Association[] }) {
  const isPaused = usePaused();
  const items = shownAssociations(associations);
  if (!items.length) return null;
  const wheel = [0, 1, 2].flatMap(round => items.map(item => ({ ...item, round })));
  return (
    <>
      <PauseButton />
      <div className={isPaused ? 'hero-wheel is-paused' : 'hero-wheel'}>
        <ul className="hero-wheel-ring" aria-label="Association emblems">
          {wheel.map(({ name, short, logo, mark, round }, i) => (
            <li key={`${short}-${round}`} style={{ '--turn': `${i * (360 / wheel.length)}deg` } as CSSProperties} aria-hidden={round > 0 || undefined}>
              <span><img className={`is-${short.toLowerCase()}`} src={mark ?? logo} alt={round ? '' : `${name} (${short})`} decoding="async" draggable={false} /></span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

const EASE_MS = 450;

/** Eases the row's speed to a stop or back up, so it never halts with a jolt. */
function useGlideSpeed() {
  const track = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const glideTo = useCallback((target: number) => {
    cancelAnimationFrame(frame.current);
    const glide = track.current?.getAnimations()[0];
    if (!glide) return; // reduced motion: nothing moves
    const from = glide.playbackRate;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / EASE_MS));
      glide.updatePlaybackRate(from + (target - from) * t * (2 - t));
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return { track, glideTo };
}

/** One half of the row must be wider than the window, or its end comes into view. */
const TILES_NEEDED = 6;

function LogoRow({ items }: { items: Association[] }) {
  const { track, glideTo } = useGlideSpeed();
  const isPaused = usePaused();
  const speed = isPaused ? 0 : 1;
  const half = Math.ceil(TILES_NEEDED / items.length);
  useEffect(() => glideTo(speed), [glideTo, speed]);
  return (
    <section className="assoc tana-shell">
      <div className="assoc-window" onPointerEnter={() => glideTo(0)} onPointerLeave={() => glideTo(speed)} onPointerCancel={() => glideTo(speed)}>
        {/* A browser that stops asking for reduced motion starts a new animation, which must also stay paused. */}
        <div className="assoc-track" ref={track} onAnimationStart={() => glideTo(speed)}
          style={{ animationDuration: `${half * items.length * 16 / 6}s` }}>
          {Array.from({ length: half * 2 }, (_, i) => <Logos key={i} items={items} copy={i > 0} />)}
        </div>
      </div>
      <PauseButton />
    </section>
  );
}

/**
 * The logos gliding past in one endless row. The loop is a single CSS transform, so the browser moves it without any
 * script; the copies only fill the seam. It eases to rest under the pointer or with its button, and under
 * prefers-reduced-motion it becomes a plain, wrapped set.
 */
export function Associations({ associations }: { associations?: Association[] }) {
  const items = shownAssociations(associations);
  return items.length ? <LogoRow items={items} /> : null;
}
