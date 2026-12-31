import { useEffect, useRef, useState } from 'react';
import { earnStamp } from '../components/UnniGuide';
import { SaveButton } from '../components/Planner';
import { useMotionPaused } from '../components/MotionToggle';
import {
  ArrowUpRight,
  BedDouble,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Expand,
  Info,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Plane,
  Play,
  Sailboat,
  TrainFront,
  Flower2,
  UtensilsCrossed,
  Waves,
  X,
} from 'lucide-react';
import { openTrip } from '../components/TripPlanner';
import { PageMascot } from '../components/PageMascot';
import { Tba } from '../components/Tba';
import { EVENT_2027 } from '../data/conference';
import { HOTEL_PATH } from '../data/hotel';
import { AIRPORT, DOMESTIC_FLIGHTS, INTERNATIONAL_FLIGHTS, STATION, TRAINS, type FlightRoute } from '../data/arrivals';
import { excursionGroups, outings, stayGroups, STAYS_CHECKED, venues } from '../data/travel';
import { VENUE_DOSSIERS, type VenueDossier, type VenueFact, type VenueKey } from '../data/venueDetails';
import '../styles/travel.css';

const directions = (place: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;

/** Every outing is in Kerala, except the day trip across the state border. */
const outingDirections = (pin: string) => directions(pin.endsWith('Tamil Nadu') ? pin : pin + ', Kerala');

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

const factIcons: Record<VenueFact['icon'], typeof BedDouble> = {
  bed: BedDouble,
  building: Building2,
  waves: Waves,
  plane: Plane,
  sailboat: Sailboat,
};

const venueKeyFor = (area: string): VenueKey => (area.toLowerCase() === 'poovar' ? 'poovar' : 'kovalam');

function TravelFilm({ image }: { image: string }) {
  const paused = useMotionPaused();
  const video = useRef<HTMLVideoElement>(null);
  const src = films[image.slice(image.lastIndexOf('/') + 1)];

  useEffect(() => {
    const el = video.current;
    if (!el || paused) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void el.play().catch(() => undefined);
      else el.pause();
    });
    observer.observe(el);
    return () => { el.pause(); observer.disconnect(); };
  }, [paused]);

  if (paused || !src) return null;
  return <video className="trip-film" ref={video} src={src} muted loop playsInline poster={image} preload="none" aria-hidden="true" />;
}

function VenueSwitcher({ selected, onSelect }: { selected: number; onSelect: (index: number) => void }) {
  return (
    <div className="venue-switcher" role="group" aria-label="Choose a conference venue">
      {venues.map((item, i) => {
        const dossier = VENUE_DOSSIERS[venueKeyFor(item.area)];
        const active = selected === i;
        return (
          <button
            key={item.area}
            type="button"
            className={`venue-switch-card${active ? ' is-selected' : ''}`}
            aria-pressed={active}
            onClick={() => onSelect(i)}
          >
            <span className="venue-switch-thumb">
              <img
                src={dossier.cardImage}
                alt=""
                style={dossier.cardFocus ? { objectPosition: dossier.cardFocus } : undefined}
              />
            </span>
            <span className="venue-switch-body">
              <span className="venue-switch-meta">{dossier.programme} · {item.dates}</span>
              <strong>{dossier.shortName}</strong>
              <span className="venue-switch-place">
                <MapPin size={14} aria-hidden="true" /> {item.area} · {dossier.badge}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function VenueLightbox({
  dossier,
  initial,
  close,
}: {
  dossier: VenueDossier;
  initial: number;
  close: () => void;
}) {
  const [index, setIndex] = useState(initial);
  const photo = dossier.photos[index];
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef(0);
  const move = (delta: number) => setIndex((i) => (i + delta + dossier.photos.length) % dossier.photos.length);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="trip-dialog venue-lightbox"
      data-lenis-prevent=""
      aria-label={`${dossier.shortName} photo gallery`}
      onClose={close}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current?.close();
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') move(1);
        if (e.key === 'ArrowLeft') move(-1);
      }}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 68) move(dx > 0 ? -1 : 1);
      }}
    >
      <button className="plan-close" type="button" aria-label="Close photo" onClick={() => dialog.current?.close()}>
        <X />
      </button>
      <div className="venue-lightbox-stage">
        <img
          key={photo.src}
          src={photo.src}
          alt={photo.alt}
          style={photo.focus ? { objectPosition: photo.focus } : undefined}
        />
      </div>
      <div className="venue-lightbox-bar">
        <div className="venue-lightbox-text" aria-live="polite">
          <span>{dossier.shortName} · {photo.credit}</span>
          <h2>{photo.title}</h2>
          <p>{photo.caption}</p>
        </div>
        <div className="postcard-nav venue-lightbox-nav">
          <button type="button" aria-label="Previous photo" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <span>{index + 1} / {dossier.photos.length}</span>
          <button type="button" aria-label="Next photo" onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </div>
      </div>
    </dialog>
  );
}

