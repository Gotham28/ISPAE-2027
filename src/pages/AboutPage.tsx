import { Download, ExternalLink } from 'lucide-react';
import { PageMascot } from '../components/PageMascot';
import { DOWNLOADS_LIST, EVENT_2027, LEADERSHIP_MESSAGES } from '../data/conference';
import { ProvenanceBadge } from '../components/ProvenanceBadge';

interface AboutPageProps {
  onOpenPoster: () => void;
}

export function AboutPage({ onOpenPoster }: AboutPageProps) {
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
              Official conference poster for the <strong>{EVENT_2027.title}</strong> in Keralam,
              combined with complete leadership letters and reference circulars preserved from{' '}
              <strong>ispae2026.com</strong>.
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
              {DOWNLOADS_LIST.map((dl) => (
                <div key={dl.id} className="session-row" style={{ gridTemplateColumns: '1fr auto', alignItems: 'center' }}>
                  <div>
                    <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{dl.title}</h3>
                    {dl.id === 'poster-2027'
                      ? <span className="meta-subline" style={{ marginTop: '4px' }}>{dl.badge}</span>
                      : <ProvenanceBadge collection="DOWNLOADS_LIST" />}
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

            <div style={{ marginTop: '36px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {LEADERSHIP_MESSAGES.map((msg) => (
                <article
                  key={msg.id}
                  style={{
                    background: 'var(--surface-subtle)',
                    padding: '26px 28px',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    {msg.image && (
                      <img
                        src={msg.image}
                        alt={msg.name}
                        style={{ width: '52px', height: '52px', objectFit: 'cover', objectPosition: 'top' }}
                      />
                    )}
                    <div>
                      <h3 style={{ fontSize: '20px', fontWeight: 700 }}>{msg.name}</h3>
                      <p style={{ fontSize: '13px', color: 'var(--muted)' }}>
                        {msg.role}
                      </p>
                      <ProvenanceBadge collection="LEADERSHIP_MESSAGES" />
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '14px', fontSize: '15px', color: 'var(--foreground)' }}>
                    {msg.paragraphs.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
