import { useLayoutEffect, useRef } from 'react';
import { FILM_SHOTS, HOTEL_STOPS, type HotelStop } from '../../data/hotel';
import { createFilmPlayer, PLAYING, type FilmPlayer } from './filmPlayer';
import { createTourCamera, nearestPicture } from './tourCamera';
import { controlTourScroll, type TourScroll } from './tourScroll';

const LAST = HOTEL_STOPS.length - 1;
/** Each film shot starts hidden a few seconds early, so YouTube's own icons have faded before it shows. */
const LEAD = 1.8;
const SETTLE_MS = 3300;

function StopText({ stop, onRooms }: { stop: HotelStop; onRooms: () => void }) {
  return <>
    <h2>{stop.title}</h2>
    <p>{stop.text}</p>
    {stop.facts && <ul className="hp-facts">
      {stop.facts.map(fact => <li key={fact.label}><b>{fact.value}</b> {fact.label}</li>)}
    </ul>}
    {stop.roomsLink && <a href="#stay" onClick={event => { event.preventDefault(); onRooms(); }}>See rooms and rates</a>}
  </>;
}

/** The tour with motion off: every stop as a still photograph with its words. */
export function PlainTour({ onRooms }: { onRooms: () => void }) {
  return (
    <section className="hp-flight" aria-label="A look around the hotel">
      {HOTEL_STOPS.map(stop => (
        <div className="hp-plain" key={stop.name}>
          <img src={`/images/hotel/tour/${stop.image}-m.webp`} alt="" loading="lazy" />
          <div className="hp-stop"><StopText stop={stop} onRooms={onRooms} /></div>
        </div>
      ))}
    </section>
  );
}

function Lamp() {
  return (
    <svg viewBox="0 0 44 58" aria-hidden="true">
      <circle className="hp-halo" cx="22" cy="24" r="30" fill="url(#hp-halo)" />
      <g className="hp-flame">
        <path d="M22 4C27 14 32 19 32 27A10 10 0 0 1 12 27C12 19 17 14 22 4Z" fill="#ff9d1e" />
        <path d="M22 15C25 21 27.5 24 27.5 28.5A5.5 5.5 0 0 1 16.5 28.5C16.5 24 19 21 22 15Z" fill="#fff3b8" />
      </g>
      <path d="M1 36C10 40 34 40 43 36C41 50 32 56 22 56C12 56 3 50 1 36Z" fill="#c9861f" />
      <path d="M1 36C8 32 36 32 43 36C34 40 10 40 1 36Z" fill="#7a3d0c" />
      <path d="M6 44C14 48.5 30 48.5 38 44" fill="none" stroke="#ffd65c" strokeWidth="2.5" />
    </svg>
  );
}

/** Fades the hotel's own film in over the photograph at four of the stops. */
function runFilmShots(box: HTMLElement, position: () => number, near: () => boolean) {
  let shot: typeof FILM_SHOTS[number] | null = null;
  let since = 0;
  let busy = 0;
  let playingSince = 0;
  let timer = 0;
  const step = (film: FilmPlayer) => {
    const now = Date.now();
    if (now < busy) return;
    const at = position();
    const next = near() ? FILM_SHOTS.find(([from, to]) => at > from - .06 && at < to) ?? null : null;
    const t = film.time();
    const shown = box.classList.contains('hp-on');
    // Count from when it is really playing, so a slow connection never shows the icons
    if (film.state() !== PLAYING) playingSince = 0;
    else if (!playingSince) playingSince = now;
    const show = shot && shot === next && at >= shot[0] && playingSince && now - playingSince > SETTLE_MS && t >= shot[2] && t < shot[3] - .5;
    // Fade out completely before touching the player
    if (shown && !show) { box.classList.remove('hp-on'); busy = now + 450; return; }
    const finished = shot && t >= shot[3] - .5;
    const early = shot && at < shot[0] && t >= shot[2] && now - since > 1000;
    if (next !== shot || finished || early) {
      shot = next;
      since = now;
      playingSince = 0;
      busy = now + 500;
      if (shot) { film.seek(shot[2] - LEAD); film.play(); } else film.pause();
      return;
    }
    if (show && !shown) box.classList.add('hp-on');
  };
  const film = createFilmPlayer(box, { onReady: () => {
    film.rate(.5);
    timer = window.setInterval(() => step(film), 100);
  } });
  return () => { clearInterval(timer); film.destroy(); box.classList.remove('hp-on'); };
}

