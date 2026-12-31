import { CONTACTS, EVENT_2027, SECRETARIAT_CONTACT } from '../data/conference';
import { RegistrationTariffs } from '../components/RegistrationTariffs';
import { EVENT_GATES } from '../config/event';
import { DelegateRegistration } from '../components/DelegateRegistration';
import { PageMascot } from '../components/PageMascot';
import type { PageView } from '../components/Header';

export function ContactPage({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  return (
    <div>
      <div className="tana-shell no-print">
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
              ? 'Enter your details, review your fee and save your reference. For eligible categories, choose Pay to open Razorpay. Already registered? Select Check registration to resume.'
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

      <DelegateRegistration />
      <div className="no-print"><RegistrationTariffs onOpenTerms={() => onNavigate('terms')} /></div>

      <section className="tana-section tana-shell no-print" style={{ paddingTop: 0 }} aria-label="Secretariat details">
        <div
          className="roster-grid"
          style={{
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '16px',
          }}
        >
          <div className="portrait-card" style={{ padding: '20px 24px', background: 'var(--surface-subtle)' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{SECRETARIAT_CONTACT.host2027.heading}</h3>
            {SECRETARIAT_CONTACT.host2027.names.map(name => (
              <p key={name} style={{ marginTop: '8px', fontSize: '15px', color: 'var(--muted)' }}>{name}</p>
            ))}
          </div>

          <div className="portrait-card" style={{ padding: '20px 24px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{CONTACTS.secretariat.title}</h3>
            <p style={{ marginTop: '8px', fontSize: '15px', color: 'var(--muted)' }}>
              {SECRETARIAT_CONTACT.address}<br />
              Phone: {CONTACTS.registration.phones.map(({ number }, i) => (
                <span key={number}>{i > 0 && ', '}<a href={'tel:' + number.replaceAll(' ', '')} style={{ textDecoration: 'underline', whiteSpace: 'nowrap' }}>{number}</a></span>
              ))}<br />
              Email: <a href={'mailto:' + CONTACTS.secretariat.email} style={{ textDecoration: 'underline', overflowWrap: 'anywhere' }}>{CONTACTS.secretariat.email}</a>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
