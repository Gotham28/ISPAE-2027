import { Download } from 'lucide-react';
import { PageMascot } from '../components/PageMascot';
import { DOWNLOADS_LIST, EVENT_2027, SECRETARIAT_CONTACT } from '../data/conference';
import { COMMITTEE_ROLES } from '../data/landing';

interface AboutPageProps {
  onOpenPoster: () => void;
}

const MESSAGES: Record<string, string[]> = {
  'Organising Chairperson': [
    'Dear Colleagues and Friends,',
    'It is a privilege to welcome you to the 10th ISPAE Biennial Meeting 2027 in Thiruvananthapuram, Keralam, from 15 to 17 October at Hotel Udayasamudra, Kovalam. We are also pleased to invite you to the three-day residential PET School to be held at Poovar from 12 to 15 October 2027.',
    'Hosted by KAPE and IAP TVM, this meeting brings together clinicians, educators, and researchers around a shared purpose: sharing knowledge and caring for young lives. We look forward to three days of rich scientific exchange, practical learning, and warm Keralam hospitality along the coast of Kovalam.',
  ],
  'Organising Secretary': [
    'Dear Delegates,',
    'On behalf of the organising team, I warmly invite you to join us in Thiruvananthapuram for the 10th ISPAE Biennial Meeting 2027. The meeting is being planned to offer engaging academic sessions, case-based discussions, and meaningful opportunities to connect with colleagues from across India and abroad.',
    'We are working carefully to ensure a memorable and well-organised conference experience—both inside the lecture halls and amidst the coastal heritage of Kovalam and Poovar. We look forward to welcoming you to Keralam in October 2027.',
  ],
};

const portraitStyle = {
  width: '84px',
  height: '84px',
  borderRadius: '50%',
  objectFit: 'cover' as const,
  objectPosition: 'center 20%',
  border: '2px solid var(--border-strong)',
  background: 'var(--surface-subtle)',
  flexShrink: 0,
};

const logoBoxStyle = {
  width: '92px',
  height: '92px',
  objectFit: 'contain' as const,
  borderRadius: '10px',
  background: '#ffffff',
  padding: '8px',
  border: '1px solid var(--border)',
  flexShrink: 0,
};

const cardStyle = {
  background: 'var(--surface-subtle)',
  padding: '28px',
  border: '1px solid var(--border)',
  borderRadius: '14px',
};

export function AboutPage({ onOpenPoster }: AboutPageProps) {
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="search" />
          <div>
            <h1>About ISPAE 2027</h1>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">{EVENT_2027.hosts}</span>
            </div>
          </div>
          <div>
            <p>
              Learn more about the Indian Society for Pediatric and Adolescent Endocrinology
              (ISPAE), host society KAPE, messages from the organising leadership, and the official
              conference poster for <strong>{EVENT_2027.title}</strong>.
            </p>
          </div>
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: '48px' }}>
        <div className="portrait-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '24px' }}>
          <article style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px' }}>
              <img src="/images/logos/associations/ispae.svg" alt="ISPAE logo" style={logoBoxStyle} />
              <div>
                <h2 style={{ fontSize: '24px', fontWeight: 700, margin: 0 }}>About ISPAE</h2>
                <span className="meta-subline">Indian Society for Pediatric and Adolescent Endocrinology</span>
              </div>
            </div>
            <p style={{ fontSize: '15px', lineHeight: 1.65, color: 'var(--muted)' }}>
              The Indian Society for Pediatric and Adolescent Endocrinology (ISPAE) brings
              together pediatric endocrinologists, clinicians, and researchers dedicated to
              advancing care, education, and research in pediatric and adolescent endocrine
              disorders and diabetes across India.
            </p>
          </article>

          <article style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px' }}>
              <img src="/images/logos/associations/kape.svg" alt="KAPE logo" style={logoBoxStyle} />
              <div>
                <h2 style={{ fontSize: '24px', fontWeight: 700, margin: 0 }}>About KAPE</h2>
                <span className="meta-subline">Kairali Association of Pediatric Endocrinology</span>
              </div>
            </div>
            <p style={{ fontSize: '15px', lineHeight: 1.65, color: 'var(--muted)' }}>
              The Kairali Association of Pediatric Endocrinology (KAPE) unites pediatric
              endocrinologists across Keralam to foster clinical excellence, continuing education,
              and collaborative care for children with endocrine conditions. Together with IAP TVM,
              KAPE is proud to host the 10th ISPAE Biennial Meeting 2027 in Thiruvananthapuram.
            </p>
          </article>
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: 0 }}>
        <h2 className="section-h2" style={{ marginBottom: '20px' }}>Messages from the Organising Team</h2>
        <div className="portrait-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '24px' }}>
          {COMMITTEE_ROLES.filter((member) => MESSAGES[member.role]).map((member) => {
            const paragraphs = MESSAGES[member.role] ?? [];
            return (
              <article key={member.role} style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px' }}>
                  {member.photo && (
                    <img src={member.photo} alt={member.name} width={84} height={84} loading="lazy" style={portraitStyle} />
                  )}
                  <div>
                    <h3 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>
                      Word from the {member.role}
                    </h3>
                    <p style={{ fontSize: '15px', fontWeight: 600, color: 'var(--coral-text)', marginTop: '4px' }}>
                      {member.name}
                    </p>
                    <span className="meta-subline">{member.role} · ISPAE 2027</span>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '15px', lineHeight: 1.65, color: 'var(--foreground)' }}>
                  {paragraphs.map((text) => (
                    <p key={text} style={{ margin: 0 }}>{text}</p>
                  ))}
                </div>
                <p style={{ marginTop: '14px', fontSize: '14px', fontWeight: 600, color: 'var(--muted)' }}>
                  Warm regards,<br />{member.name}<br />{member.role}, ISPAE 2027
                  {member.role === 'Organising Secretary' && <><br />Phone: <a href={SECRETARIAT_CONTACT.phoneHref} style={{ textDecoration: 'underline' }}>{SECRETARIAT_CONTACT.phone}</a></>}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: 0 }}>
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
                    <Download size={16} />
                    <span>Download</span>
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
