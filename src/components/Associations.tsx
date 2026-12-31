import { useCallback, useEffect, useRef } from 'react';
import { shownAssociations, type Association } from '../data/landing';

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

/** The same logos, small and still, in one line: in the sky on wide screens, under the text on small ones. */
export function HeroLogos({ associations }: { associations?: Association[] }) {
  const items = shownAssociations(associations);
  if (!items.length) return null;
  return (
    <ul className="hero-logos" aria-label="Association emblems">
      {items.map(({ name, short, logo, mark }) => (
        <li key={short}>
          <img className={`is-${short.toLowerCase()}`} src={mark ?? logo} alt={`${name} (${short})`} decoding="async" draggable={false} />
        </li>
      ))}
    </ul>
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
  const half = Math.ceil(TILES_NEEDED / items.length);
  return (
    <section className="assoc tana-shell">
      <div className="assoc-window" onPointerEnter={() => glideTo(0)} onPointerLeave={() => glideTo(1)} onPointerCancel={() => glideTo(1)}>
        <div className="assoc-track" ref={track}
          style={{ animationDuration: `${half * items.length * 16 / 6}s` }}>
          {Array.from({ length: half * 2 }, (_, i) => <Logos key={i} items={items} copy={i > 0} />)}
        </div>
      </div>
    </section>
  );
}

/**
 * The logos gliding past in one endless row. The loop is a single CSS transform, so the browser moves it without any
 * script; the copies only fill the seam. It eases to rest under the pointer, and under
 * prefers-reduced-motion it becomes a plain, wrapped set.
 */
export function Associations({ associations }: { associations?: Association[] }) {
  const items = shownAssociations(associations);
  return items.length ? <LogoRow items={items} /> : null;
}
