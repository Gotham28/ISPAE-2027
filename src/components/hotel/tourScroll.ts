import { HOTEL_STOPS } from '../../data/hotel';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const glide = (t: number) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const pageTop = (el: Element) => el.getBoundingClientRect().top + window.scrollY;

interface Move { next: number; t: number }

/**
 * One scroll, one stop: the opening film, seven stops, then the halls. A wheel turn, swipe or arrow key
 * moves exactly one stop; below the tour the page scrolls normally.
 */
export function controlTourScroll(flight: HTMLElement, after: HTMLElement, signal: AbortSignal) {
  let moving: Move | null = null;
  let frame = 0;
  let idle = 0;

  const span = () => flight.offsetHeight - window.innerHeight;
  const stopTop = (n: number) => pageTop(flight) + span() * HOTEL_STOPS[n].rest;
  const stations = () => [0, ...HOTEL_STOPS.map((_, n) => stopTop(n)), pageTop(after)];
  const inside = () => window.scrollY < pageTop(after) - 2;
  const atEnd = () => window.scrollY < pageTop(after) + 3;

  function travel(y: number, ms: number) {
    const from = window.scrollY;
    const t0 = performance.now();
    if (Math.abs(y - from) < 2) return;
    const move: Move = { next: 0, t: 0 };
    moving = move;
    const step = (now: number) => {
      if (moving !== move || signal.aborted) return;
      move.t = clamp((now - t0) / ms);
      window.scrollTo({ top: from + (y - from) * glide(move.t), behavior: 'instant' });
      if (move.t < 1) { frame = requestAnimationFrame(step); return; }
      moving = null;
      if (move.next) turn(move.next);
    };
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(step);
  }

  function turn(dir: number) {
    const all = stations();
    const y = window.scrollY;
    const i = dir > 0 ? all.findIndex(v => v > y + 3) : all.reduce((found, v, n) => (v < y - 3 ? n : found), -1);
    if (i < 0) return;
    const short = i === 0 || i === all.length - 1 || (i === 1 && dir > 0);
    travel(all[i], short ? 1200 : 2000);
  }

  // A visitor who has pinched to zoom in needs every gesture to look around the enlarged page.
  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

  // Menus, the guide and other dialogs keep their own scrolling and keys.
  const elsewhere = (event: Event) => zoomed() || !!document.querySelector('dialog[open]')
    || (event.target instanceof Element && !!event.target.closest('input, textarea, select, [contenteditable]'));

  let lastWheel = 0;
  let lastTurn = 0;
  window.addEventListener('wheel', event => {
    if (event.ctrlKey || elsewhere(event)) return;
    const now = performance.now();
    const d = event.deltaY * (event.deltaMode === 1 ? 30 : event.deltaMode === 2 ? 600 : 1);
    const fresh = now - lastWheel > 160;
    const dir = Math.sign(d);
    lastWheel = now;
    if (moving) {
      event.preventDefault();
      lastTurn = now;
      if (fresh && moving.t > .3 && dir) moving.next = dir;
      return;
    }
    // Leftover glide from a trackpad must not start another move
    if (!fresh && now - lastTurn < 900 && Math.abs(d) < 40) { event.preventDefault(); return; }
    if (!inside() && !(dir < 0 && atEnd())) return;
    if (dir < 0 && window.scrollY <= 0) return;
    event.preventDefault();
    if (Math.abs(d) < 3) return;
    lastTurn = now;
    turn(dir);
  }, { passive: false, signal });

  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || elsewhere(event)) return;
    const { key } = event;
    const dir = key === 'ArrowDown' || key === 'PageDown' || (key === ' ' && !event.shiftKey) ? 1
      : key === 'ArrowUp' || key === 'PageUp' || (key === ' ' && event.shiftKey) ? -1 : 0;
    if (!dir || (key === ' ' && event.target instanceof Element && event.target.closest('button, a, summary'))) return;
    if (!moving && !inside() && !(dir < 0 && atEnd())) return;
    if (!moving && dir < 0 && window.scrollY <= 0) return;
    event.preventDefault();
    if (!moving) turn(dir);
    else if (!event.repeat && moving.t > .3) moving.next = dir;
  }, { signal });

  let touch: number | null = null;
  // At the top of the halls a swipe back belongs to the tour, but a swipe on belongs to the page.
  let undecided = false;
  window.addEventListener('touchstart', event => {
    undecided = !moving && !inside() && atEnd();
    touch = event.touches.length === 1 && !elsewhere(event) && (moving || inside() || undecided) ? event.touches[0].clientY : null;
  }, { passive: true, signal });
  window.addEventListener('touchmove', event => {
    if (touch === null) return;
    if (undecided) {
      undecided = false;
      if (event.touches[0].clientY <= touch) { touch = null; return; }
    }
    if (event.cancelable) event.preventDefault();
  }, { passive: false, signal });
  window.addEventListener('touchend', event => {
    if (touch === null) return;
    const d = touch - event.changedTouches[0].clientY;
    touch = null;
    if (Math.abs(d) <= 36) return;
    if (moving) moving.next = Math.sign(d);
    else turn(Math.sign(d));
  }, { passive: true, signal });
  window.addEventListener('touchcancel', () => { touch = null; }, { passive: true, signal });

  // Anything that stops between two stops (scrollbar, a glide back up from below) settles on the nearest one
  window.addEventListener('scroll', () => {
    clearTimeout(idle);
    idle = window.setTimeout(() => {
      if (moving || touch !== null || zoomed() || !inside() || window.scrollY <= 0) return;
      const y = window.scrollY;
      const to = stations().reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));
      if (Math.abs(to - y) > 3) travel(to, 900);
    }, 260);
  }, { passive: true, signal });

  signal.addEventListener('abort', () => { clearTimeout(idle); cancelAnimationFrame(frame); moving = null; });

  return {
    isMoving: () => moving !== null,
    progress: () => clamp((window.scrollY - pageTop(flight)) / span()),
    toStop: (n: number) => {
      const y = stopTop(n);
      travel(y, Math.min(3600, 1500 + Math.abs(y - window.scrollY) / span() * 3000));
    },
    /** Let another part of the page move the scroll. */
    release: () => { cancelAnimationFrame(frame); moving = null; },
  };
}

export type TourScroll = ReturnType<typeof controlTourScroll>;
