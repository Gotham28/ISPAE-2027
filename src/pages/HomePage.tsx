import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Plus,
  Search,
} from 'lucide-react';
import { Hero } from '../components/Hero';
import { MascotSwing } from '../components/MascotSwing';
import { ClosingMark, ExploreDeck, VenueScene, VenuesRoute } from '../components/KeralaScenes';
import { OrganisingCommittee } from '../components/OrganisingCommittee';
import { ProvenanceBadge } from '../components/ProvenanceBadge';
import { AboutCity, Countdown, StatsBand, WelcomeMessage } from '../components/LandingSections';
import { EVENT_2027, FAQ_ITEMS } from '../data/conference';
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
}

export function HomePage({ onNavigate, onOpenPoster }: HomePageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  const guests = useMemo(
    () => [...PATRONS_AND_LEADERSHIP, ...INTERNATIONAL_FACULTY],
    [],
  );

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
          category: 'Faculty',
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
      <Countdown onNavigate={onNavigate} />
      <MascotSwing />
      <WelcomeMessage />
      <OrganisingCommittee />
      <VenuesRoute />
      <ExploreDeck onNavigate={onNavigate} />
      <VenueScene onNavigate={onNavigate} />
      <StatsBand />
      <section className="meeting-intro tana-shell" aria-label="Conference dates">
        <div>
          <p className="eyebrow">{EVENT_2027.petDates}</p>
          <h2>PET programme</h2>
          <ProvenanceBadge collection="EVENT_2027" />
          <p>Pediatric Endocrinology Training at {EVENT_2027.petVenue}</p>
          <button onClick={() => onNavigate('workshops')}>Explore training <ArrowRight size={16} /></button>
        </div>
        <div>
          <p className="eyebrow">{EVENT_2027.mainDates}</p>
          <h2>Biennial meeting</h2>
          <p>{EVENT_2027.mainVenueFull}</p>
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
        <ProvenanceBadge collection={['PATRONS_AND_LEADERSHIP', 'INTERNATIONAL_FACULTY']} />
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


      <AboutCity onNavigate={onNavigate} />

      <section className="tana-section tana-shell" data-reveal="banner" aria-label="Search sessions and faculty">
        <div className="tana-search-banner">
          <ProvenanceBadge collection={['DAY_1_PROGRAMME', 'DAY_2_PROGRAMME', 'WORKSHOPS_2026', 'NATIONAL_FACULTY_2026']} />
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


      <section className="tana-section tana-shell" data-reveal="faq" aria-label="Frequently asked questions">
        <div className="tana-faq-grid tana-faq-no-image">
          <div className="tana-faq-title-col">
            <h2 className="tana-faq-big-title">
              Frequently asked questions
            </h2>
            <ProvenanceBadge collection="FAQ_ITEMS" />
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
      <ClosingMark />
    </>
  );
}
