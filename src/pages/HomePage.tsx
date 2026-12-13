import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  MapPin,
  Plus,
  Search,
} from 'lucide-react';
import { Hero } from '../components/Hero';
import {
  EVENT_2027,
  FAQ_ITEMS,
  KERALA_DESTINATIONS,
  LEADERSHIP_MESSAGES,
  type LeadershipMessage,
} from '../data/conference';
import {
  INTERNATIONAL_FACULTY,
  NATIONAL_FACULTY_2026,
  PATRONS_AND_LEADERSHIP,
} from '../data/faculty';
import { DAY_1_PROGRAMME, DAY_2_PROGRAMME, WORKSHOPS_2026 } from '../data/programme';
import type { PageView } from '../components/Header';

interface HomePageProps {
  onNavigate: (view: PageView, query?: string) => void;
  onOpenPoster: () => void;
  onOpenMessage: (msg: LeadershipMessage) => void;
}

export function HomePage({ onNavigate, onOpenPoster, onOpenMessage }: HomePageProps) {
  const [placeIdx, setPlaceIdx] = useState(0);
  const [isPlacePaused, setIsPlacePaused] = useState(false);
  const [photos, setPhotos] = useState({ current: 0, previous: 0 });
  const [leaderIdx, setLeaderIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  const guests = useMemo(
    () => [...PATRONS_AND_LEADERSHIP, ...INTERNATIONAL_FACULTY],
    [],
  );

  const leader = LEADERSHIP_MESSAGES[leaderIdx] ?? LEADERSHIP_MESSAGES[0];

  const selectPlace = useCallback((idx: number) => {
    setPlaceIdx(idx);
    // Returning to the photo already underneath won't fire a second load event.
    if (idx === photos.previous) setPhotos({ current: idx, previous: photos.current });
  }, [photos]);

  useEffect(() => {
    if (isPlacePaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setTimeout(() => selectPlace((placeIdx + 1) % KERALA_DESTINATIONS.length), 5000);
    return () => window.clearTimeout(timer);
  }, [isPlacePaused, placeIdx, selectPlace]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const items: { label: string; category: string; target: PageView; filterQuery: string }[] = [];

    for (const s of [...DAY_1_PROGRAMME, ...DAY_2_PROGRAMME]) {
      const text = `${s.title} ${s.speaker ?? ''} ${s.chairpersons ?? ''} ${(s.talks ?? [])
        .map((t) => `${t.title} ${t.speaker ?? ''}`)
        .join(' ')}`.toLowerCase();
      if (text.includes(q)) {
        items.push({
          label: s.title,
          category: `Programme · ${s.time}`,
          target: 'programme',
          filterQuery: s.title,
        });
      }
    }

    for (const w of WORKSHOPS_2026) {
      if (w.title.toLowerCase().includes(q) || w.subtitle.toLowerCase().includes(q)) {
        items.push({
          label: w.title,
          category: w.number,
          target: 'workshops',
          filterQuery: w.id,
        });
      }
    }

    for (const name of NATIONAL_FACULTY_2026) {
      if (name.toLowerCase().includes(q)) {
        items.push({
          label: name,
          category: '2026 Reference Faculty',
          target: 'faculty',
          filterQuery: name,
        });
      }
    }

    return items.slice(0, 6);
  }, [searchQuery]);

  return (
    <>
      <Hero onNavigate={onNavigate} />
      <section className="meeting-intro tana-shell" aria-label="Conference dates">
        <div>
          <p className="eyebrow">12–15 October 2027</p>
          <h2>PET programme</h2>
          <p>Pediatric Endocrinology Training at Poovar Island Resort, Poovar</p>
          <button onClick={() => onNavigate('workshops')}>Explore training <ArrowRight size={16} /></button>
        </div>
        <div>
          <p className="eyebrow">15–17 October 2027</p>
          <h2>Biennial meeting</h2>
          <p>Hotel Udayasamudra, Kovalam, Thiruvananthapuram</p>
          <button onClick={() => onNavigate('venue')}>Plan your visit <ArrowRight size={16} /></button>
        </div>
        <div>
          <p className="eyebrow">Scientific programme</p>
          <h2>Abstracts</h2>
          <p>Submission opens when the scientific guidelines are published.</p>
          <button onClick={() => onNavigate('abstracts')}>Abstract updates <ArrowRight size={16} /></button>
        </div>
      </section>
      <section id="guests" className="tana-section tana-shell" data-reveal="guests">
        <p className="eyebrow">2026 reference roster</p>
        <h2>Faculty &amp; leadership</h2>
        <p>The 2027 faculty will be announced here.</p>

        <div className="tana-guests-grid">
          {guests.map((person) => (
            <button
              key={person.name}
              type="button"
              className="tana-guest-card"
              onClick={() => onNavigate('faculty', person.name)}
              aria-label={`View ${person.name}, ${person.role}`}
            >
              {person.image && (
                <img src={person.image} alt={person.name} loading="lazy" className="tana-guest-photo" />
              )}
              <strong className="guest-name" aria-hidden="true">
                {person.name}
              </strong>
              <span>{person.role}</span>
            </button>
          ))}
        </div>
      </section>

      <section
        className="tana-section tana-shell"
        data-reveal="trivandrum"
        aria-label="Explore Keralam"
        onMouseEnter={() => setIsPlacePaused(true)}
        onMouseLeave={() => setIsPlacePaused(false)}
        onFocusCapture={() => setIsPlacePaused(true)}
        onBlurCapture={() => setIsPlacePaused(false)}
      >
        <div className="tana-trivandrum-head">
          <div>
            <h2 className="tana-trivandrum-title">Explore Keralam</h2>
            <p className="tana-trivandrum-sub">
              Curated coastal landmarks, tranquil backwaters, royal palaces, and Western Ghats
              escapes around Kovalam and Thiruvananthapuram for ISPAE 2027 delegates.
            </p>
          </div>
          <div className="tana-trivandrum-head-actions">
            <button
              type="button"
              className="tana-outline-cta"
              onClick={() => onNavigate('venue')}
            >
              EXPLORE VENUE &amp; TRAVEL <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="tana-trivandrum-tabs" role="tablist" aria-label="Select place to visit">
          {KERALA_DESTINATIONS.map((place, idx) => {
            const active = idx === placeIdx;
            return (
              <button
                key={place.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`tana-trivandrum-tab ${active ? 'is-active' : ''}`}
                onClick={() => selectPlace(idx)}
              >
                <span className="tabular">0{idx + 1}</span>
                <span>{place.category}</span>
              </button>
            );
          })}
        </div>

        <article className="tana-trivandrum-stage">
          <div className="tana-trivandrum-stage-media">
            {/* Keep the last photo underneath until the selected one has loaded and faded in. */}
            {KERALA_DESTINATIONS.map((place, idx) =>
              (idx === placeIdx || idx === photos.current || idx === photos.previous) && (
                <img
                  key={place.id}
                  className={idx === photos.current ? 'is-current' : undefined}
                  src={place.image}
                  alt={place.name}
                  loading="lazy"
                  aria-hidden={idx !== photos.current}
                  onLoad={() => {
                    if (idx === placeIdx) setPhotos({ current: idx, previous: photos.current });
                  }}
                />
              )
            )}
          </div>

          <div className="tana-trivandrum-stage-body">
            <div className="switch-panels">
              {KERALA_DESTINATIONS.map((place, idx) => (
                <div key={place.id} aria-hidden={idx !== placeIdx}>
                  <div className="tana-trivandrum-meta">
                    <span className="tana-trivandrum-cat">{place.category}</span>
                    <span className="tana-trivandrum-dist">
                      <MapPin size={14} aria-hidden="true" />
                      {place.distance}
                    </span>
                  </div>
                  <h3>{place.name}</h3>
                  <p>{place.description}</p>
                  <dl className="tana-trivandrum-details">
                    <div>
                      <dt>Distance from Hotel</dt>
                      <dd>{place.distanceFromHotel}</dd>
                    </div>
                    <div>
                      <dt>What to See</dt>
                      <dd>{place.whatToSee}</dd>
                    </div>
                    <div>
                      <dt>How to Get There</dt>
                      <dd>{place.howToGetThere}</dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>

            <div className="tana-trivandrum-controls">
              <div className="tana-trivandrum-arrows">
                <button
                  type="button"
                  className="tana-trivandrum-arrow-btn"
                  aria-label="Previous place"
                  onClick={() => selectPlace((placeIdx + KERALA_DESTINATIONS.length - 1) % KERALA_DESTINATIONS.length)}
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                </button>
                <span className="tana-trivandrum-counter tabular">
                  0{placeIdx + 1} / 0{KERALA_DESTINATIONS.length}
                </span>
                <button
                  type="button"
                  className="tana-trivandrum-arrow-btn"
                  aria-label="Next place"
                  onClick={() => selectPlace((placeIdx + 1) % KERALA_DESTINATIONS.length)}
                >
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </article>
      </section>

      <section className="tana-section tana-shell" data-reveal="banner" aria-label="Search sessions and faculty">
        <div className="tana-search-banner">
          <p className="eyebrow">2026 archive</p>
          <h2>Find a session or speaker</h2>
          <div className="tana-banner-bottom">
            <div className="tana-banner-search-wrap">
              <label className="tana-banner-input-box">
                <Search size={18} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search 106+ faculty, sessions, or workshops"
                  placeholder="Talks, faculty or workshops"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </label>

              {searchResults.length > 0 && (
                <ul className="tana-search-results" role="listbox">
                  {searchResults.map((res, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => onNavigate(res.target, res.filterQuery)}
                      >
                        <strong>{res.label}</strong>
                        <span>{res.category}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="tana-section tana-shell" data-reveal="experience" aria-label="Welcome message from organising leadership">
        <div className="tana-experience-grid">
          <div className="switch-panels">
            {LEADERSHIP_MESSAGES.map((item, idx) => (
              <img key={item.id} className="leader-portrait" src={item.image} alt={item.name} aria-hidden={idx !== leaderIdx} />
            ))}
          </div>
          <div className="tana-experience-right">
            <div className="tana-quote-block">
              <p className="eyebrow">2026 welcome letters</p>
              <h2>From the organisers</h2>
              <div className="switch-panels">
                {LEADERSHIP_MESSAGES.map((item, idx) => (
                  <div key={item.id} aria-hidden={idx !== leaderIdx}>
                    <p className="tana-quote-body">{item.paragraphs[1]}</p>
                    <span className="tana-quote-author">— {item.name}, {item.role}</span>
                  </div>
                ))}
              </div>
              <div className="tana-quote-meta-row">
                <div className="tana-quote-switch">
                  {LEADERSHIP_MESSAGES.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      className={idx === leaderIdx ? 'is-active' : ''}
                      aria-pressed={idx === leaderIdx}
                      onClick={() => setLeaderIdx(idx)}
                    >
                      {item.name}
                    </button>
                  ))}
                  <button type="button" onClick={() => onOpenMessage(leader)}>
                    Full letter <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="tana-section tana-shell" data-reveal="venue" aria-label="About the venue">
        <div className="tana-venue-head">
          <div>
            <h2 className="tana-gold-title">The conference venue</h2>
            <p className="tana-venue-intro">
              Set along Samudra Beach in Kovalam and the tranquil Neyyar estuary in Poovar,
              Keralam hosts both the <strong>{EVENT_2027.title}</strong> and the residential{' '}
              <strong>{EVENT_2027.petTitle}</strong>.
            </p>
          </div>
        </div>

        <div className="tana-venue-grid">
          <div className="tana-venue-info-card">
            <div className="tana-venue-photo">
              <img
                src="/images/hotel-udayasamudra.jpg"
                alt="Hotel Udayasamudra Leisure Beach Hotel at Kovalam illuminated beside the pool"
              />
            </div>
            <div className="tana-venue-copy">
              <p className="tana-event-lead">
                <span className="tana-inline-coral">{EVENT_2027.mainVenue}</span> ({EVENT_2027.mainDates})
                serves as the main congress venue, preceded by the residential{' '}
                <span className="tana-inline-coral">{EVENT_2027.petTitle}</span> at{' '}
                {EVENT_2027.petVenue} ({EVENT_2027.petDates}).
              </p>
              <p className="tana-event-sub">
                {EVENT_2027.hosts} · Thiruvananthapuram International Airport (TRV) is approximately
                15 km from Kovalam, offering seamless coastal access for national and international
                faculty.
              </p>
              <div className="tana-spotlight-actions">
                <button
                  type="button"
                  className="tana-dark-cta"
                  onClick={() => onNavigate('venue')}
                >
                  VIEW VENUE &amp; TRAVEL GUIDE
                </button>
                <a
                  href="https://maps.google.com/?q=Hotel+Udayasamudra+Leisure+Beach+Hotel+Kovalam"
                  target="_blank"
                  rel="noreferrer"
                  className="tana-outline-cta"
                >
                  OPEN IN GOOGLE MAPS <ExternalLink size={14} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          <div className="tana-venue-map-card">
            <iframe
              title="Map showing Hotel Udayasamudra Leisure Beach Hotel, Kovalam, Thiruvananthapuram"
              src="https://maps.google.com/maps?q=Hotel%20Udayasamudra%20Leisure%20Beach%20Hotel%20Kovalam%20Kerala&t=&z=14&ie=UTF8&iwloc=&output=embed"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="tana-venue-map-frame"
            />
            <div className="tana-venue-map-caption">
              <span>
                <MapPin size={14} aria-hidden="true" /> Hotel Udayasamudra, GV Raja Road, Kovalam,
                Thiruvananthapuram, Keralam 695527
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="tana-section tana-shell" data-reveal="faq" aria-label="Frequently asked questions">
        <div className="tana-faq-grid tana-faq-no-image">
          <div className="tana-faq-title-col">
            <h2 className="tana-faq-big-title">
              Frequently asked questions
            </h2>
            <p className="tana-faq-sub">
              Key dates, venue logistics, workshop tracks, and 2026 reference archives for delegates
              planning their trip to Keralam.
            </p>
            <div className="tana-faq-title-footer">
              <button
                type="button"
                className="tana-faq-flyer-link"
                onClick={onOpenPoster}
              >
                View Official 2027 Keralam Announcement Poster <ArrowRight size={15} />
              </button>
            </div>
          </div>

          <div className="tana-faq-list">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div
                  key={item.id}
                  className={`tana-faq-item ${isOpen ? 'is-open' : ''}`}
                >
                  <button
                    type="button"
                    className="tana-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                  >
                    <span>{item.question}</span>
                    <Plus className="tana-faq-icon" size={18} aria-hidden="true" />
                  </button>
                  <div
                    className={`tana-faq-answer-wrap ${isOpen ? 'is-open' : ''}`}
                    aria-hidden={!isOpen}
                  >
                    <div className="tana-faq-answer-inner">
                      <p className="tana-faq-answer">{item.answer}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
