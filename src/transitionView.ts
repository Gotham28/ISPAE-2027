import { flushSync } from 'react-dom';

/** Capture both the old scroll position and the fully committed new view. */
export function transitionView(update: () => void) {
  if (document.documentElement.classList.contains('site-motion-paused') || !document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
    return;
  }

  document.startViewTransition(() => {
    flushSync(update);
  });
}
