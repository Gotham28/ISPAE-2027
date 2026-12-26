import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import { useMotionPaused } from '../components/MotionToggle';
import { BoatTour, PlainTour } from '../components/hotel/BoatTour';
import { BUFFERING, createFilmPlayer, ENDED, PAUSED, PLAYING } from '../components/hotel/filmPlayer';
import { Halls } from '../components/hotel/Halls';
import { Places } from '../components/hotel/Places';
import { Rooms } from '../components/hotel/Rooms';
import { pageTop } from '../components/hotel/tourScroll';
import { HOTEL_DIRECTIONS, HOTEL_DISTANCES, HOTEL_FILM, HOTEL_PLACES, HOTEL_SOURCES } from '../data/hotel';
import { pauseSmoothScroll } from '../smoothScroll';
import '../styles/hotel.css';

/** Opening screen. The hotel's film plays over its photograph, which stays if YouTube is unavailable. */
function FrontScreen({ still }: { still: boolean }) {
  const screen = useRef<HTMLElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setLit(true), 500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (still) return;
    const box = film.current!;
    let seen = true;
    let playingSince = 0;
    let timer = 0;
    let asked = Date.now();
    const player = createFilmPlayer(box, { autoplay: true, onReady: () => {
      timer = window.setInterval(() => {
        const state = player.state();
        if (state === PLAYING) {
          playingSince ||= Date.now();
          // YouTube's own icons have faded by now
          if (Date.now() - playingSince > 3200) box.classList.add('hp-on');
        }
        if (player.time() > HOTEL_FILM.end) player.seek(0);
        // Also covers a page opened already scrolled down, and a player that never began
        if (!seen) { if (state === PLAYING) player.pause(); }
        else if (state === ENDED || state === PAUSED || (state !== PLAYING && state !== BUFFERING && Date.now() - asked > 2500)) {
          asked = Date.now();
          player.play();
        }
      }, 400);
    } });
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      if (seen) player.play();
      else player.pause();
    });
    watch.observe(screen.current!);
    return () => {
      clearInterval(timer);
      watch.disconnect();
      player.destroy();
      box.classList.remove('hp-on');
    };
  }, [still]);

  return (
    <section className={`hp-lamp${lit || still ? ' hp-lit' : ''}`} ref={screen} aria-label="Hotel Udayasamudra">
      <div className="hp-film" ref={film} aria-hidden="true" />
      <h1>Udayasamudra</h1>
      <div className="hp-foot">
        <div className="hp-hello">
          <img src="/images/mascot/mascot-namaste.png" alt="Unnikkuttan the elephant, joining his palms in a namaste" width="518" height="555" />
          <p><b lang="ml">സ്വാഗതം</b>I’m Unnikkuttan. Welcome to Hotel Udayasamudra on Samudra Beach, home to ISPAE 2027.</p>
        </div>
      </div>
    </section>
  );
}

function Arrival() {
  const section = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setSeen(true); }, { threshold: .25 });
    watch.observe(section.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <section className="hp-arrive" ref={section} aria-labelledby="hp-arrive-title">
      <div className="hp-dusk-wrap" aria-hidden="true">
        <img className={`hp-dusk${seen ? ' hp-on' : ''}`} src="/images/hotel/arrival.webp" alt="" loading="lazy" />
      </div>
      <img className="hp-bye" src="/images/mascot/mascot-wave.png" alt="Unnikkuttan waving" width="548" height="553" loading="lazy" />
      <div>
        <h2 id="hp-arrive-title">Come in from the airport in half an hour</h2>
        <dl>{HOTEL_DISTANCES.map(({ place, distance }) => <div key={place}><dt>{place}</dt><dd>{distance}</dd></div>)}</dl>
        <div className="hp-acts">
          <a href={HOTEL_SOURCES.location} target="_blank" rel="noopener noreferrer">Visit the hotel website</a>
          <a href={HOTEL_DIRECTIONS} target="_blank" rel="noopener noreferrer">Get directions</a>
        </div>
      </div>
    </section>
  );
}

function Credits() {
  return (
    <p className="hp-note">
      The opening film and the moving lobby, pool and dining shots belong to UDS Hotels and play from
      its <a href={`https://www.youtube.com/watch?v=${HOTEL_FILM.id}`} target="_blank" rel="noopener noreferrer">YouTube channel</a>.
      The boat tour is made from the hotel’s own photographs, joined with camera moves; the order of places is not the real walking route.
      Hotel photographs: UDS Group of Hotels. Places, from Wikimedia Commons, cropped:{' '}
      {HOTEL_PLACES.map(({ id, name, author, file, licence, licenceUrl }, n) => (
        <span key={id}>
          {n > 0 && '; '}
          <a href={file} target="_blank" rel="noopener noreferrer">{name}</a> by {author},{' '}
          <a href={licenceUrl} target="_blank" rel="noopener noreferrer">{licence}</a>
        </span>
      ))}.
    </p>
  );
}

export default function HotelPage() {
  const still = useMotionPaused();
  const page = useRef<HTMLDivElement>(null);

  // The tour moves the scroll itself, so the site's smooth scrolling steps aside until the visitor leaves.
  useLayoutEffect(() => pauseSmoothScroll(), [still]);

  // Tell the styles when the front screen, the boat line, the place picker or the rates are under the site's floating buttons.
  useEffect(() => {
    const root = page.current!;
    const over = new Set<Element>();
    const watch = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) over.add(target); else over.delete(target);
      }
      const names = [...over].map(el => el.id || 'tour');
      const name = ['places', 'rates', 'stay', 'tour'].find(part => names.includes(part));
      if (name) root.dataset.over = name; else delete root.dataset.over;
    }, { rootMargin: '-85% 0px 0px 0px' });
    root.querySelectorAll('.hp-lamp, .hp-stage, #places, #stay, #rates').forEach(el => watch.observe(el));
    return () => { watch.disconnect(); delete root.dataset.over; };
  }, [still]);

  const toRooms = () => {
    window.scrollTo({ top: pageTop(document.getElementById('stay')!), behavior: 'instant' });
    document.getElementById('hp-stay-title')?.focus({ preventScroll: true });
  };

  return (
    <div className={`hotel-page${still ? ' is-still' : ''}`} ref={page}>
      <FrontScreen still={still} />
      {still ? <PlainTour onRooms={toRooms} /> : <BoatTour onRooms={toRooms} />}
      <Halls />
      <Places still={still} />
      <Rooms />
      <Arrival />
      <Credits />
    </div>
  );
}
