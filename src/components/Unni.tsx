import { useEffect, useId, useRef } from 'react';
import { useMotionPaused } from './MotionToggle';

// Artwork coordinates are in the original transparent 520 × 510 drawing.
// The outer ear and hand pivot around their attachment points.
const source = '/images/mascot/unni-excited-still.webp';
const ear = 'M90 246 Q144 171 198 210 L242 320 Q181 385 96 331Z';
const hand = 'M353 315 L388 260 L444 253 L459 304 L384 357Z';

export function Unni({ mood = 'awake' }: { mood?: 'awake' | 'sleepy' | 'sailing' | 'happy' }) {
  const root = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const paused = useMotionPaused();
  useEffect(() => {
    const node = root.current;
    if (!node || paused || !matchMedia('(pointer: fine)').matches) return;
    let frame = 0;
    const follow = (event: PointerEvent) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const rect = node.getBoundingClientRect();
        const dx = event.clientX - rect.left - rect.width * .58;
        const dy = event.clientY - rect.top - rect.height * .44;
        const distance = Math.max(120, Math.hypot(dx, dy));
        node.style.setProperty('--look-x', 6 * dx / distance + 'px');
        node.style.setProperty('--look-y', 4 * dy / distance + 'px');
      });
    };
    window.addEventListener('pointermove', follow, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', follow);
    };
  }, [paused]);

  if (paused) return <img className="unni-art" src={source} alt="" />;
  return <svg ref={root} className="unni-art" data-mood={mood} viewBox="25 42 442 460" aria-hidden="true">
    <defs>
      <image id={uid} href={source} width="520" height="510" />
      <clipPath id={uid + 'base'}><path clipRule="evenodd" d={'M0 0H520V510H0Z ' + ear + ' ' + hand} /></clipPath>
      <clipPath id={uid + 'ear'}><path d={ear} /></clipPath>
      <clipPath id={uid + 'hand'}><path d={hand} /></clipPath>
    </defs>
    <g className="unni-breathe">
      <use href={'#' + uid} clipPath={`url(#${uid}ear)`} className="unni-ear" />
      <use href={'#' + uid} clipPath={`url(#${uid}hand)`} className="unni-hand" />
      <use href={'#' + uid} clipPath={`url(#${uid}base)`} />
      <path className="unni-lip" d="M298 269 Q319 282 340 280 Q322 296 298 269" fill="#e4c9c1" stroke="#352123" strokeWidth="3" />
      {[[270,241,1],[345,219,.78]].map(([x,y,size],i) =>
        <g key={i} transform={`translate(${x} ${y}) scale(${size}) rotate(-18)`}>
          <path d="M-23 12C-28 -30 26 -30 22 14Q-1 9 -23 12" stroke="#211418" strokeWidth="4" fill="white" />
          <g className="unni-gaze">
            <ellipse cx="3" cy="-1" rx="14" ry="15" fill="#190f13"/>
            <circle cx="-2" cy="-8" r="5" fill="white" />
          </g>
          <g className="unni-lid">
            <ellipse rx="26" ry="23" fill="#e5d1ca" />
            <path d="M-19 6Q0 19 19 6" stroke="#211418" strokeWidth="5" fill="none" strokeLinecap="round" />
          </g>
        </g>)}
    </g>
  </svg>;
}
