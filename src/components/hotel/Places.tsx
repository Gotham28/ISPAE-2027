import { useEffect, useRef, useState } from 'react';
import { HOTEL_PLACES } from '../../data/hotel';

const NEXT_MS = 5500;
/** Radius of the flower ring's opening in its own 1200 px drawing. */
const RING = 371;
const glide = (k: number) => (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/** Full-screen photographs. A flower carpet opens from the chosen place and the new view is inside it. */
export function Places({ still }: { still: boolean }) {
  const box = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const choose = useRef<(n: number) => void>(() => undefined);
  const [chosen, setChosen] = useState(0);
  // Read out for a visitor's own choice only, not each time the photographs move on by themselves.
  const [spoken, setSpoken] = useState('');
  const place = HOTEL_PLACES[chosen];

  useEffect(() => {
    const section = box.current!;
    const pictures = [...section.querySelectorAll('picture')];
    const buttons = [...section.querySelectorAll<HTMLElement>('.hp-pick button')];
    const ring = section.querySelector<HTMLElement>('.hp-ring')!;
    let now = -1;
    let busy = false;
    let auto = !still;
    let seen = false;
    let timer = 0;
    let frame = 0;
    let gone = false;

    const queue = () => {
      clearTimeout(timer);
      if (auto && seen) timer = window.setTimeout(() => { void show((now + 1) % pictures.length); }, NEXT_MS);
    };
    const show = async (n: number, first = false) => {
      if (busy || n === now) return;
      busy = true;
      clearTimeout(timer);
      const old = pictures[now] as HTMLElement | undefined;
      const picture = pictures[n];
      const image = picture.querySelector('img')!;
      image.loading = 'eager';
      try { await image.decode(); } catch { /* The dark background shows instead. */ }
      if (gone) return;
      now = n;
      setChosen(n);
      if (!auto && !first) setSpoken(`${HOTEL_PLACES[n].name}. ${HOTEL_PLACES[n].text}`);
      if (still) {
        old?.classList.remove('hp-show');
        picture.classList.add('hp-show');
        busy = false;
        return;
      }
      const area = section.getBoundingClientRect();
      const button = buttons[n].getBoundingClientRect();
      const x = first ? area.width / 2 : button.left + button.width / 2 - area.left;
      const y = first ? area.height / 2 : button.top + button.height / 2 - area.top;
      const reach = Math.hypot(Math.max(x, area.width - x), Math.max(y, area.height - y)) + 20;
      const from = first ? 0 : button.width * .32;
      const ms = first ? 2000 : 1500;
      const t0 = performance.now();
      pictures.forEach(p => { p.style.zIndex = '0'; });
      picture.style.zIndex = '1';
      picture.style.clipPath = `circle(${from}px at ${x}px ${y}px)`;
      picture.classList.add('hp-show');
      ring.style.visibility = 'visible';
      const step = (t: number) => {
        const k = Math.min(1, Math.max(0, (t - t0) / ms));
        const e = glide(k);
        const r = from + (reach - from) * e;
        picture.style.clipPath = `circle(${r}px at ${x}px ${y}px)`;
        ring.style.transform = `translate(${x}px,${y}px) scale(${r / RING}) rotate(${e * 110}deg)`;
        if (k < 1) { frame = requestAnimationFrame(step); return; }
        picture.style.clipPath = '';
        ring.style.visibility = 'hidden';
        old?.classList.remove('hp-show');
        busy = false;
        queue();
      };
      frame = requestAnimationFrame(step);
    };
    choose.current = n => { auto = false; void show(n); };

    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      if (!seen) clearTimeout(timer);
      else if (now < 0) void show(0, true);
      else queue();
    }, { threshold: .45 });
    watch.observe(section);
    return () => {
      gone = true;
      watch.disconnect();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      ring.style.visibility = 'hidden';
      pictures.forEach(p => { p.classList.remove('hp-show'); p.style.clipPath = ''; });
    };
  }, [still]);

  // The words rise in again for each place.
  useEffect(() => {
    const el = words.current!;
    el.classList.add('hp-swap');
    void el.offsetWidth;
    el.classList.remove('hp-swap');
  }, [chosen]);

  return (
    <section className="hp-places" id="places" ref={box} aria-labelledby="hp-places-title">
      <h2 id="hp-places-title">When the sessions finish</h2>
      {HOTEL_PLACES.map(({ id, focus }) => (
        <picture key={id} style={{ '--f': focus } as React.CSSProperties}>
          <source media="(max-width:820px)" srcSet={`/images/hotel/places/${id}-m.webp`} />
          <img src={`/images/hotel/places/${id}.webp`} alt="" loading="lazy" />
        </picture>
      ))}
      <img className="hp-ring" src="/images/hotel/places/flower-ring.svg" alt="" />
      <img className="hp-guide" src="/images/mascot/mascot-explore.png" alt="Unnikkuttan out exploring" width="593" height="549" loading="lazy" />
      <div className="hp-where" ref={words}>
        <h3 className={place.name.length > 16 ? 'hp-long' : undefined}>{place.name}</h3>
        <p>{place.text}</p>
      </div>
      <p className="visually-hidden" role="status">{spoken}</p>
      <div className="hp-pick" role="group" aria-label="Choose a place">
        {HOTEL_PLACES.map(({ id, name }, n) => (
          <button key={id} type="button" aria-pressed={n === chosen} aria-label={name} onClick={() => choose.current(n)}>
            <img src={`/images/hotel/places/${id}-s.webp`} alt="" loading="lazy" />
          </button>
        ))}
      </div>
    </section>
  );
}
