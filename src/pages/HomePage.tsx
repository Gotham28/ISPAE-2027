import { useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { Associations } from '../components/Associations';
import { Hero } from '../components/Hero';
import { ClosingMark, ExploreDeck, VenueScene, VenuesRoute } from '../components/KeralaScenes';
import { OrganisingCommittee } from '../components/OrganisingCommittee';
import { AboutCity, Countdown, StatsBand, WelcomeMessage } from '../components/LandingSections';
import { TripInvite } from '../components/TripPlanner';
import { UnniShow } from '../components/UnniShow';
import { EVENT_2027, FAQ_ITEMS } from '../data/conference';
import type { PageView } from '../components/Header';

interface HomePageProps {
  onNavigate: (view: PageView, query?: string) => void;
  onOpenPoster: () => void;
  onOpenHotel?: () => void;
}

export function HomePage({ onNavigate, onOpenPoster, onOpenHotel }: HomePageProps) {
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  return (
    <>
      <Hero onNavigate={onNavigate} />
      <Countdown onNavigate={onNavigate} />
      <Associations />
      <UnniShow />
      <WelcomeMessage />
      <OrganisingCommittee onSeeAll={() => onNavigate('faculty')} />
      <ExploreDeck onNavigate={onNavigate} onOpenHotel={onOpenHotel} />
      <VenuesRoute />
      <VenueScene onNavigate={onNavigate} onOpenHotel={onOpenHotel} />
      <StatsBand />
      <section className="meeting-intro tana-shell" aria-label="Conference dates">
        <div>
          <p className="eyebrow">{EVENT_2027.petDates}</p>
          <h2>PET School</h2>
          <p>Three-day residential training at {EVENT_2027.petVenue}. {EVENT_2027.petDetails}</p>
          <button onClick={() => onNavigate('pet')}>Explore training <ArrowRight size={16} /></button>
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
          <p>View submission dates, review criteria and presenter requirements.</p>
          <button onClick={() => onNavigate('abstracts')}>Abstract updates <ArrowRight size={16} /></button>
        </div>
      </section>
      <AboutCity onNavigate={onNavigate} />
      <TripInvite />

      <section className="tana-section tana-shell" data-reveal="faq" aria-label="Frequently asked questions">
        <div className="tana-faq-grid tana-faq-no-image">
          <div className="tana-faq-title-col">
            <h2 className="tana-faq-big-title">
              Frequently asked questions
            </h2>
            <p className="tana-faq-sub">
              Key dates, venue logistics, and workshop tracks for delegates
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
      <ClosingMark onNavigate={onNavigate} />
    </>
  );
}