const WATER = ['hp-far', 'hp-near', 'hp-crest', 'hp-glow', 'hp-wake'] as const;

/** Unni's boat, the water and the nine lamps. */
function createBackwater(path: HTMLElement) {
  const [far, near, crest, glow, wake] = WATER.map(name => path.querySelector(`path.${name}`)!);
  const lamps = [...path.querySelectorAll('button')];
  const boat = path.querySelector<HTMLElement>('.hp-boat')!;
  let phase = 0;
  let lively = 0;
  return (progress: number, dt: number, speed: number) => {
    const w = path.clientWidth;
    const h = path.clientHeight;
    const phone = w <= 820;
    const edge = phone ? 42 : Math.max(96, w * .065);
    const gap = (w - edge * 2) / LAST;
    const base = h - (phone ? 82 : 92);
    lively += (Math.min(1, speed * 4500) - lively) * (1 - Math.exp(-dt / 300));
    phase += dt / 1000 * (1.1 + lively * 2.4);
    const a = (phone ? 4 : 6) * (1 + lively * .7);
    const y = (x: number) => base + a * Math.sin(x * .0105 - phase) + a * .45 * Math.sin(x * .023 + phase * .8);
    let k = 0;
    while (k < LAST - 1 && progress >= HOTEL_STOPS[k + 1].rest) k++;
    const [here, next] = [HOTEL_STOPS[k].rest, HOTEL_STOPS[k + 1].rest];
    const go = Math.min(LAST, Math.max(0, k + (progress - here) / (next - here)));
    const bx = edge + gap * go;
    const trace = (from: number, to: number, f: (x: number) => number) => {
      let d = '';
      const n = Math.max(2, Math.ceil((to - from) / 14));
      for (let i = 0; i <= n; i++) {
        const x = from + (to - from) * i / n;
        d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${f(x).toFixed(1)}`;
      }
      return d;
    };
    far.setAttribute('d', `${trace(0, w, x => base - 9 + a * 1.3 * Math.sin(x * .008 + phase * .6 + 2))}V${h}H0Z`);
    near.setAttribute('d', `${trace(0, w, y)}V${h}H0Z`);
    crest.setAttribute('d', trace(bx, w, y));
    const behind = trace(0, bx, y);
    wake.setAttribute('d', behind);
    glow.setAttribute('d', behind);
    const lampHeight = phone ? 29 : 49;
    lamps.forEach((lamp, n) => {
      const x = edge + gap * n;
      lamp.style.transform = `translate(${x}px,${y(x) - lampHeight}px) rotate(${(y(x + 20) - y(x - 20)) * .9}deg)`;
      lamp.classList.toggle('hp-lit', go >= n - .06);
      const at = Math.abs(go - n) < .5;
      lamp.classList.toggle('hp-here', at);
      if (at) lamp.setAttribute('aria-current', 'step');
      else lamp.removeAttribute('aria-current');
    });
    const tilt = Math.atan2(y(bx + 34) - y(bx - 34), 68) * 57.3 - lively * 5;
    boat.style.transform = `translate(${bx - boat.offsetWidth / 2}px,${y(bx) - boat.offsetHeight * .9}px) rotate(${tilt}deg)`;
    const f = Math.floor(phase * 9) % 27;
    boat.style.backgroundPosition = `${f % 7 * 100 / 6}% ${Math.floor(f / 7) * 100 / 6}%`;
  };
}

/** Nine stops around the hotel. The scroll position moves the camera. */
export function BoatTour({ onRooms }: { onRooms: () => void }) {
  const flight = useRef<HTMLElement>(null);
  const scroll = useRef<TourScroll | null>(null);

  // A layout effect, so its clean-up runs before the next page is shown and no move carries over to it.
  useLayoutEffect(() => {
    const section = flight.current!;
    const stage = section.querySelector<HTMLElement>('.hp-stage')!;
    const words = [...section.querySelectorAll('.hp-stop')];
    const small = matchMedia('(max-width:820px)').matches;
    const leaving = new AbortController();
    const { signal } = leaving;
    const control = controlTourScroll(section, section.nextElementSibling as HTMLElement, signal);
    const backwater = createBackwater(section.querySelector('.hp-path')!);
    scroll.current = control;

    // The front screen's film loads first; this one waits a few seconds, or until the first move lands.
    let stopFilm: (() => void) | null = null;
    const startFilm = () => { stopFilm ??= runFilmShots(stage.querySelector('.hp-live')!, () => current, () => near); };
    const filmWait = window.setTimeout(startFilm, 6000);

    let near = false;
    let frame = 0;
    let last = 0;
    let position = 0; // where the camera rests, following the scroll
    let current = 0; // the same, with the slow creep added
    let rest = 0;
    let drift = 0;

    const run = (now: number) => {
      frame = 0;
      const dt = Math.min(100, now - last);
      last = now;
      const target = control.progress();
      if (target > 0 && !control.isMoving()) startFilm();
      const was = position;
      position += (target - position) * (1 - Math.exp(-dt / 110));
      if (Math.abs(target - position) < .0004) position = target;
      // While a stop is held, the camera keeps creeping forward
      const held = !control.isMoving() && position === target && HOTEL_STOPS.some(stop => Math.abs(stop.rest - position) < .004);
      rest = held ? rest + dt : 0;
      drift += ((held ? .022 * (1 - Math.exp(-rest / 5000)) : 0) - drift) * (1 - Math.exp(-dt / 260));
      current = Math.min(1, position + drift);
      if (camera) camera.draw(current, now);
      else canvas.style.backgroundImage = `url(/images/hotel/tour/${nearestPicture(current)}-m.webp)`;
      HOTEL_STOPS.forEach((stop, n) => {
        words[n].classList.toggle('hp-on', current >= stop.from && current < stop.to);
        words[n].classList.toggle('hp-past', current >= stop.to);
      });
      backwater(position, dt, Math.abs(position - was) / Math.max(dt, 1));
      if (position !== target || near) tick();
    };
    const tick = () => { if (!frame && !signal.aborted) frame = requestAnimationFrame(run); };

    let canvas: HTMLCanvasElement;
    let camera: ReturnType<typeof createTourCamera> = null;
    let loading = 0;
    let rebuilds = 0;
    const size = () => {
      const ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
      tick();
    };
    // A fresh canvas each time: a graphics context that has been given up cannot be used again.
    // Phones drop graphics memory in the background. After three new tries the tour shows still photographs.
    const build = (delay: number) => {
      canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      stage.prepend(canvas);
      camera = rebuilds > 3 ? null : createTourCamera(canvas, small, tick, start => control.isMoving() && start > current + .1);
      if (camera) loading = window.setTimeout(camera.load, delay);
      canvas.addEventListener('webglcontextlost', () => {
        if (signal.aborted) return;
        clearTimeout(loading);
        camera?.destroy();
        camera = null;
        canvas.remove();
        rebuilds++;
        build(300);
      }, { once: true, signal });
      size();
    };
    build(1200);

    // Water keeps moving while the tour is on screen
    const watch = new IntersectionObserver(([entry]) => { near = entry.isIntersecting; if (near) tick(); });
    watch.observe(section);
    window.addEventListener('scroll', tick, { passive: true, signal });
    window.addEventListener('resize', size, { signal });

    return () => {
      leaving.abort();
      watch.disconnect();
      clearTimeout(loading);
      cancelAnimationFrame(frame);
      clearTimeout(filmWait);
      stopFilm?.();
      camera?.destroy();
      canvas.remove();
      scroll.current = null;
    };
  }, []);

  const toRooms = () => { scroll.current?.release(); onRooms(); };

  return (
    <section className="hp-flight" ref={flight} aria-label="A boat tour of the hotel">
      <div className="hp-stage">
        <div className="hp-live" aria-hidden="true" />
        {HOTEL_STOPS.map(stop => (
          <div key={stop.name} className={`hp-stop${stop.place ? ` hp-${stop.place}` : ''}`}>
            <StopText stop={stop} onRooms={toRooms} />
          </div>
        ))}
        <div className="hp-path" role="group" aria-label="Jump to a stop">
          <svg className="hp-water" aria-hidden="true">
            <defs>
              <linearGradient id="hp-deep" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#1c0306" stopOpacity=".5" /><stop offset="1" stopColor="#1c0306" stopOpacity=".94" />
              </linearGradient>
              <radialGradient id="hp-halo">
                <stop stopColor="#ffb52e" stopOpacity=".75" /><stop offset="1" stopColor="#ffb52e" stopOpacity="0" />
              </radialGradient>
            </defs>
            {WATER.map(name => <path key={name} className={name} />)}
          </svg>
          {HOTEL_STOPS.map((stop, n) => (
            <button key={stop.name} type="button" onClick={() => scroll.current?.toStop(n)}><Lamp /><span>{stop.name}</span></button>
          ))}
          <div className="hp-boat" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
