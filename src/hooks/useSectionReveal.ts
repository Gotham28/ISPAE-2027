import { useEffect } from 'react';

/**
 * Observes [data-reveal] containers and sets data-revealed="true" as they enter
 * the viewport, with an immediate reveal fallback for reduced-motion users and
 * fast scroll jumps so sections never remain permanently hidden.
 */
export function useSectionReveal(triggerKey: string) {
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (targets.length === 0) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const revealAllAboveFold = () => {
      const thresholdY = window.innerHeight * 0.96;
      for (const el of targets) {
        if (el.getAttribute('data-revealed') === 'true') continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= thresholdY) {
          el.setAttribute('data-revealed', 'true');
        }
      }
    };

    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      for (const el of targets) {
        el.setAttribute('data-revealed', 'true');
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-revealed', 'true');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -4% 0px' },
    );

    for (const el of targets) {
      observer.observe(el);
    }

    revealAllAboveFold();
    window.addEventListener('scroll', revealAllAboveFold, { passive: true });
    window.addEventListener('resize', revealAllAboveFold, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', revealAllAboveFold);
      window.removeEventListener('resize', revealAllAboveFold);
    };
  }, [triggerKey]);
}
