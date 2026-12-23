import { useEffect, useRef, useState } from 'react';
import { earnStamp } from '../components/UnniGuide';
import { SaveButton } from '../components/Planner';
import { useMotionPaused } from '../components/MotionToggle';
import { ArrowUpRight, BedDouble, MapPin, Navigation, Pause, Play, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { PageMascot } from '../components/PageMascot';
import { Tba } from '../components/Tba';
import { EVENT_2027 } from '../data/conference';
import { excursionGroups, outings, stays, venues } from '../data/travel';
import '../styles/travel.css';

const directions = (place: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;

const films: Record<string, string> = {
  'poovar.jpg': '/video/travel-poovar.mp4',
  'hotel-udayasamudra.jpg': '/video/travel-hotel-udayasamudra.mp4',
  'napier.jpg': '/video/travel-napier.mp4',
  'ponmudi.jpg': '/video/travel-ponmudi.mp4',
  'padmanabhaswamy.jpg': '/video/travel-padmanabhaswamy.mp4',
  'samudra-beach.jpg': '/video/travel-samudra-beach.mp4',
  'varkala.jpg': '/video/travel-varkala.mp4',
  'vellayani-lake.jpg': '/video/travel-vellayani-lake.mp4',
  'kovalam.jpg': '/video/hero-kovalam-shore.mp4',
};

function TravelFilm({ image }: { image: string }) {
  const paused = useMotionPaused();
  const video = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(false);
  const [playing, setPlaying] = useState(false);
  const src = films[image.slice(image.lastIndexOf('/') + 1)];

  useEffect(() => {
    const el = video.current;
    if (!el || paused) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !still) void el.play().catch(() => setPlaying(false));
      else el.pause();
    });
    observer.observe(el);
    return () => { el.pause(); observer.disconnect(); };
  }, [paused, still]);

  if (paused || !src) return null;
  return <>
    <video className="trip-film" ref={video} src={src} muted loop playsInline poster={image} preload="none"
      aria-hidden="true" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} />
    <button className="film-toggle" type="button" aria-label={playing ? 'Pause scenery' : 'Play scenery'}
      onClick={() => {
        setStill(playing);
        if (!playing) void video.current?.play().catch(() => setPlaying(false));
      }}>{playing ? <Pause size={17} /> : <Play size={17} />}</button>
  </>;
}

function VenueMap() {
  const [selected, setSelected] = useState(0);
  const venue = venues[selected];
  useEffect(() => { earnStamp(venue.area === 'Poovar' ? 'poovar' : 'kovalam'); }, [venue]);
  return (
    <section className="travel-block" aria-label="Venue maps">
      <div className="travel-options" role="group" aria-label="Choose a conference venue">
        {venues.map((item, i) => (
          <button key={item.area} type="button" aria-pressed={selected === i} onClick={() => setSelected(i)}>
            <MapPin size={16} aria-hidden="true" /> {item.area}
          </button>
        ))}
      </div>
      <div className="travel-map">
        <div className="travel-scene">
          {venues.map((item, i) => (
            <img key={item.area} src={item.image} alt="" className={i === selected ? 'in-view' : ''} />
          ))}
          <TravelFilm key={venue.area} image={venue.image} />
          <div aria-live="polite" aria-atomic="true">
            <div key={venue.area} className="travel-caption">
              <span>{venue.programme} · {venue.dates}</span>
              <h2>{venue.name}</h2>
              <p>{venue.arrival}</p>
              <div className="travel-actions">
                <a className="travel-directions" href={directions(venue.query)} target="_blank" rel="noopener noreferrer">
                  <Navigation size={16} aria-hidden="true" /> Get directions
                </a>
                <a href={venue.url} target="_blank" rel="noopener noreferrer">Hotel website <ArrowUpRight size={17} aria-hidden="true" /></a>
                <SaveButton id={venue.name} />
              </div>
            </div>
          </div>
        </div>
        <iframe title={`Google Maps – ${venue.name}`} loading="lazy" allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
          src={`https://www.google.com/maps?q=${encodeURIComponent(venue.query)}&z=16&output=embed`} />
      </div>
    </section>
  );
}

