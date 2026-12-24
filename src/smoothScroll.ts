import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

/**
 * Site-wide smooth scrolling. A mouse wheel moves the page in ~100 px steps; Lenis turns each step
 * into a glide, so scroll-driven scenes (the elephant film, the pinned Kerala scenes) read one
 * continuous position every animation frame instead of chasing jumps.
 *
 * Touch keeps the device's own momentum scrolling, which is already smooth. Under reduced motion
 * Lenis never starts and the page scrolls natively.
 */
let lenis: Lenis | null = null;
let intro: MutationObserver | null = null;

export function startSmoothScroll() {
  if (lenis || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  lenis = new Lenis({
    lerp: 0.1,            // each frame closes 10% of the gap: soft, but no felt lag
    wheelMultiplier: 0.9,
    smoothWheel: true,
    syncTouch: false,
    allowNestedScroll: true, // menus, dialogs and wide tables keep their own scrolling
    autoRaf: true,
  });

  // The landing screen locks scrolling with a class on <html>; pause the glide while it is there.
  const root = document.documentElement;
  const sync = () => {
    if (root.classList.contains('intro-lock')) lenis?.stop();
    else lenis?.start();
  };
  intro = new MutationObserver(sync);
  intro.observe(root, { attributes: true, attributeFilter: ['class'] });
  sync();
}

/**
 * Hand scrolling back to the browser while a page runs its own scroll control, and return the way to
 * undo it. Lenis is removed, not stopped: a stopped Lenis blocks the wheel for the whole page.
 */
export function pauseSmoothScroll() {
  intro?.disconnect();
  lenis?.destroy();
  lenis = null;
  // Also when Lenis was off: reduced motion may be turned off before the visitor leaves.
  return startSmoothScroll;
}

/** Scroll the window, through Lenis when it is running so the two never disagree. */
export function scrollWindowTo(top: number, smooth: boolean) {
  if (lenis) lenis.scrollTo(top, { immediate: !smooth, force: true });
  else window.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
}
