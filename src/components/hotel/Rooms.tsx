import { useEffect, useRef, useState } from 'react';
import { HOTEL_ROOMS, inWords, ROOM_RATE } from '../../data/hotel';

/** The nine room types. The photograph follows the list. */
export function Rooms() {
  const section = useRef<HTMLElement>(null);
  const wanted = useRef(0);
  const [near, setNear] = useState(false);
  const [chosen, setChosen] = useState(0);
  // The photograph on top and the one it wipes over; they change only once the new one is ready.
  const [shown, setShown] = useState<{ top: number; under: number }>({ top: -1, under: -1 });

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      setNear(true);
    }, { rootMargin: '600px' });
    watch.observe(section.current!);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    wanted.current = chosen;
    const image = section.current!.querySelectorAll<HTMLImageElement>('.hp-shot img')[chosen];
    const ready = () => {
      if (wanted.current !== chosen) return;
      setShown(last => (last.top === chosen ? last : { top: chosen, under: last.top }));
    };
    image.decode().then(ready, ready);
    return () => { wanted.current = -1; };
  }, [near, chosen]);

  const small = window.matchMedia('(max-width:820px)').matches;

  return (
    <section className="hp-stay" id="stay" ref={section} aria-labelledby="hp-stay-title">
      <header>
        <h2 id="hp-stay-title" tabIndex={-1}>Pick your room</h2>
        <p>{inWords(HOTEL_ROOMS.length)} room types, all in the same hotel as the sessions. Delegate rates will appear here once the hotel confirms them.</p>
      </header>
      <div className="hp-rooms">
        <figure className="hp-shot">
          {HOTEL_ROOMS.map(({ id, name }, n) => (
            <img key={id} alt={name} src={near ? `/images/hotel/rooms/${id}${small ? '-m' : ''}.webp` : undefined}
              className={n === shown.top ? 'hp-top' : n === shown.under ? 'hp-under' : undefined} />
          ))}
          <figcaption>{HOTEL_ROOMS[shown.top]?.name}</figcaption>
        </figure>
        <div className="hp-rates" id="rates">
          <div><span>Room</span><span>Rate per night</span></div>
          <ul>
            {HOTEL_ROOMS.map(({ id, name, detail }, n) => (
              <li key={id}>
                <button type="button" aria-pressed={n === chosen} onClick={() => setChosen(n)} onFocus={() => setChosen(n)}
                  onPointerEnter={event => { if (event.pointerType === 'mouse') setChosen(n); }}>
                  <b>{name}</b><small>{detail}</small><i>{ROOM_RATE}</i>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
