import { useEffect, type RefObject } from 'react';
import { useMotionPaused } from './MotionToggle';

/**
 * Scroll-triggered entrances for everything marked `data-fly` inside the root ("up" by default,
 * or "left", "right", "zoom"; stagger with style --d: 1, 2, 3 for 100 ms steps).
 * Elements are only hidden once this script has armed the root, so content is visible without
 * scripting, and nothing is hidden under reduced motion.
 */
export function useFlyIn(root: RefObject<HTMLElement | null>, contentKey?: string) {
  const paused = useMotionPaused();

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      el.classList.remove('fly-armed');
      return;
    }
    el.classList.add('fly-armed');
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      }
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
    el.querySelectorAll('[data-fly]:not(.is-in)').forEach((node) => io.observe(node));
    return () => io.disconnect();
  }, [root, contentKey, paused]); // re-scan when the caller's content or motion state changes
}