function VenueDossierView({ dossier, query }: { dossier: VenueDossier; query: string }) {
  const [lightbox, setLightbox] = useState<number>();

  useEffect(() => {
    setLightbox(undefined);
  }, [dossier.key]);

  const widePhotos = dossier.photos.filter((p) => p.aspect === 'wide');
  const portraitPhotos = dossier.photos.filter((p) => p.aspect === 'portrait');

  return (
    <div className="venue-dossier" key={dossier.key}>
      {/* At-a-glance facts */}
      <div className="venue-facts-strip" aria-label={`${dossier.shortName} quick facts`}>
        {dossier.facts.map((fact) => {
          const Icon = factIcons[fact.icon];
          return (
            <div className="venue-fact-card" key={fact.label}>
              <span className="venue-fact-icon" aria-hidden="true">
                <Icon size={20} />
              </span>
              <strong>{fact.value}</strong>
              <span className="venue-fact-label">{fact.label}</span>
              <p>{fact.detail}</p>
            </div>
          );
        })}
      </div>

      {/* Curated photo gallery */}
      <section className="venue-section" aria-labelledby={`gallery-${dossier.key}`}>
        <div className="travel-intro venue-section-head">
          <p className="ks-script venue-kicker">{dossier.galleryKicker}</p>
          <h2 className="section-h2" id={`gallery-${dossier.key}`}>{dossier.galleryHeading}</h2>
          <p>{dossier.gallerySubtitle}</p>
        </div>

        {dossier.galleryLayout === 'bento' ? (
          <div className="venue-bento">
            {dossier.photos.map((photo, i) => (
              <button
                key={photo.src}
                type="button"
                className={`venue-photo-tile venue-bento-item-${i + 1}`}
                onClick={() => setLightbox(i)}
                aria-label={`View larger photo: ${photo.title}`}
              >
                <img
                  src={photo.src}
                  loading="lazy"
                  alt={photo.alt}
                  style={photo.focus ? { objectPosition: photo.focus } : undefined}
                />
                <span className="venue-photo-scrim" aria-hidden="true" />
                <span className="venue-photo-expand" aria-hidden="true">
                  <Expand size={16} />
                </span>
                <span className="venue-photo-caption">
                  <strong>{photo.title}</strong>
                  <span>{photo.caption}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="venue-editorial-gallery">
            <div className="venue-wide-duo">
              {widePhotos.map((photo) => {
                const idx = dossier.photos.indexOf(photo);
                return (
                  <button
                    key={photo.src}
                    type="button"
                    className="venue-photo-tile is-wide"
                    onClick={() => setLightbox(idx)}
                    aria-label={`View larger photo: ${photo.title}`}
                  >
                    <img
                      src={photo.src}
                      loading="lazy"
                      alt={photo.alt}
                      style={photo.focus ? { objectPosition: photo.focus } : undefined}
                    />
                    <span className="venue-photo-scrim" aria-hidden="true" />
                    <span className="venue-photo-expand" aria-hidden="true">
                      <Expand size={16} />
                    </span>
                    <span className="venue-photo-caption">
                      <strong>{photo.title}</strong>
                      <span>{photo.caption}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="venue-portrait-grid">
              {portraitPhotos.map((photo) => {
                const idx = dossier.photos.indexOf(photo);
                return (
                  <button
                    key={photo.src}
                    type="button"
                    className="venue-photo-tile is-portrait"
                    onClick={() => setLightbox(idx)}
                    aria-label={`View larger photo: ${photo.title}`}
                  >
                    <img src={photo.src} loading="lazy" alt={photo.alt} />
                    <span className="venue-photo-scrim" aria-hidden="true" />
                    <span className="venue-photo-expand" aria-hidden="true">
                      <Expand size={16} />
                    </span>
                    <span className="venue-photo-caption">
                      <strong>{photo.title}</strong>
                      <span>{photo.caption}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <p className="venue-credit-inline">{dossier.creditNote}</p>
        {lightbox !== undefined && (
          <VenueLightbox dossier={dossier} initial={lightbox} close={() => setLightbox(undefined)} />
        )}
      </section>

      {/* About the property & conference spaces */}
      <section className="venue-section venue-overview-grid" aria-labelledby={`about-${dossier.key}`}>
        <article className="venue-about-card">
          <p className="ks-script venue-kicker">About the venue</p>
          <h2 className="section-h2" id={`about-${dossier.key}`}>{dossier.name}</h2>
          <p className="venue-tagline">{dossier.tagline}</p>
          {dossier.overview.map((paragraph) => (
            <p className="venue-body" key={paragraph}>{paragraph}</p>
          ))}
          <div className="venue-allocation-note">
            <Info size={18} aria-hidden="true" />
            <p>{dossier.allocationNote}</p>
          </div>
        </article>

        <div className="venue-spaces-card">
          <h3 className="venue-panel-heading">
            <Building2 size={20} aria-hidden="true" /> {dossier.spacesHeading}
          </h3>
          <p className="venue-panel-intro">{dossier.spacesIntro}</p>
          <ul className="venue-spaces-list">
            {dossier.spaces.map((space) => (
              <li key={space.name}>
                <div className="venue-space-head">
                  <strong>{space.name}</strong>
                  {space.area && <span className="venue-space-area">{space.area}</span>}
                </div>
                {(space.theatre || space.floating || space.cluster || space.classroom || space.boardroom) && (
                  <div className="venue-space-caps">
                    {space.theatre && <span><b>Theatre</b> {space.theatre}</span>}
                    {space.floating && <span><b>Floating</b> {space.floating}</span>}
                    {space.cluster && <span><b>Cluster</b> {space.cluster}</span>}
                    {space.classroom && <span><b>Classroom</b> {space.classroom}</span>}
                    {space.boardroom && <span><b>Boardroom</b> {space.boardroom}</span>}
                  </div>
                )}
                {space.note && <p className="venue-space-note">{space.note}</p>}
              </li>
            ))}
          </ul>
          <div className="venue-av-row" aria-label="Event support and amenities">
            {dossier.avHighlights.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        </div>
      </section>

      {/* Accommodation, Dining & Wellness trio */}
      <section className="venue-section venue-trio" aria-label="Accommodation, dining and wellness">
        <article className="venue-trio-card">
          <span className="venue-trio-icon" aria-hidden="true"><BedDouble size={22} /></span>
          <h3>Stay &amp; rooms</h3>
          <p className="venue-trio-lead">{dossier.accommodationSummary}</p>
          <ul className="venue-detail-list">
            {dossier.roomCategories.map((room) => (
              <li key={room.name}>
                <strong>{room.name}</strong>
                <span>{room.detail}</span>
              </li>
            ))}
          </ul>
          <p className="venue-checkin"><Clock size={15} aria-hidden="true" /> {dossier.checkInOut}</p>
        </article>

        <article className="venue-trio-card">
          <span className="venue-trio-icon" aria-hidden="true"><UtensilsCrossed size={22} /></span>
          <h3>Dining &amp; lounges</h3>
          <ul className="venue-detail-list">
            {dossier.dining.map((spot) => (
              <li key={spot.name}>
                <strong>{spot.name} <small>{spot.style}</small></strong>
                <span>{spot.description}</span>
              </li>
            ))}
          </ul>
        </article>

        <article className="venue-trio-card">
          <span className="venue-trio-icon" aria-hidden="true"><Flower2 size={22} /></span>
          <h3>Wellness &amp; leisure</h3>
          <ul className="venue-bullet-list">
            {dossier.wellness.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
      </section>

      {/* Getting there & direct hotel contact */}
      <section className="venue-section venue-logistics-grid" aria-label="Travel distances and hotel contact">
        <article className="venue-distances-card">
          <h3>Getting there</h3>
          <dl className="venue-distances">
            {dossier.distances.map((row) => (
              <div key={row.place}>
                <dt>{row.place}</dt>
                <dd>
                  <strong>{row.distance}</strong>
                  {row.note && <span>{row.note}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </article>

        <article className="venue-contact-card">
          <span className="venue-contact-badge">{dossier.badge}</span>
          <h3>Direct hotel details</h3>
          <p className="venue-contact-address">
            <MapPin size={17} aria-hidden="true" /> {dossier.address}
          </p>
          <div className="venue-contact-lines">
            <a href={`tel:${dossier.phones[0].replace(/\s+/g, '')}`}>
              <Phone size={16} aria-hidden="true" /> {dossier.phones.join(' · ')}
            </a>
            <a href={`mailto:${dossier.email}`}>
              <Mail size={16} aria-hidden="true" /> {dossier.email}
            </a>
          </div>
          <div className="venue-official-links">
            {dossier.officialLinks.map((link) => (
              <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
                {link.label} <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            ))}
          </div>
          <a
            className="venue-contact-cta"
            href={directions(query)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Navigation size={16} aria-hidden="true" /> Open in Google Maps
          </a>
        </article>
      </section>
    </div>
  );
}

function VenueMap({ selected, onSelect, onOpenHotel }: { selected: number; onSelect: (index: number) => void; onOpenHotel?: () => void }) {
  const venue = venues[selected];
  const dossier = VENUE_DOSSIERS[venueKeyFor(venue.area)];
  useEffect(() => { earnStamp(venue.area === 'Poovar' ? 'poovar' : 'kovalam'); }, [venue]);

  return (
    <section className="travel-block" aria-label="Venue maps and hotel guide">
      <VenueSwitcher selected={selected} onSelect={onSelect} />
      <div className="travel-map">
        <div className="travel-scene">
          {venues.map((item, i) => (
            <img key={item.area} src={item.image} alt="" className={i === selected ? 'in-view' : ''} />
          ))}
          <TravelFilm key={venue.area} image={venue.image} />
          <div aria-live="polite" aria-atomic="true">
            <div key={venue.area} className="travel-caption">
              <span className="venue-scene-badge">{dossier.badge}</span>
              <span>{venue.programme} · {venue.dates}</span>
              <h2>{venue.name}</h2>
              <p>{venue.arrival}</p>
              <div className="travel-actions">
                <a className="travel-directions" href={directions(venue.query)} target="_blank" rel="noopener noreferrer">
                  <Navigation size={16} aria-hidden="true" /> Get directions
                </a>
                <a href={venue.url} target="_blank" rel="noopener noreferrer">Hotel website <ArrowUpRight size={17} aria-hidden="true" /></a>
                {onOpenHotel && dossier.key === 'kovalam' && (
                  <a href={HOTEL_PATH} onClick={event => {
                    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    onOpenHotel();
                  }}>Look inside the hotel <Sailboat size={17} aria-hidden="true" /></a>
                )}
                <SaveButton id={venue.name} />
              </div>
            </div>
          </div>
        </div>
        <iframe title={`Google Maps – ${venue.name}`} loading="lazy" allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
          src={`https://www.google.com/maps?q=${encodeURIComponent(venue.query)}&z=16&output=embed`} />
      </div>
      <VenueDossierView dossier={dossier} query={venue.query} />
    </section>
  );
}

function FlightList({ title, routes }: { title: string; routes: FlightRoute[] }) {
  return (
    <div className="arrive-list">
      <h4>{title}</h4>
      <ul>
        {routes.map(route => (
          <li key={route.city}><b>{route.city}</b><span>{route.airlines.join(', ')}</span></li>
        ))}
      </ul>
    </div>
  );
}

function GettingHere() {
  return (
    <section className="travel-block" data-reveal="arrive" aria-labelledby="arrive-title">
      <div className="travel-intro">
        <h2 className="section-h2" id="arrive-title">Getting to Thiruvananthapuram</h2>
        <p>Direct flights and the main long-distance trains to and from the city. Routes and timings change by
          season, so please confirm with the airline or IRCTC before you book.</p>
      </div>
      <div className="arrive-grid">
        <article className="arrive-card">
          <span className="arrive-icon"><Plane size={22} aria-hidden="true" /></span>
          <h3>By air</h3>
          <p className="arrive-where">{AIRPORT.name}. {AIRPORT.distance}</p>
          <FlightList title="Direct flights within India" routes={DOMESTIC_FLIGHTS} />
          <FlightList title="Direct international flights" routes={INTERNATIONAL_FLIGHTS} />
        </article>
        <article className="arrive-card">
          <span className="arrive-icon"><TrainFront size={22} aria-hidden="true" /></span>
          <h3>By train</h3>
          <p className="arrive-where">{STATION.name}. {STATION.distance}</p>
          <div className="arrive-list">
            <h4>Main trains to and from the city</h4>
            <ul>
              {TRAINS.map(train => (
                <li key={train.number}>
                  <b>{train.name}</b>
                  <span>{train.route}{train.note ? `, ${train.note.toLowerCase()}` : ''}</span>
                  <small>Train {train.number}</small>
                </li>
              ))}
            </ul>
          </div>
          <p className="arrive-note">From Bengaluru, Kolkata and most other cities, the quickest way is a direct
            flight, or a train to Chennai or Kochi and a connection from there.</p>
          <a className="arrive-link" href="https://www.irctc.co.in/" target="_blank" rel="noopener noreferrer">Book trains on IRCTC <ArrowUpRight size={16} aria-hidden="true" /></a>
        </article>
      </div>
    </section>
  );
}

function NearbyStays() {
  const [selected, setSelected] = useState(0);
  const group = stayGroups[selected];
  return (
    <section className="travel-block" data-reveal="stays" aria-labelledby="stay-title">
      <div className="travel-intro">
        <h2 className="section-h2" id="stay-title">Where to stay</h2>
        <span className="pill-badge"><BedDouble size={16} aria-hidden="true" /> Conference rates · <Tba /></span>
        <p>Organisers will share room rates for Hotel Udayasamudra and Poovar Island Resort.
          For an independent stay, choose a type of hotel and book with them directly. The nearest come first.</p>
      </div>
      <div className="travel-options" role="group" aria-label="Choose a type of hotel">
        {stayGroups.map((item, i) => (
          <button key={item.title} type="button" aria-pressed={selected === i} onClick={() => setSelected(i)}>{item.title}</button>
        ))}
      </div>
      <div className="travel-stays" key={group.title}>
        {group.stays.map(stay => (
          <article key={stay.name}>
            <span><MapPin size={15} aria-hidden="true" /> {stay.distance}</span>
            <h3>{stay.name}</h3>
            <SaveButton id={stay.name} />
            <p className="stay-rating">{stay.stars}, {stay.rating}/5 on Google</p>
            <p>{stay.description}</p>
            <div className="travel-actions">
              <a href={`tel:${stay.phone.replaceAll(' ', '')}`} aria-label={`Call ${stay.name}, ${stay.phone}`}><Phone size={15} aria-hidden="true" /> {stay.phone}</a>
              {stay.url && <a href={stay.url} target="_blank" rel="noopener noreferrer" aria-label={`Website for ${stay.name}`}>Website <ArrowUpRight size={16} aria-hidden="true" /></a>}
              <a href={directions(`${stay.name}, ${stay.area}, Kerala`)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${stay.name}`}>Directions <Navigation size={15} aria-hidden="true" /></a>
            </div>
          </article>
        ))}
      </div>
      <p className="stay-note">Distances are by road. Official star ratings are from the Ministry of Tourism. Details were checked in {STAYS_CHECKED},
        so confirm the price and star rating with the hotel before you book.</p>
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
        <a href={outingDirections(place.pin)} target="_blank" rel="noopener noreferrer">Directions <Navigation size={16} /></a>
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
        <button type="button" className="gold-button trip-open" onClick={openTrip}>Plan my trip</button>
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
                  <a href={outingDirections(pin)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${pin}`}>Directions <Navigation size={15} aria-hidden="true" /></a>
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
        <p>Hotel Udayasamudra photographs courtesy of <a href="https://www.udshotels.com/uday-samudra-leisure-beach-hotel-spa/gallery.html" target="_blank" rel="noopener noreferrer">UDS Group of Hotels</a>. Poovar Island Resort photographs courtesy of <a href="https://www.poovarislandresorts.com/" target="_blank" rel="noopener noreferrer">Poovar Island Resort</a>.</p>
        <p>Venue and destination loops use animated photographs. The Kovalam shore video is an illustration.</p>
        <p><a href="https://commons.wikimedia.org/wiki/File:Kovalam_Samodra_Beach.JPG">Samudra Beach</a> by P.K.Niyogi, public domain.</p>
        <p><a href="https://commons.wikimedia.org/wiki/File:Vellayani_Lake.JPG">Vellayani Lake</a> by Sugeesh, Malayalam Wikipedia, <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>.</p>
        <p><a href="https://commons.wikimedia.org/wiki/File:Kanakakkunnu-palace-trivandrum.jpg">Kanakakunnu Palace</a> by Jkurkure, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</p>
        <p><a href="https://commons.wikimedia.org/wiki/File:Kuthira_malika.JPG">Kuthira Malika Palace</a> by Kiran Gopi, <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>, resized.</p>
        <p><a href="https://commons.wikimedia.org/wiki/File:Shankumugam_Beach_(2746578126).jpg">Shanghumukham Beach</a> by Thejas Panarkandy, <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>, resized.</p>
        <p><a href="https://commons.wikimedia.org/wiki/File:Kanyakumari_rock_memorial.jpg">Kanyakumari</a> by Abhignya simhachalam, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, resized.</p>
      </details>
    </section>
  );
}

export function VenuePage({ section, onOpenHotel }: { section?: string; onOpenHotel?: () => void }) {
  const [selected, setSelected] = useState(section === 'poovar' ? 1 : 0);

  useEffect(() => {
    if (section === 'poovar') setSelected(1);
    else if (section === 'kovalam') setSelected(0);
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
            <p>Join us for the <strong>10th Biennial Meeting in Kovalam</strong> on {EVENT_2027.mainDates}. The PET School will be held on {EVENT_2027.petDates} at {EVENT_2027.petVenue}.</p>
          </div>
        </div>
      </section>
      <VenueMap selected={selected} onSelect={setSelected} onOpenHotel={onOpenHotel} />
      <GettingHere />
      <NearbyStays />
      <Outings />
    </div>
  );
}
