import { useCallback, useEffect, useRef, type CSSProperties } from 'react';
import { ASSOCIATIONS } from '../data/landing';

function Logos({ className, copy = false }: { className: string; copy?: boolean }) {
  return (
    <ul className={className} aria-hidden={copy || undefined} aria-label={copy ? undefined : 'Associations'}>
      {ASSOCIATIONS.map(({ name, short, logo, width, height }) => (
        <li key={short}>
          <img src={logo} alt={copy ? '' : `${name} (${short})`} width={width} height={height} decoding="async" draggable={false} />
        </li>
      ))}
    </ul>
  );
}

// Three rounds of the six logos fill the wheel, so several are always in view.
const WHEEL = [0, 1, 2].flatMap((round) => ASSOCIATIONS.map((item) => ({ ...item, round })));

/**
 * The same six logos as round medallions, riding a gold arc over the hero's beach: a quarter circle from the
 * top-right corner on wide screens, a rising half circle under the text on small ones. The wheel turns one way and
 * each medallion the other, so the logos stay upright. Both are plain CSS transforms.
 */
export function HeroLogos() {
  return (
    <div className="hero-wheel">
      <ul className="hero-wheel-ring" aria-label="Associations">
        {WHEEL.map(({ name, short, logo, mark, round }, i) => (
          <li key={`${short}-${round}`} style={{ '--turn': `${i * (360 / WHEEL.length)}deg` } as CSSProperties} aria-hidden={round > 0 || undefined}>
            <span><img className={`is-${short.toLowerCase()}`} src={mark ?? logo} alt={round ? '' : `${name} (${short})`} decoding="async" draggable={false} /></span>
          </li>
        ))}
      </ul>
    </div>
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

/**
 * Six association logos gliding past in one endless row. The loop is a single CSS transform, so the browser moves it
 * without any script; the second copy only fills the seam. It eases to rest under the pointer, and under
 * prefers-reduced-motion it becomes a plain, wrapped set.
 */
export function Associations() {
  const { track, glideTo } = useGlideSpeed();
  return (
    <section className="assoc tana-shell" aria-label="Associations">
      <div className="assoc-window" onPointerEnter={() => glideTo(0)} onPointerLeave={() => glideTo(1)} onPointerCancel={() => glideTo(1)}>
        <div className="assoc-track" ref={track}>
          <Logos className="assoc-group" />
          <Logos className="assoc-group" copy />
        </div>
      </div>
    </section>
  );
}
