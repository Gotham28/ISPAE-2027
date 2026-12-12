import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  MapPin,
  Minus,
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
  heroReady: boolean;
  onNavigate: (view: PageView, query?: string) => void;
  onOpenPoster: () => void;
  onOpenMessage: (msg: LeadershipMessage) => void;
}

const GUEST_TINT_CLASSES = [
  'tint-olive',
  'tint-lime',
  'tint-coral',
  'tint-teal',
  'tint-coral',
  'tint-teal',
  'tint-amber',
  'tint-lime',
];

export function HomePage({ heroReady, onNavigate, onOpenPoster, onOpenMessage }: HomePageProps) {
  const [placeIdx, setPlaceIdx] = useState(0);
  const [isPlacePaused, setIsPlacePaused] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  useEffect(() => {
    if (isPlacePaused) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    const timer = window.setInterval(() => {
      setPlaceIdx((prev) => (prev + 1) % KERALA_DESTINATIONS.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isPlacePaused, placeIdx]);

  const guests = useMemo(
    () => [...PATRONS_AND_LEADERSHIP, ...INTERNATIONAL_FACULTY],
    [],
  );

  const activePlace = KERALA_DESTINATIONS[placeIdx] ?? KERALA_DESTINATIONS[0];
  const leader = LEADERSHIP_MESSAGES[0];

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
      <div className="tana-curtain-stage">
        <Hero heroReady={heroReady} onRegister={() => onNavigate('contact')} />

        {/* Section 2: Margin-to-Margin Compact Guest Portraits (Anchored directly underneath landing curtain) */}
        <section
          id="guests"
          className="tana-section tana-shell"
          data-reveal="guests"
          aria-label="Invited guests and patrons"
        >
        <div className="tana-guests-header">
          <div className="tana-guests-title-wrap">
            <h2 className="tana-guests-title">INVITED GUESTS</h2>
            <img
              src="/images/mascot/mascot-wave.png"
              alt=""
              aria-hidden="true"
              className="tana-guests-header-mascot tana-mascot-wave"
            />
          </div>
          <p className="tana-guests-intro">
            Leading pediatric endocrinologists, patrons, and international faculty joining Keralam
            to advance clinical care, research, and collaboration. Select any portrait to explore
            their profile.
          </p>
        </div>

        <div className="tana-guests-grid">
          {guests.map((person, idx) => (
            <button
              key={person.name}
              type="button"
              className={`tana-guest-card ${GUEST_TINT_CLASSES[idx % GUEST_TINT_CLASSES.length]}`}
              style={{ '--item-idx': idx } as CSSProperties}
              onClick={() => onNavigate('faculty', person.name)}
              aria-label={`View ${person.name}, ${person.role}`}
            >
              {person.image && (
                <img src={person.image} alt={person.name} className="tana-guest-photo" />
              )}
              <span className="tana-guest-wash" aria-hidden="true" />
              <span className="tana-guest-hover-scrim" aria-hidden="true" />
              <span className="tana-guest-hover-role" aria-hidden="true">
                {person.role}
              </span>
              <strong className="tana-guest-hover-name" aria-hidden="true">
                {person.name}
              </strong>
            </button>
          ))}
        </div>
        </section>
      </div>

      {/* Section 3: Explore Keralam */}
      <section
        className="tana-section tana-shell"
        data-reveal="trivandrum"
        aria-label="Explore Keralam"
      >
        <div className="tana-trivandrum-head">
          <div>
            <h2 className="tana-trivandrum-title">EXPLORE KERALAM</h2>
            <p className="tana-trivandrum-sub">
              Curated coastal landmarks, tranquil backwaters, royal palaces, and Western Ghats
              escapes around Kovalam and Thiruvananthapuram for ISPAE 2027 delegates.
            </p>
          </div>
          <div className="tana-trivandrum-head-actions">
            <img
              src="/images/mascot/mascot-explore.png"
              alt=""
              aria-hidden="true"
              className="tana-mascot-inline tana-mascot-explore"
            />
            <button
              type="button"
              className="tana-outline-cta"
              onClick={() => onNavigate('venue')}
            >
              EXPLORE VENUE &amp; TRAVEL <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>

        <article
          className="tana-trivandrum-stage"
          onMouseEnter={() => setIsPlacePaused(true)}
          onMouseLeave={() => setIsPlacePaused(false)}
          onFocusCapture={() => setIsPlacePaused(true)}
          onBlurCapture={() => setIsPlacePaused(false)}
        >
          <div className="tana-trivandrum-stage-media">
            <img
              key={activePlace.id}
              src={activePlace.image}
              alt={activePlace.name}
              className="tana-trivandrum-slide-media"
            />
          </div>

          <div className="tana-trivandrum-stage-body">
            <div key={activePlace.id} className="tana-trivandrum-slide-copy">
              <div className="tana-trivandrum-meta">
                <span className="tana-trivandrum-cat">{activePlace.category}</span>
                <span className="tana-trivandrum-dist">
                  <MapPin size={14} aria-hidden="true" />
                  {activePlace.distance}
                </span>
              </div>

              <h3>{activePlace.name}</h3>
              <p>{activePlace.description}</p>

              <dl className="tana-trivandrum-details">
                <div>
                  <dt>Distance from Hotel</dt>
                  <dd>{activePlace.distanceFromHotel}</dd>
                </div>
                <div>
                  <dt>What to See</dt>
                  <dd>{activePlace.whatToSee}</dd>
                </div>
                <div>
                  <dt>How to Get There</dt>
                  <dd>{activePlace.howToGetThere}</dd>
                </div>
              </dl>
            </div>

            <div className="tana-trivandrum-controls">
              <div className="tana-trivandrum-dots" role="tablist" aria-label="Choose destination">
                {KERALA_DESTINATIONS.map((place, idx) => {
                  const active = idx === placeIdx;
                  return (
                    <button
                      key={place.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`Show ${place.name}`}
                      className={`tana-trivandrum-dot ${active ? 'is-active' : ''}`}
                      onClick={() => setPlaceIdx(idx)}
                    />
                  );
                })}
              </div>

              <div className="tana-trivandrum-arrows">
                <button
                  type="button"
                  className="tana-trivandrum-arrow-btn"
                  aria-label="Previous place"
                  onClick={() =>
                    setPlaceIdx(
                      (prev) => (prev - 1 + KERALA_DESTINATIONS.length) % KERALA_DESTINATIONS.length,
                    )
                  }
                >
                  <ArrowLeft size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="tana-trivandrum-arrow-btn is-next"
                  aria-label="Next place"
                  onClick={() =>
                    setPlaceIdx((prev) => (prev + 1) % KERALA_DESTINATIONS.length)
                  }
                >
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* Section 4: Full-Width Search Banner (Generated Auditorium Dark Backdrop) */}
      <section className="tana-section tana-shell" data-reveal="banner" aria-label="Search sessions and faculty">
        <div className="tana-search-banner">
          <div className="tana-search-banner-media" aria-hidden="true">
            <img
              src="/images/generated/banner-search.jpg"
              alt=""
              className="tana-search-banner-bg"
            />
          </div>

          <h2 className="tana-banner-top-title">UNCOVER EVERY SESSION</h2>

          <div className="tana-banner-mid-right">
            <img
              src="/images/mascot/mascot-search.png"
              alt=""
              aria-hidden="true"
              className="tana-mascot-banner"
            />
            <span>
              SEARCH
              <br />
              FACULTY &amp; TOPICS
            </span>
          </div>

          <div className="tana-banner-bottom">
            <div className="tana-banner-suits">
              FIND YOUR
              <br />
              SESSION —
            </div>

            <div className="tana-banner-search-wrap">
              <div className="tana-banner-input-box">
                <Search size={18} />
                <input
                  type="search"
                  aria-label="Search 106+ faculty, sessions, or workshops"
                  placeholder="Search 106+ faculty, sessions, or workshops..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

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

      {/* Section 5: Leadership Quote */}
      <section className="tana-section tana-shell" data-reveal="experience" aria-label="Welcome message from organising leadership">
        <div className="tana-experience-grid">
          <div className="tana-experience-left">
            <h2 className="tana-coral-over tana-coral-top">FROM OUR</h2>
            <div className="tana-portrait-placeholder">
              <img
                src="/images/generated/testimonial-portrait.jpg"
                alt="Editorial black-and-white portrait representing ISPAE organising leadership"
              />
            </div>
            <div className="tana-coral-over tana-coral-bottom" aria-hidden="true">
              ORGANISING
              <br />
              LEADERSHIP
            </div>
          </div>

          <div className="tana-experience-right tana-experience-quote-center">
            <div className="tana-quote-block">
              <div className="tana-quote-top-row">
                <span className="tana-quote-mark" aria-hidden="true">
                  “
                </span>
                <img
                  src="/images/mascot/mascot-present.png"
                  alt=""
                  aria-hidden="true"
                  className="tana-mascot-inline tana-mascot-present"
                />
              </div>
              <p className="tana-quote-body">{leader.paragraphs[1]}</p>
              <div className="tana-quote-meta-row">
                <span className="tana-quote-author">— {leader.name}, {leader.role}</span>
                <div className="tana-quote-switch">
                  <button type="button" onClick={() => onOpenMessage(leader)}>
                    Full letter <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 6: About the Venue + Interactive Map */}
      <section className="tana-section tana-shell" data-reveal="venue" aria-label="About the venue">
        <div className="tana-venue-head">
          <div>
            <h2 className="tana-gold-title">ABOUT THE VENUE</h2>
            <p className="tana-venue-intro">
              Set along Samudra Beach in Kovalam and the tranquil Neyyar estuary in Poovar,
              Keralam hosts both the <strong>{EVENT_2027.title}</strong> and the residential{' '}
              <strong>{EVENT_2027.petTitle}</strong>.
            </p>
          </div>
          <img
            src="/images/mascot/mascot-namaste.png"
            alt=""
            aria-hidden="true"
            className="tana-mascot-inline tana-mascot-namaste"
          />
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

      {/* Section 7: Frequent Questions (No photo) */}
      <section className="tana-section tana-shell" data-reveal="faq" aria-label="Frequently asked questions">
        <div className="tana-faq-grid tana-faq-no-image">
          <div className="tana-faq-title-col">
            <h2 className="tana-faq-big-title">
              FREQUENT
              <br />
              QUESTIONS
            </h2>
            <p className="tana-faq-sub">
              Key dates, venue logistics, workshop tracks, and 2026 reference archives for delegates
              planning their trip to Keralam.
            </p>
            <div className="tana-faq-title-footer">
              <img
                src="/images/mascot/mascot-laptop.png"
                alt=""
                aria-hidden="true"
                className="tana-mascot-inline"
              />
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
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqId === item.id;
              return (
                <div
                  key={item.id}
                  className={`tana-faq-item ${isOpen ? 'is-open' : ''}`}
                  style={{ '--item-idx': idx } as CSSProperties}
                >
                  <button
                    type="button"
                    className="tana-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                  >
                    <span>{item.question}</span>
                    <span className="tana-faq-icon" aria-hidden="true">
                      {isOpen ? <Minus size={18} /> : <Plus size={18} />}
                    </span>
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
