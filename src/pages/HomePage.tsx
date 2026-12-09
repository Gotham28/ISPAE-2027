import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowRight, Minus, Plus, Search } from 'lucide-react';
import { Hero } from '../components/Hero';
import {
  EVENT_2027,
  FAQ_ITEMS,
  LEADERSHIP_MESSAGES,
  SPOTLIGHT_TRACKS,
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

const SPOTLIGHT_DURATION_MS = 6000;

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
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [spotlightPaused, setSpotlightPaused] = useState(false);
  const [leaderIdx, setLeaderIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  useEffect(() => {
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || spotlightPaused) return;

    const timer = window.setInterval(() => {
      setSpotlightIdx((prev) => (prev + 1) % SPOTLIGHT_TRACKS.length);
    }, SPOTLIGHT_DURATION_MS);

    return () => window.clearInterval(timer);
  }, [spotlightPaused, spotlightIdx]);

  const guests = useMemo(
    () => [...PATRONS_AND_LEADERSHIP, ...INTERNATIONAL_FACULTY],
    [],
  );

  const spotlight = SPOTLIGHT_TRACKS[spotlightIdx] ?? SPOTLIGHT_TRACKS[0];
  const leader = LEADERSHIP_MESSAGES[leaderIdx] ?? LEADERSHIP_MESSAGES[0];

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

  const highlightPhrase = (text: string, phrase: string) => {
    const idx = text.toLowerCase().indexOf(phrase.toLowerCase());
    if (idx === -1) return text;
    return (
      <>
        {text.slice(0, idx)}
        <span className="tana-inline-lime">{text.slice(idx, idx + phrase.length)}</span>
        {text.slice(idx + phrase.length)}
      </>
    );
  };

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
          <h2 className="tana-guests-title">
            <span className="tana-reveal-line" style={{ '--line-idx': 0 } as CSSProperties}>
              INVITED
            </span>
            <span className="tana-reveal-line" style={{ '--line-idx': 1 } as CSSProperties}>
              GUESTS
            </span>
          </h2>
          <p className="tana-guests-intro">
            Patrons, advisors, organisers, and international faculty shaping pediatric endocrine
            care — hover any portrait to preview details from our <strong>ispae2026.com</strong>{' '}
            roster.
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

      {/* Section 3: Decluttered Auto-Advancing Track Showcase with Side Progress Bar */}
      <section
        className="tana-section tana-shell"
        data-reveal="spotlight"
        aria-label="Scientific spotlight"
        onMouseEnter={() => setSpotlightPaused(true)}
        onMouseLeave={() => setSpotlightPaused(false)}
        onFocusCapture={() => setSpotlightPaused(true)}
        onBlurCapture={() => setSpotlightPaused(false)}
      >
        <div className="tana-spotlight-head-row">
          <div>
            <h2 className="tana-spotlight-title">
              {spotlight.headlineTop} {spotlight.headlineBottom}
            </h2>
            <p className="tana-spotlight-subline">
              Track 0{spotlightIdx + 1} / 0{SPOTLIGHT_TRACKS.length} · {spotlight.venueMeta}
            </p>
          </div>
        </div>

        <div className="tana-track-strip" role="tablist" aria-label="Select conference track">
          {SPOTLIGHT_TRACKS.map((track, idx) => {
            const active = idx === spotlightIdx;
            return (
              <button
                key={track.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={track.thumbLabel}
                className={`tana-track-card ${active ? 'is-active' : ''}`}
                style={{ '--item-idx': idx } as CSSProperties}
                onClick={() => setSpotlightIdx(idx)}
              >
                <div className="tana-track-thumb">
                  <img src={track.placeholderImage} alt={track.thumbLabel} />
                </div>
                <div className="tana-track-meta">
                  <span className="tana-track-num">0{idx + 1}</span>
                  <strong>{track.thumbLabel}</strong>
                </div>
              </button>
            );
          })}
        </div>

        <div className="tana-spotlight-stage tana-spotlight-swap">
          <div className="tana-spotlight-feature">
            <div className="tana-spotlight-feature-media">
              <img
                src={spotlight.placeholderImage}
                alt={`${spotlight.headlineTop} ${spotlight.headlineBottom}`}
              />
              <div className="tana-spotlight-media-bar">
                <span>{spotlight.venueMeta}</span>
              </div>
            </div>
          </div>

          <div className="tana-spotlight-details">
            <div className="tana-spotlight-copy">
              <p>{spotlight.leadPara1}</p>
              <p>{highlightPhrase(spotlight.leadPara2, spotlight.highlightTerm)}</p>
            </div>

            <aside className="tana-dyk-box">
              <h3>{spotlight.didYouKnowTitle}</h3>
              <p>{spotlight.didYouKnowBody}</p>
            </aside>

            <div className="tana-spotlight-actions">
              <button
                type="button"
                className="tana-dark-cta"
                onClick={() => onNavigate(spotlight.targetView)}
              >
                {spotlight.ctaLabel}
              </button>
              <button
                type="button"
                className="tana-outline-cta"
                onClick={onOpenPoster}
              >
                VIEW OFFICIAL 2027 FLYER
              </button>
            </div>
          </div>

          <div
            className="tana-spotlight-progress-col"
            aria-label="Automatic track rotation progress"
          >
            <span className="tana-spotlight-progress-num tabular">
              0{spotlightIdx + 1}
            </span>
            <div className="tana-spotlight-progress-track">
              <span
                key={spotlightIdx}
                className={`tana-spotlight-progress-fill ${spotlightPaused ? 'is-paused' : ''}`}
                style={{ '--spotlight-dur': `${SPOTLIGHT_DURATION_MS}ms` } as CSSProperties}
              />
            </div>
            <span className="tana-spotlight-progress-total tabular">
              0{SPOTLIGHT_TRACKS.length}
            </span>
          </div>
        </div>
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

      {/* Section 5: Leadership Quote (Generated B&W Portrait) & Event Summary (Hotel Udayasamudra) */}
      <section className="tana-section tana-shell" data-reveal="experience" aria-label="Welcome message and event summary">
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

          <div className="tana-experience-right">
            <div className="tana-quote-block">
              <span className="tana-quote-mark" aria-hidden="true">
                “
              </span>
              <p className="tana-quote-body">{leader.paragraphs[1]}</p>
              <div className="tana-quote-meta-row">
                <span className="tana-quote-author">— {leader.name}, {leader.role}</span>
                <div className="tana-quote-switch">
                  {LEADERSHIP_MESSAGES.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      className={idx === leaderIdx ? 'is-active' : ''}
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

            <div className="tana-event-divider" />

            <div className="tana-event-spotlight">
              <h3 className="tana-gold-title">WHAT&apos;S THE EVENT</h3>
              <div className="tana-event-head-wrap">
                <div className="tana-event-inset">
                  <img
                    src="/images/hotel-udayasamudra.jpg"
                    alt="Hotel Udayasamudra Leisure Beach Resort at Kovalam illuminated beside the pool"
                  />
                </div>
                <p className="tana-event-lead">
                  In October 2027, Keralam hosts the{' '}
                  <span className="tana-inline-coral">{EVENT_2027.title}</span> at{' '}
                  {EVENT_2027.mainVenue} ({EVENT_2027.mainDates}), preceded by the residential{' '}
                  <span className="tana-inline-coral">{EVENT_2027.petTitle}</span> at{' '}
                  {EVENT_2027.petVenue} ({EVENT_2027.petDates}).
                </p>
              </div>

              <p className="tana-event-sub">
                {EVENT_2027.hosts} — this biennial gathering builds upon the evidence-based clinical
                workshops, ISPAE guidelines, orations, and collaborative research traditions preserved
                from{' '}
                <button
                  type="button"
                  className="tana-inline-link"
                  onClick={() => onNavigate('venue')}
                >
                  ispae2026.com &amp; Kovalam venue guide
                </button>
                .
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 6: Frequent Questions + Generated Kovalam Vertical Photography */}
      <section className="tana-section tana-shell" data-reveal="faq" aria-label="Frequently asked questions">
        <div className="tana-faq-grid">
          <div className="tana-faq-left">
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

            <h2 className="tana-faq-big-title">
              FREQUENT
              <br />
              QUESTIONS
            </h2>
          </div>

          <div className="tana-faq-right">
            <div className="tana-faq-poster-frame">
              <img
                src="/images/generated/faq-vertical.jpg"
                alt="Golden-hour view of Kovalam coastal cliffwalk and lighthouse bordered by coconut palms"
              />
            </div>
            <button
              type="button"
              className="tana-faq-flyer-link"
              onClick={onOpenPoster}
            >
              View Official 2027 Keralam Announcement Poster <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
