import { ArrowRight } from 'lucide-react';
import { PageMascot } from '../components/PageMascot';
import { Schedule } from '../components/Planner';
import { EVENT_2027 } from '../data/conference';
import type { PageView } from '../components/Header';

interface ProgrammePageProps {
  onNavigate: (view: PageView) => void;
  initialQuery?: string;
}

export function ProgrammePage({ onNavigate }: ProgrammePageProps) {
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <div>
            <PageMascot pose="scroll" />
            <h1>Scientific Programme</h1>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">
                {EVENT_2027.mainDates} · {EVENT_2027.mainVenue}
              </span>
            </div>
          </div>
          <div>
            <p>
              The scientific schedule is currently being finalized. The organising team is compiling
              a state-of-the-art agenda for ISPAE 2027. We will be sharing the full schedule very soon. Stay tuned!
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '16px' }}>
              <button
                type="button"
                className="btn-lime"
                onClick={() => onNavigate('pet')}
              >
                PET programme <ArrowRight size={16} aria-hidden="true" />
              </button>
              <button type="button" className="btn-lime" onClick={() => onNavigate('workshops')}>
                Clinical Workshops <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="subpage-banner-media">
          <img
            src="/images/generated/spotlight-1.jpg"
            alt="Sunlit coastal medical congress auditorium hall in Kovalam, Keralam"
          />
        </div>
      </section>

      <Schedule />
    </div>
  );
}
