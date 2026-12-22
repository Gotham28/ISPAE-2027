import { ArrowRight } from 'lucide-react';
import { Tba } from '../components/Tba';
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <h1>Scientific Programme</h1>
              <img
                src="/images/mascot/mascot-doctor.png"
                alt=""
                aria-hidden="true"
                className="tana-mascot-inline tana-mascot-doctor"
              />
            </div>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">
                {EVENT_2027.mainDates} · {EVENT_2027.mainVenue}
              </span>
            </div>
          </div>
          <div>
            <p>
              The 2027 Keralam scientific programme is being curated by KAPE &amp; IAP TVM.
              Sessions, timings, and speakers will be published here once confirmed.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '16px' }}>
              <button
                type="button"
                className="btn-lime"
                onClick={() => onNavigate('workshops')}
              >
                PET &amp; Workshops <ArrowRight size={16} aria-hidden="true" />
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

      <section className="tana-section" style={{ paddingTop: '48px' }}>
        <div
          style={{
            background: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
            borderRadius: '14px',
            padding: '32px',
          }}
        >
          <h2 className="section-h2" style={{ marginBottom: '10px' }}>Detailed Schedule</h2>
          <p style={{ color: 'var(--muted)', fontSize: '15px', maxWidth: '68ch' }}>
            The full three-day scientific schedule for {EVENT_2027.mainDates} at{' '}
            {EVENT_2027.mainVenue} is <Tba />.
          </p>
        </div>
      </section>
    </div>
  );
}
