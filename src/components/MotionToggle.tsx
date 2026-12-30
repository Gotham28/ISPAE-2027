import { useLayoutEffect, useSyncExternalStore } from 'react';

const motionQuery = '(prefers-reduced-motion: reduce)';

function subscribeToMotion(callback: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener('change', callback);
  return () => {
    media.removeEventListener('change', callback);
  };
}

function motionPaused() {
  return window.matchMedia(motionQuery).matches;
}

export function useMotionPaused() {
  return useSyncExternalStore(subscribeToMotion, motionPaused, () => true);
}

export function MotionPreference() {
  const paused = useMotionPaused();

  useLayoutEffect(() => {
    const { classList } = document.documentElement;
    classList.toggle('site-motion-paused', paused);
    classList.toggle('site-motion-resumed', !paused);
    return () => classList.remove('site-motion-paused', 'site-motion-resumed');
  }, [paused]);

  return null;
}
