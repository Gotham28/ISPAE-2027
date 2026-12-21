import { EVENT_2027, SECRETARIAT_CONTACT } from '../data/conference';
import { RegistrationTariffs } from '../components/RegistrationTariffs';
import { PageMascot } from '../components/PageMascot';
import type { PageView } from '../components/Header';

export function ContactPage({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  return (
    <div>
      <div className="tana-shell">
        <section className="subpage-hero">
          <div className="subpage-hero-grid">
            <PageMascot pose="scroll" />
            <div>
              <h1>ISPAE 2027 Registration</h1>
              <div style={{ marginTop: '12px' }}>
                <span className="pill-badge">
                  {EVENT_2027.mainDates} · {EVENT_2027.mainVenue}
                </span>
              </div>
            </div>
            <div>
              <p>
                <strong>Registration opens soon.</strong> {EVENT_2027.registrationStatus}
              </p>
              <p style={{ marginTop: '12px' }}>
                Fees, categories and payment details will be published here when the organisers
                confirm them.
              </p>
            </div>
          </div>
        </section>
      </div>

      <RegistrationTariffs onOpenTerms={() => onNavigate('terms')} />

      <section className="tana-section tana-shell" style={{ paddingTop: 0 }} aria-label="Secretariat details">
        <div
          className="roster-grid"
          style={{
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '16px',
          }}
        >
          <div className="portrait-card" style={{ padding: '20px 24px', background: 'var(--surface-subtle)' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{SECRETARIAT_CONTACT.host2027.line1}</h3>
            <span className="meta-subline">{SECRETARIAT_CONTACT.host2027.heading}</span>
            <p style={{ marginTop: '8px', fontSize: '15px', color: 'var(--muted)' }}>
              {SECRETARIAT_CONTACT.host2027.line2} · {SECRETARIAT_CONTACT.host2027.line3}
            </p>
          </div>

          <div className="portrait-card" style={{ padding: '20px 24px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Secretariat contact</h3>
            <span className="meta-subline">To be announced</span>
            <p style={{ marginTop: '8px', fontSize: '15px', color: 'var(--muted)' }}>
              Secretariat contact details will be announced.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
