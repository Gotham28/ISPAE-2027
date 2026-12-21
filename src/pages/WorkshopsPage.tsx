import { useEffect, useState } from 'react';
import { PageMascot } from '../components/PageMascot';
import { ProvenanceBadge } from '../components/ProvenanceBadge';
import { EVENT_2027 } from '../data/conference';
import { WORKSHOPS_2026 } from '../data/programme';

interface WorkshopsPageProps {
  initialTrackId?: string;
}

export function WorkshopsPage({ initialTrackId = '' }: WorkshopsPageProps) {
  const [activeId, setActiveId] = useState(() => {
    const match = WORKSHOPS_2026.find((w) => w.id === initialTrackId);
    return match ? match.id : WORKSHOPS_2026[0].id;
  });

  useEffect(() => {
    if (!initialTrackId) return;
    const match = WORKSHOPS_2026.find((w) => w.id === initialTrackId);
    if (match) setActiveId(match.id);
  }, [initialTrackId]);
  const track = WORKSHOPS_2026.find((w) => w.id === activeId) ?? WORKSHOPS_2026[0];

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
              <ProvenanceBadge collection="EVENT_2027" />
            </div>
          </div>
          <div>
            <p>
              In 2027, the residential <strong>{EVENT_2027.petSubtitle}</strong> takes place at{' '}
              <strong>{EVENT_2027.petVenue}</strong> from <strong>{EVENT_2027.petDates}</strong>.
              Inspect the three hands-on clinical workshops from <strong>ispae2026.com</strong>{' '}
              below as our reference workshop format.
            </p>
          </div>
        </div>

        <div className="subpage-banner-media">
          <img
            src="/images/generated/spotlight-2.jpg"
            alt="Poovar Island Resort estuary and waterfront training pavilions in Kerala"
          />
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: '48px' }}>
        <div className="filter-bar">
          <div className="segmented-pills" role="tablist" aria-label="Select workshop track">
            {WORKSHOPS_2026.map((w) => (
              <button
                key={w.id}
                type="button"
                role="tab"
                aria-selected={w.id === activeId}
                className={`seg-pill ${w.id === activeId ? 'is-active' : ''}`}
                onClick={() => setActiveId(w.id)}
              >
                {w.number}: {w.title.replace('Workshop on ', '')}
              </button>
            ))}
          </div>
          <span className="pill-badge">{track.timeWindow}</span>
          <ProvenanceBadge collection="WORKSHOPS_2026" />
        </div>

        <div
          key={track.id}
          className="selection-content"
          style={{
            background: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
            padding: '28px 32px',
            marginBottom: '24px',
          }}
        >
          <h2 className="section-h2" style={{ marginBottom: '6px' }}>{track.title}</h2>
          <span className="meta-subline">{track.number} · Curriculum</span>
          <p style={{ marginTop: '8px', color: 'var(--muted)' }}>{track.subtitle}</p>
        </div>

        <div key={`sessions-${track.id}`} className="session-list selection-content">
          {track.segments.map((seg, i) => (
            <article key={i} className="session-row">
              <div className="session-time">{seg.time}</div>
              <div>
                <h3 style={{ fontSize: '20px', fontWeight: 700 }}>{seg.title}</h3>
                {seg.speakers && (
                  <p className="session-meta-line">
                    <strong>Faculty:</strong> {seg.speakers}
                  </p>
                )}
                {seg.details && seg.details.length > 0 && (
                  <div className="session-talks">
                    {seg.details.map((d, j) => (
                      <div key={j} className="session-talk-item">
                        <span>
                          <strong>{d.label}</strong>
                        </span>
                        <span className="session-talk-speaker" style={{ whiteSpace: 'normal', textAlign: 'right' }}>
                          {d.leads}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
