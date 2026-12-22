import { PageMascot } from '../components/PageMascot';
import { Tba } from '../components/Tba';
import { EVENT_2027 } from '../data/conference';
import { COMMITTEE_ROLES } from '../data/landing';

interface FacultyPageProps {
  initialQuery?: string;
}

export function FacultyPage(_props: FacultyPageProps) {
  void _props;
  return (
    <div className="tana-shell faculty-page">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="namaste" />
          <div>
            <h1>Faculty &amp; Committee</h1>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">{EVENT_2027.hosts}</span>
            </div>
          </div>
          <div>
            <p>
              Organising leadership for the <strong>{EVENT_2027.title}</strong> in{' '}
              {EVENT_2027.mainCity}. Invited international and national faculty will be announced
              shortly.
            </p>
          </div>
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: '48px' }}>
        <h2 className="section-h2" style={{ marginBottom: '20px' }}>Organising Committee</h2>
        <div className="portrait-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 340px))', gap: '24px' }}>
          {COMMITTEE_ROLES.map((member) => (
            <article
              key={member.role}
              className="portrait-card"
              style={{ padding: '24px', background: 'var(--surface-subtle)', display: 'grid', justifyItems: 'center', textAlign: 'center', gap: '10px' }}
            >
              {member.photo && (
                <img
                  src={member.photo}
                  alt={member.name}
                  width={120}
                  height={120}
                  loading="lazy"
                  style={{ width: '120px', height: '120px', borderRadius: '50%', objectFit: 'cover', objectPosition: 'center 20%', border: '2px solid var(--border-strong)', background: '#ffffff' }}
                />
              )}
              <div>
                <h3 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>{member.name}</h3>
                <p className="meta-subline" style={{ marginTop: '4px' }}>{member.role}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: 0 }}>
        <div style={{ padding: '28px', border: '1px solid var(--border)', borderRadius: '14px', background: 'var(--surface-subtle)' }}>
          <h2 className="section-h2" style={{ marginBottom: '8px' }}>Invited Faculty</h2>
          <p style={{ color: 'var(--muted)', fontSize: '15px' }}>
            International and national faculty roster <Tba />.
          </p>
        </div>
      </section>
    </div>
  );
}
