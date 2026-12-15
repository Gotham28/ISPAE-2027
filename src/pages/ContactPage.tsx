import { ContactSection } from '../components/ContactSection';
import { EVENT_2027, SECRETARIAT_CONTACT } from '../data/conference';
import { RegistrationTariffs } from '../components/RegistrationTariffs';
import type { PageView } from '../components/Header';

export function ContactPage({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  return (
    <div>
      <div className="tana-shell">
        <section className="subpage-hero">
          <div className="subpage-hero-grid">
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
                Complete the official <strong>10th ISPAE Biennial Meeting 2027</strong> delegate
                registration form below with your personal details, category, dietary preference, and
                NEFT/IMPS transaction confirmation to the KAPE conference account.
              </p>
            </div>
          </div>
        </section>
      </div>

      <RegistrationTariffs onOpenTerms={() => onNavigate('terms')} />

      <ContactSection />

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
            <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{SECRETARIAT_CONTACT.secretariat2026.lead}</h3>
            <span className="meta-subline">{SECRETARIAT_CONTACT.secretariat2026.heading}</span>
            <p style={{ marginTop: '8px', fontSize: '15px', color: 'var(--muted)' }}>
              {SECRETARIAT_CONTACT.secretariat2026.address}
              <br />
              {SECRETARIAT_CONTACT.secretariat2026.phones.join(' · ')} ·{' '}
              {SECRETARIAT_CONTACT.secretariat2026.email}
            </p>
          </div>

          <div className="portrait-card" style={{ padding: '20px 24px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{SECRETARIAT_CONTACT.manager2026.company}</h3>
            <span className="meta-subline">{SECRETARIAT_CONTACT.manager2026.heading}</span>
            <p style={{ marginTop: '8px', fontSize: '15px', color: 'var(--muted)' }}>
              {SECRETARIAT_CONTACT.manager2026.address}
              <br />
              {SECRETARIAT_CONTACT.manager2026.phone} · {SECRETARIAT_CONTACT.manager2026.email}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
