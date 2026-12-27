import { useCallback, useEffect, useRef } from 'react';
import { ASSOCIATIONS } from '../data/landing';

function LogoGroup({ copy = false }: { copy?: boolean }) {
  return (
    <div className="assoc-group" aria-hidden={copy || undefined}>
      {ASSOCIATIONS.map(({ label, members }) => (
        <div className="assoc-set" key={label}>
          <h3>{label}</h3>
          <ul>
            {members.map(({ name, short, logo, width, height }) => (
              <li key={short}>
                <img src={logo} alt={copy ? '' : `${name} (${short})`} width={width} height={height} decoding="async" draggable={false} />
              </li>
            ))}
          </ul>
        </div>
      ))}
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
    <section className="assoc tana-shell" aria-labelledby="assoc-title">
      <h2 id="assoc-title">National and international associations</h2>
      <div className="assoc-window" onPointerEnter={() => glideTo(0)} onPointerLeave={() => glideTo(1)} onPointerCancel={() => glideTo(1)}>
        <div className="assoc-track" ref={track}>
          <LogoGroup />
          <LogoGroup copy />
        </div>
      </div>
    </section>
  );
}
