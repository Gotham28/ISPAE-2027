import { useLayoutEffect, useSyncExternalStore } from 'react';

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
  window.addEventListener('motion-preference', callback);
  window.addEventListener('storage', callback);
  return () => {
    media.removeEventListener('change', callback);
    window.removeEventListener('motion-preference', callback);
    window.removeEventListener('storage', callback);
  };
}

let temporaryChoice: boolean | null = null;

function motionPaused() {
  return temporaryChoice ?? readPreference() ?? window.matchMedia(motionQuery).matches;
}

export function useMotionPaused() {
  return useSyncExternalStore(subscribeToMotion, motionPaused);
}

export function MotionToggle() {
  const paused = useMotionPaused();

  useLayoutEffect(() => {
    const { classList } = document.documentElement;
    classList.toggle('site-motion-paused', paused);
    classList.toggle('site-motion-resumed', !paused);
    return () => classList.remove('site-motion-paused', 'site-motion-resumed');
  }, [paused]);

  const toggle = () => {
    const next = !paused;
    try {
      window.localStorage.setItem(storageKey, next ? 'paused' : 'running');
    } catch {
      temporaryChoice = next;
    }
    window.dispatchEvent(new Event('motion-preference'));
  };

  return (
    <button type="button" className="motion-toggle" aria-pressed={paused} onClick={toggle}>
      {paused ? 'Resume animations' : 'Pause animations'}
    </button>
  );
}
