import { useEffect, useRef, useState } from 'react';
import { EVENT_2027 } from '../data/conference';
import { MascotBackdrop } from './MascotBackdrop';
import { useMotionPaused } from './MotionToggle';
import { sceneExit } from './sceneExit';
import { mascotStop, nextPose, POSES } from './mascotStops';

// Both files contain a forward take followed by its reverse, encoded at 48 fps.
// Play the takes natively. Seeking on every scroll event stalls VP9 alpha decoding.
const FPS = 48;
const WAVE_END = 479;
const FILM_END = 188;
const JOIN = POSES[1];
const OPEN = POSES[2];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const LINES = [
  { title: 'Meet Unni', sub: 'The official mascot of ISPAE 2027', style: 'ms-dark ms-left' },
  { kicker: 'Welcome to', title: 'ISPAE 2027', style: 'ms-poster ms-centre' },
  { kicker: EVENT_2027.mainDates, title: 'Welcome to Keralam', sub: EVENT_2027.mainVenueFull, style: 'ms-dark ms-left' },
];

/**
 * Safari plays WebM but drops VP9 alpha, so it gets the white-backed H.264 copy. Every browser on an
 * iPhone or iPad (Safari, Chrome "crios", Firefox "fxios", Edge "edgios") is WebKit and drops it too, so
 * those are matched by device, not by the browser token. iPadOS 13+ reports a Mac UA, hence the touch check.
 * Not tested on a real iOS device (see HANDOFF.md).
 */
function clipSources() {
  const small = window.innerWidth * Math.min(2, window.devicePixelRatio || 1) <= 1100;
  const size = small ? 960 : 1600;
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const safari = ios || /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(ua);
  const probe = document.createElement('video');
  const alpha = !safari && probe.canPlayType('video/webm; codecs="vp9"') !== '';
  const ext = alpha ? 'webm' : 'mp4';
  return { film: `/video/mascot-film-${size}.${ext}`, wave: `/video/unni-wave-${size}.${ext}`, blend: !alpha };
}