function NearbyStays() {
  return (
    <section className="travel-block" data-reveal="stays" aria-labelledby="stay-title">
      <div className="travel-intro">
        <h2 className="section-h2" id="stay-title">Where to stay</h2>
        <span className="pill-badge"><BedDouble size={16} aria-hidden="true" /> Conference rates · <Tba /></span>
        <p>Organisers will share room rates for Hotel Udayasamudra and Poovar Island Resort.
          For an independent stay, check availability and prices directly with these nearby hotels.</p>
      </div>
      <div className="travel-stays">
        {stays.map(stay => (
          <article key={stay.name}>
            <div className="stay-media">
              <img src={stay.image} loading="lazy" alt="" />
              <TravelFilm image={stay.image} />
            </div>
            <span><MapPin size={15} aria-hidden="true" /> {stay.area}</span>
            <h3>{stay.name}</h3>
            <SaveButton id={stay.name} />
            <p>{stay.description}</p>
            <div className="travel-actions">
              <a href={stay.url} target="_blank" rel="noopener noreferrer" aria-label={`Hotel website for ${stay.name}`}>Hotel website <ArrowUpRight size={16} aria-hidden="true" /></a>
              <a href={directions(`${stay.name}, ${stay.area}, Kerala`)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${stay.name}`}>Directions <Navigation size={15} aria-hidden="true" /></a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

const stops = excursionGroups.flatMap(group => group.places).map(({ id, pin }) => ({
  ...outings.find(item => item.id === id)!, pin,
}));

function Postcards({ initial, close }: { initial: number; close: () => void }) {
  const [index, setIndex] = useState(initial);
  const place = stops[index];
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef(0);
  const move = (delta: number) => setIndex(i => (i + delta + stops.length) % stops.length);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="trip-dialog postcards" data-lenis-prevent="" aria-label="Explore Keralam"
    onClose={close} onKeyDown={e => {
      if (e.key === 'ArrowRight') move(1);
      if (e.key === 'ArrowLeft') move(-1);
    }}
    onTouchStart={e => { touch.current = e.touches[0].clientX; }}
    onTouchEnd={e => {
      const dx = e.changedTouches[0].clientX - touch.current;
      if (Math.abs(dx) > 68) move(dx > 0 ? -1 : 1);
    }}>
    <button className="plan-close" aria-label="Close postcard" onClick={() => dialog.current?.close()}><X /></button>
    <div className="postcard-art">
      <img src={place.image} alt="" />
      <TravelFilm key={place.id} image={place.image} />
    </div>
    <div className="postcard-info">
      <div className="postcard-nav">
        <button aria-label="Previous place" onClick={() => move(-1)}><ChevronLeft /></button>
        {index + 1} / {stops.length}
        <button aria-label="Next place" onClick={() => move(1)}><ChevronRight /></button>
      </div>
      <div aria-live="polite" key={place.id}>
        <span>{'distance' in place && index >= excursionGroups[0].places.length ? place.distance : place.category}</span>
        <h2>{place.name}</h2>
        <p>{place.description}</p>
        {'whatToSee' in place && <p>{place.whatToSee}</p>}
      </div>
      <div className="travel-actions">
        <SaveButton id={place.id} />
        <a href={directions(place.pin + ', Kerala')} target="_blank" rel="noopener noreferrer">Directions <Navigation size={16} /></a>
        {'url' in place && <a href={place.url} target="_blank" rel="noopener noreferrer">Kerala Tourism <ArrowUpRight size={16} /></a>}
      </div>
    </div>
  </dialog>;
}

function Outings() {
  const [postcard, setPostcard] = useState<number>();
  const [selected, setSelected] = useState(0);
  const group = excursionGroups[selected];
  return (
    <section className="travel-block" data-reveal="outings" aria-labelledby="outing-title">
      <div className="travel-intro">
        <h2 className="section-h2" id="outing-title">Beyond the meeting</h2>
        <p>Step out for a beach walk between sessions, explore Thiruvananthapuram or save a day for the hills.</p>
      </div>
      <div className="travel-options" role="group" aria-label="Choose an outing area">
        {excursionGroups.map((item, i) => (
          <button key={item.name} type="button" aria-pressed={selected === i} onClick={() => setSelected(i)}>{item.name}</button>
        ))}
      </div>
      <div className="travel-gallery" key={group.name}>
        {group.places.map(({ id, pin }) => {
          const place = outings.find(item => item.id === id);
          if (!place) return null;
          return (
            <article key={id}>
              <img src={place.image} loading="lazy" alt="" />
              <div className="travel-caption">
                <span>{'distance' in place && selected !== 0 ? place.distance : place.category}</span>
                <h3><button type="button" className="postcard-open" onClick={() => setPostcard(stops.findIndex(stop => stop.id === id))}>
                  {place.name} <Play size={18} aria-hidden="true" /></button></h3>
                <p>{place.description}</p>
                <div className="travel-actions">
                  <SaveButton id={place.id} />
                  <a href={directions(pin + ', Kerala')} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${pin}`}>Directions <Navigation size={15} aria-hidden="true" /></a>
                  {'url' in place && <a href={place.url} target="_blank" rel="noopener noreferrer">Kerala Tourism <ArrowUpRight size={16} aria-hidden="true" /></a>}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {postcard !== undefined && <Postcards initial={postcard} close={() => setPostcard(undefined)} />}
      <details className="travel-credits">
        <summary>Photo &amp; film credits</summary>
        <p>Venue and destination loops use animated photographs. The Kovalam shore video is an illustration.</p>
        <p><a href="https://commons.wikimedia.org/wiki/File:Kovalam_Samodra_Beach.JPG">Samudra Beach</a> by P.K.Niyogi, public domain.</p>
        <p><a href="https://commons.wikimedia.org/wiki/File:Vellayani_Lake.JPG">Vellayani Lake</a> by Sugeesh, Malayalam Wikipedia, <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>.</p>
        <p><a href="https://commons.wikimedia.org/wiki/File:Kanakakkunnu-palace-trivandrum.jpg">Kanakakunnu Palace</a> by Jkurkure, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</p>
      </details>
    </section>
  );
}

export function VenuePage({ section }: { section?: string }) {
  useEffect(() => {
    if (section !== 'stays') return;
    const frame = requestAnimationFrame(() => document.getElementById('stay-title')?.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(frame);
  }, [section]);
  return (
    <div className="tana-shell travel-page">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="explore" />
          <div>
            <h1>Venues, Stay &amp; Travel</h1>
            <p>Join us for the <strong>PET programme in Poovar</strong> on {EVENT_2027.petDates} and the{' '}
              <strong>10th Biennial Meeting in Kovalam</strong> on {EVENT_2027.mainDates}.</p>
          </div>
        </div>
      </section>
      <VenueMap />
      <NearbyStays />
      <Outings />
    </div>
  );
}
