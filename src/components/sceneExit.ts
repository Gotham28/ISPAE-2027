import { scrollWindowTo } from '../smoothScroll';

// Leave a little sticky track after the last frame so a fresh gesture
// leaves the scene naturally. Never catch a return from below.
export const EXIT = 0.96;
export function waitForFinalPose(previous: number, next: number, finished: boolean) {
  return !finished && previous < 1 && next > EXIT && next > previous;
}

/** Discard overscroll while a scene finishes, without locking the document.
 * Wheel, keyboard and native touch scrolling all use the same boundary. */
export function sceneExit() {
  let waiting = false;
  let previous = Infinity;
  const wheel = (event: WheelEvent) => {
    if (event.deltaY > 0 && !event.ctrlKey && !document.querySelector('dialog[open]')) event.preventDefault();
  };
  const release = () => {
    waiting = false;
    window.removeEventListener('wheel', wheel, true);
  };
  const read = (top: number, travel: number, finished: boolean) => {
    const next = -top / travel;
    if (waitForFinalPose(previous, next, finished)) {
      if (!waiting) {
        waiting = true;
        window.addEventListener('wheel', wheel, { capture: true, passive: false });
      }
      const limit = Math.floor(window.scrollY + top + EXIT * travel);
      scrollWindowTo(limit, false);
      // A native fling can continue after Lenis has reset its target.
      if (window.scrollY > limit) window.scrollTo({ top: limit, behavior: 'instant' });
      previous = EXIT;
    } else {
      previous = next;
      if (waiting && (finished || next < EXIT - 0.002)) release();
    }
    return previous;
  };
  return { read, release, get waiting() { return waiting; } };
}