export function MascotSwing() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const waveBox = useRef<HTMLDivElement>(null);
  const filmBox = useRef<HTMLDivElement>(null);
  const waveRef = useRef<HTMLVideoElement>(null);
  const filmRef = useRef<HTMLVideoElement>(null);
  const lines = useRef<(HTMLDivElement | null)[]>([]);
  const reduced = useMotionPaused();
  const [failed, setFailed] = useState(false);
  const still = reduced || failed;
  const [source] = useState(clipSources);

  useEffect(() => {
    if (still) return;
    const el = section.current;
    const wbox = waveBox.current;
    const fbox = filmBox.current;
    const wave = waveRef.current;
    const film = filmRef.current;
    if (!el || !wbox || !fbox || !wave || !film) return;
    const screen = stage.current;
    if (!screen) return;
    let width = screen.clientWidth;
    let height = screen.clientHeight;
    let frame: number = POSES[0];
    let target = 0;
    let direction = 0;
    let raf = 0;
    let hold = 0;
    let generation = 0;
    let progress = 0;
    let activeLine = -1;
    const exit = sceneExit();
    let watchdog = 0;
    let lastMotion = 0;

    const release = () => {
      exit.release();
      window.clearInterval(watchdog);
      watchdog = 0;
    };

    // The wave is mirrored to match the umbrella hand in the second take.
    // Match the feet, size and centre of both closed poses before dissolving.
    const render = () => {
      lastMotion = performance.now();
      const tall = width / height < 1.15;
      const closing = ease((frame - 320) / 100);
      const filmFrame = Math.max(0, frame - JOIN);
      const opening = ease((filmFrame - 52) / 44);
      const landing = ease((filmFrame - 104) / 36);
      const push = (tall ? ease((filmFrame - 74) / 28) : opening) * (1 - landing);
      const base = Math.min(height * (tall ? 0.56 : 0.84), width * (tall ? 0.82 : 0.43));
      const centerY = tall ? 0.642 : Math.min(0.63, Math.max(0.55, 0.48 + 48 / height));
      const waveX = tall ? 0.5 : mix(0.7, 0.63, closing);
      const waveWidth = base * (16 / 9);
      const waveFocus = mix(0.51, 0.54, closing);
      wbox.style.width = waveWidth + 'px';
      wbox.style.transform = `translate3d(${width * waveX - waveFocus * waveWidth}px, ${height * centerY - base * 0.53}px, 0)`;

      const resting = Math.min(height * (tall ? 0.57 : Math.min(0.85, 1 - 92 / height)), width * (tall ? 0.93 : 0.48));
      const filmHeight = mix(mix(base * 1.16, resting, landing), height * 1.08, push);
      const focus = mix(mix(0.38, 0.5, opening), 0.59, landing);
      const focusY = mix(mix(0.57, 0.5, opening), 0.5, landing);
      const filmX = tall ? 0.5 : mix(mix(0.63, 0.5, opening), 0.708, landing);
      const filmWidth = filmHeight * (16 / 9);
      fbox.style.width = filmWidth + 'px';
      fbox.style.transform = `translate3d(${width * filmX - focus * filmWidth}px, ${height * mix(centerY, 0.52, push) - focusY * filmHeight}px, 0)`;

      const line = filmFrame < 38 ? 0 : filmFrame >= 94 && filmFrame <= 106 ? 1 : filmFrame >= 140 ? 2 : -1;
      if (line !== activeLine) {
        activeLine = line;
        lines.current.forEach((node, i) => node?.classList.toggle('is-visible', i === line));
      }
      screen.style.setProperty('--p', ((frame - POSES[0]) / (POSES[3] - POSES[0])).toFixed(4));
    };

    const show = (isWave: boolean) => {
      wbox.classList.toggle('is-on', isWave);
      fbox.classList.toggle('is-on', !isWave);
    };

    const stop = () => {
      generation++;
      cancelAnimationFrame(raf);
      window.clearTimeout(hold);
      hold = 0;
      direction = 0;
      wave.pause();
      film.pause();
    };

    const park = (pose: number) => {
      stop();
      frame = pose;
      const isWave = pose <= JOIN;
      const video = isWave ? wave : film;
      video.currentTime = ((isWave ? pose : pose - JOIN) + 0.5) / FPS;
      show(isWave);
      render();
    };

    // Scroll chooses the destination. Finish each intervening take, even if a
    // wheel flick crosses several thresholds before the first take is ready.
    const advance = () => {
      const to = nextPose(frame, target);
      const sign = Math.sign(to - frame);
      if (hold || sign === direction) return;
      stop();
      if (!sign) return;
      direction = sign;
      const id = generation;
      const forward = sign > 0;
      const isWave = forward ? frame < JOIN : frame <= JOIN;
      const video = isWave ? wave : film;
      const last = isWave ? WAVE_END : FILM_END;
      const local = isWave ? frame : frame - JOIN;
      const time = ((forward ? local : 2 * last - local) + 0.5) / FPS;
      if (Math.abs(video.currentTime - time) > 1 / FPS) video.currentTime = time;

      const adjustRate = () => {
        const delta = Math.abs(progress - (frame < JOIN ? 0 : frame < OPEN ? 0.36 : 0.78));
        const catchUp = ease((delta - 0.13) / 0.45);
        const spread = ease((frame - JOIN - 55) / 22) * (1 - ease((frame - OPEN - 2) / 20));
        const rate = mix(isWave ? 1.35 : 1.04, 0.58, spread) * (1 + 0.85 * catchUp);
        if (Math.abs(rate - video.playbackRate) > 0.05) video.playbackRate = rate;
      };
      adjustRate();

      const tick = () => {
        if (generation !== id) return;
        if (!video.seeking && video.readyState >= 2) {
          const n = Math.floor(video.currentTime * FPS);
          const localFrame = forward ? Math.min(n, last) : Math.max(0, 2 * last - n);
          const now = (isWave ? 0 : JOIN) + localFrame;
          if (sign * (now - to) >= 0 || video.ended) {
            video.pause();
            // Only correct a dropped frame when it would visibly miss the pose.
            if (Math.abs(now - to) > 1) video.currentTime = (to - (isWave ? 0 : JOIN) + 0.5) / FPS;
            frame = to;
            direction = 0;
            render();
            if (to === OPEN) {
              hold = window.setTimeout(() => { hold = 0; advance(); }, 1050);
            } else if (to === POSES[3]) {
              hold = window.setTimeout(() => { hold = 0; release(); advance(); }, 650);
            } else advance();
            return;
          }
          if (frame !== now) {
            frame = now;
            render();
            adjustRate();
          }
        }
        raf = requestAnimationFrame(tick);
      };
      void video.play().then(() => {
        if (generation !== id) return;
        show(isWave);
        raf = requestAnimationFrame(tick);
      }).catch(() => {
        if (generation === id) setFailed(true);
      });
    };

    const sync = (initial = false) => {
      const bounds = el.getBoundingClientRect();
      const travel = Math.max(1, bounds.height - height);
      progress = exit.read(bounds.top, travel, frame === POSES[3] && !hold);
      if (exit.waiting && !watchdog) {
        lastMotion = performance.now();
        watchdog = window.setInterval(() => {
          if (!exit.waiting) { release(); return; }
          if (performance.now() - lastMotion < 4000) return;
          // If decoding stalls, leave the user free to move on.
          release();
          park(POSES[3]);
        }, 500);
      }
      target = mascotStop(progress, target);
      if (initial || (!exit.waiting && (bounds.bottom <= 0 || bounds.top >= window.innerHeight))) {
        if (initial || direction || hold || frame !== POSES[target]) park(POSES[target]);
      } else advance();
    };

    const onScroll = () => sync();
    const onResize = () => {
      width = screen.clientWidth;
      height = screen.clientHeight;
      render();
      sync();
    };
    sync(true);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      release();
      stop();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [still]);

  if (still) {
    return (
      <section className="ms-still tana-shell" aria-label="Meet Unni, the official mascot of ISPAE 2027">
        <div>
          <p className="ms-kicker">Meet Unni</p>
          <h2 className="ms-title">Welcome to Keralam</h2>
          <p className="ms-still-line">Unni is the official mascot of ISPAE 2027.</p>
          <p className="ms-still-line">Welcome to ISPAE 2027, the 10th Biennial Meeting.</p>
          <p>{EVENT_2027.mainDates}, {EVENT_2027.mainVenueFull}. PET programme {EVENT_2027.petDates}, {EVENT_2027.petVenue}.</p>
        </div>
        <div className="ms-still-art">
          <MascotBackdrop />
          <img src="/images/mascot/mascot-umbrella.webp" alt="Unni, the official ISPAE 2027 mascot, an elephant holding a ceremonial umbrella" />
        </div>
      </section>
    );
  }

  return (
    <section ref={section} className="ms-scene" aria-label="Meet Unni, the official mascot of ISPAE 2027">
      <div ref={stage} className="ms-stage">
        <p className="visually-hidden">
          Meet Unni, the official mascot of ISPAE 2027. Welcome to ISPAE 2027, the 10th Biennial Meeting at {EVENT_2027.mainVenueFull},{' '}
          {EVENT_2027.mainDates}. PET programme at {EVENT_2027.petVenue}, {EVENT_2027.petDates}. Welcome to Keralam.
        </p>
        <MascotBackdrop />
        <div ref={waveBox} className={`ms-film ms-wave ${source.blend ? 'is-blended' : ''}`} aria-hidden="true">
          <video ref={waveRef} src={source.wave} muted playsInline preload="auto"
            onError={() => setFailed(true)} disablePictureInPicture tabIndex={-1} />
        </div>
        <div ref={filmBox} className={`ms-film ${source.blend ? 'is-blended' : ''}`} aria-hidden="true">
          <video ref={filmRef} src={source.film} muted playsInline preload="auto"
            onError={() => setFailed(true)} disablePictureInPicture tabIndex={-1} />
        </div>
        {LINES.map((line, i) => (
          <div
            key={line.title}
            ref={(node) => { lines.current[i] = node; }}
            aria-hidden="true"
            className={`ms-line ${line.style}`}
          >
            {line.kicker && <span className="ms-kicker">{line.kicker}</span>}
            <span className="ms-title">{line.title}</span>
            {line.sub && <span className="ms-sub" aria-hidden="true">{line.sub}</span>}
          </div>
        ))}
      </div>
    </section>
  );
}
