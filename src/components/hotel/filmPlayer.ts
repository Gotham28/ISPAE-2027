import { HOTEL_FILM } from '../../data/hotel';

const ORIGIN = 'https://www.youtube-nocookie.com';
export const PLAYING = 1;
export const PAUSED = 2;
export const BUFFERING = 3;
export const ENDED = 0;

/**
 * Plays the hotel's film from its own YouTube channel, muted and without controls.
 * It talks to the privacy-enhanced player directly instead of loading YouTube's script, so the page
 * contacts no other YouTube address first and leaving removes everything with the iframe.
 */
export function createFilmPlayer(host: HTMLElement, { autoplay = false, onReady }: { autoplay?: boolean; onReady?: () => void } = {}) {
  let state = -1;
  let time = 0;
  let heard = 0;
  let rate = 1;
  let ready = false;

  const frame = document.createElement('iframe');
  const query = new URLSearchParams({
    enablejsapi: '1', origin: location.origin, autoplay: autoplay ? '1' : '0', mute: '1', controls: '0',
    playsinline: '1', rel: '0', disablekb: '1', iv_load_policy: '3', fs: '0',
  });
  frame.src = `${ORIGIN}/embed/${HOTEL_FILM.id}?${query}`;
  frame.allow = 'autoplay; encrypted-media';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.title = 'Hotel Udayasamudra film';
  frame.tabIndex = -1;

  const post = (message: object) => frame.contentWindow?.postMessage(JSON.stringify(message), ORIGIN);
  const send = (func: string, ...args: unknown[]) => { if (ready) post({ event: 'command', func, args }); };

  const listen = (event: MessageEvent) => {
    if (event.origin !== ORIGIN || event.source !== frame.contentWindow || typeof event.data !== 'string') return;
    let info: { playerState?: number; currentTime?: number } | null;
    try { info = JSON.parse(event.data).info; } catch { return; }
    if (info && typeof info === 'object') {
      if (typeof info.currentTime === 'number') { time = info.currentTime; heard = performance.now(); }
      if (typeof info.playerState === 'number') state = info.playerState;
    }
    if (ready) return;
    ready = true;
    clearInterval(hello);
    send('mute');
    onReady?.();
  };
  // The player answers only once its own script runs, so keep greeting it until it does.
  let hello = 0;
  frame.addEventListener('load', () => {
    clearInterval(hello);
    if (!ready) hello = window.setInterval(() => post({ event: 'listening', id: 1, channel: 'widget' }), 200);
  });
  window.addEventListener('message', listen);
  host.append(frame);

  return {
    state: () => state,
    /** Seconds into the film, carried forward between the player's own reports. */
    time: () => time + (state === PLAYING ? (performance.now() - heard) / 1000 * rate : 0),
    play: () => send('playVideo'),
    pause: () => send('pauseVideo'),
    seek: (seconds: number) => { time = seconds; heard = performance.now(); send('seekTo', seconds, true); },
    rate: (value: number) => { rate = value; send('setPlaybackRate', value); },
    destroy: () => {
      clearInterval(hello);
      window.removeEventListener('message', listen);
      frame.remove();
    },
  };
}

export type FilmPlayer = ReturnType<typeof createFilmPlayer>;
