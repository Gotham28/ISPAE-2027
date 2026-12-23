import { EVENT_2027, SECRETARIAT_CONTACT } from '../data/conference';
import { RegistrationTariffs } from '../components/RegistrationTariffs';
import { EVENT_GATES } from '../config/event';
import { DelegateRegistration } from '../components/DelegateRegistration';
import { PageMascot } from '../components/PageMascot';
import type { PageView } from '../components/Header';

export function ContactPage({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  return (
    <div>
      <div className="tana-shell">
        <section className="subpage-hero">
          <div className="subpage-hero-grid">
            <PageMascot pose="ticket" />
            <div>
              <h1>ISPAE 2027 Registration</h1>
              <div style={{ marginTop: '12px' }}>
                <span className="pill-badge">
                  {EVENT_2027.mainDates} · {EVENT_2027.mainVenue}
                </span>
              </div>
            </div>
            <p>{EVENT_GATES.registrationOpen
              ? 'Submit your delegate details and save your registration reference. No payment is collected here.'
              : EVENT_2027.registrationStatus}</p>
          </div>

          <div className="subpage-banner-media">
            <img
              src="/images/hotel-udayasamudra.jpg"
              alt="Hotel Udayasamudra Leisure Beach Resort in Kovalam illuminated beside the pool at dusk"
            />
          </div>
        </section>
      </div>

      {EVENT_GATES.registrationOpen && <DelegateRegistration />}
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
