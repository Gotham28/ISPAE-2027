import { useLayoutEffect } from 'react';
import { useMotionPaused } from '../components/MotionToggle';

export function useSectionReveal(view: string) {
  const paused = useMotionPaused();

  useLayoutEffect(() => {
    if (paused || !window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    // Start just outside the viewport. Never fade out content already in view.
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.removeAttribute('data-pending-reveal');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '64px 0px' });

    const sections = document.querySelectorAll('[data-reveal], .meeting-intro, .view-enter .tana-section');
    for (const section of sections) {
      if (section.getBoundingClientRect().top < window.innerHeight) continue;
      section.setAttribute('data-pending-reveal', '');
      observer.observe(section);
    }

    return () => {
      observer.disconnect();
      for (const section of sections) section.removeAttribute('data-pending-reveal');
    };
  }, [view, paused]);
}
