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
          <PageMascot pose="doctor" />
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
          className="tana-venue-grid"
          style={{
            background: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
            borderRadius: '16px',
            padding: '28px',
            marginTop: 0,
            alignItems: 'center',
          }}
        >
          <div>
            <h2 className="section-h2" style={{ marginBottom: '10px' }}>Workshop Tracks</h2>
            <p style={{ color: 'var(--muted)', fontSize: '15px', maxWidth: '68ch' }}>
              Detailed schedules for the PET Programme and clinical workshops are <Tba />.
            </p>
          </div>
          <div style={{ borderRadius: '12px', overflow: 'hidden' }}>
            <img
              src="/images/generated/spotlight-4.jpg"
              loading="lazy"
              alt="Continuous glucose monitoring sensor and insulin pump technology for pediatric diabetes workshops"
              style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover', display: 'block' }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
