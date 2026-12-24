import { EVENT_2027 } from '../data/conference';
import { TERMS } from '../data/landing';
import { PageMascot } from '../components/PageMascot';

export function TermsPage() {
  // While the terms are a draft, only a status is shown (§5.5): no draft terms are published.
  if (TERMS.draft) {
    return (
      <div className="tana-shell">
        <section className="subpage-hero">
          <div className="subpage-hero-grid">
            <PageMascot pose="scroll" />
            <h1>Terms and conditions</h1>
            <p role="status">Terms will be published here once the Organising Committee approves them.</p>
          </div>

          <div className="subpage-banner-media">
            <img
              src="/images/trivandrum/samudra-beach.jpg"
              alt="Samudra Beach shoreline and fishing boats near Kovalam, Keralam"
            />
          </div>
        </section>

        <section className="tana-section" style={{ paddingTop: '48px' }}>
          <div
            style={{
              background: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
              borderRadius: '16px',
              padding: '32px',
            }}
          >
            <h2 className="section-h2" style={{ marginBottom: '10px' }}>Registration &amp; Attendance Terms</h2>
            <p style={{ color: 'var(--muted)', fontSize: '15px', maxWidth: '68ch' }}>
              Official registration, cancellation, and attendance policies for {EVENT_2027.title}{' '}
              will appear here once approved by the Organising Committee.
            </p>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="scroll" />
          <div>
            <h1>Terms and conditions</h1>
          </div>
          <div>
            <p>These terms apply to registration for the {EVENT_2027.title}. PET School registration details will be announced separately.</p>
          </div>
        </div>
      </section>
      <section className="tana-section terms-list" aria-label="Terms">
        {TERMS.sections.map((section) => (
          <div key={section.heading} className="guide-block">
            <h2 className="guide-heading">{section.heading}</h2>
            <ul>
              {section.items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
