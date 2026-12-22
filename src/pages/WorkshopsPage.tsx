import { PageMascot } from '../components/PageMascot';
import { Tba } from '../components/Tba';
import { EVENT_2027 } from '../data/conference';

interface WorkshopsPageProps {
  initialTrackId?: string;
}

export function WorkshopsPage(_props: WorkshopsPageProps) {
  void _props;
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="present" />
          <div>
            <h1>PET &amp; Clinical Workshops</h1>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">
                {EVENT_2027.petDates} · {EVENT_2027.petVenue}
              </span>
            </div>
          </div>
          <div>
            <p>
              The residential <strong>{EVENT_2027.petSubtitle}</strong> takes place at{' '}
              <strong>{EVENT_2027.petVenue}</strong> from <strong>{EVENT_2027.petDates}</strong>.
              Detailed workshop tracks, topics, and eligibility will be announced shortly.
            </p>
          </div>
        </div>

        <div className="subpage-banner-media">
          <img
            src="/images/generated/spotlight-2.jpg"
            alt="Poovar Island Resort estuary and waterfront training pavilions in Keralam"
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
          <h2 className="section-h2" style={{ marginBottom: '10px' }}>Workshop Tracks</h2>
          <p style={{ color: 'var(--muted)', fontSize: '15px', maxWidth: '68ch' }}>
            Detailed schedules for the PET Programme and clinical workshops are <Tba />.
          </p>
        </div>
      </section>
    </div>
  );
}
