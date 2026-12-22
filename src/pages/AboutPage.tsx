import { Download, ExternalLink } from 'lucide-react';
import { PageMascot } from '../components/PageMascot';
import { DOWNLOADS_LIST, EVENT_2027 } from '../data/conference';

interface AboutPageProps {
  onOpenPoster: () => void;
}

export function AboutPage({ onOpenPoster }: AboutPageProps) {
  const downloads = DOWNLOADS_LIST.filter((dl) => dl.id === 'poster-2027');
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="search" />
          <div>
            <h1>About ISPAE 2027 &amp; Downloads</h1>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">{EVENT_2027.hosts}</span>
            </div>
          </div>
          <div>
            <p>
              Official conference poster and announcements for the{' '}
              <strong>{EVENT_2027.title}</strong> in Kovalam and Poovar, Thiruvananthapuram,
              Keralam.
            </p>
          </div>
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: '48px' }}>
        <div className="tana-faq-grid" style={{ gridTemplateColumns: '0.82fr 1.18fr' }}>
          <div style={{ border: '1px solid var(--border)', padding: '14px', background: 'var(--surface-subtle)' }}>
            <button
              type="button"
              style={{ border: 'none', padding: 0, width: '100%', cursor: 'pointer', background: 'none' }}
              onClick={onOpenPoster}
              aria-label="Enlarge 2027 Announcement Poster"
            >
              <img
                src={EVENT_2027.posterPath}
                alt="10th ISPAE Biennial Meeting 2027 Official Announcement Poster"
                style={{ width: '100%', height: 'auto' }}
              />
            </button>
          </div>

          <div>
            <h2 className="section-h2">Downloads &amp; Official Flyers</h2>
            <div className="session-list">
              {downloads.map((dl) => (
                <div key={dl.id} className="session-row" style={{ gridTemplateColumns: '1fr auto', alignItems: 'center' }}>
                  <div>
                    <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{dl.title}</h3>
                    <span className="meta-subline" style={{ marginTop: '4px' }}>{dl.badge}</span>
                    <p style={{ fontSize: '14px', color: 'var(--muted)', marginTop: '6px' }}>
                      {dl.subtitle}
                    </p>
                  </div>
                  <a
                    href={dl.url}
                    target="_blank"
                    rel="noreferrer"
                    download={dl.downloadName}
                    className="btn-lime"
                  >
                    {dl.downloadName ? <Download size={16} /> : <ExternalLink size={16} />}
                    <span>{dl.downloadName ? 'Download' : 'Open PDF'}</span>
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
