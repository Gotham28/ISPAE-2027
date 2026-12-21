import { useLayoutEffect, useState, useSyncExternalStore } from 'react';

const storageKey = 'ispae-animation-preference';
const motionQuery = '(prefers-reduced-motion: reduce)';

function readPreference() {
  try {
    const value = window.localStorage.getItem(storageKey);
    if (value === 'paused') return true;
    if (value === 'running') return false;
  } catch {
    // A browser can block storage while still allowing a choice for this page.
  }
  return null;
}

function subscribeToMotion(callback: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function prefersReducedMotion() {
  return window.matchMedia(motionQuery).matches;
}

export function MotionToggle() {
  const [preference, setPreference] = useState(readPreference);
  const systemPaused = useSyncExternalStore(subscribeToMotion, prefersReducedMotion);
  const paused = preference ?? systemPaused;

  useLayoutEffect(() => {
    const { classList } = document.documentElement;
    classList.toggle('site-motion-paused', paused);
    classList.toggle('site-motion-resumed', !paused);
    return () => classList.remove('site-motion-paused', 'site-motion-resumed');
  }, [paused]);

  const toggle = () => {
    const next = !paused;
    setPreference(next);
    try {
      window.localStorage.setItem(storageKey, next ? 'paused' : 'running');
    } catch {
      // The current page keeps the selection even when it cannot be saved.
    }
  };

  return (
    <button type="button" className="motion-toggle" aria-pressed={paused} onClick={toggle}>
      Pause animations
    </button>
  );
}
