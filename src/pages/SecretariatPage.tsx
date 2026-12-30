import { ArrowRight, Mail, MapPin, Phone } from 'lucide-react';
import { PageLink, type PageView } from '../components/Header';
import { PageMascot } from '../components/PageMascot';
import { EVENT_FACTS } from '../config/event';
import { EVENT_2027, SECRETARIAT_CONTACT } from '../data/conference';
import { HOTEL_DIRECTIONS } from '../data/hotel';

const HELP: { view: PageView; href: string; title: string; text: string }[] = [
  { view: 'contact', href: '/register', title: 'Registration', text: 'See the fees, register, or check a registration you already made.' },
  { view: 'abstracts', href: '/abstracts', title: 'Abstracts', text: 'Read the guidelines and the current submission status.' },
  { view: 'venue', href: '/venue', title: 'Venue and travel', text: 'Find the hotel, flights, trains and places to stay.' },
];

/** The contact page at /contact. The view named `contact` is registration, at /register. */
export function SecretariatPage({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const { secretary, address, phone, phoneHref, email } = SECRETARIAT_CONTACT;
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="namaste" />
          <h1>Contact us</h1>
          <p>Questions about the {EVENT_2027.title}? Call the Organising Secretary, or write to the address below.</p>
        </div>
      </section>

      <section className="tana-section contact-cards" aria-label="Contact details">
        <div className="guide-block">
          <h2 className="guide-heading">Organising Secretary</h2>
          <address>
            <strong>{secretary}</strong>
            <span>{address}</span>
            <a href={phoneHref}><Phone size={18} aria-hidden="true" /> {phone}</a>
            {email && <a href={`mailto:${email}`}><Mail size={18} aria-hidden="true" /> {email}</a>}
          </address>
        </div>
        <div className="guide-block">
          <h2 className="guide-heading">Meeting venue</h2>
          <address>
            <strong>{EVENT_FACTS.venueFull}</strong>
            <span>{EVENT_FACTS.meetingDates}</span>
            <span>Hosted by {EVENT_FACTS.hosts}</span>
            <a href={HOTEL_DIRECTIONS} target="_blank" rel="noreferrer"><MapPin size={18} aria-hidden="true" /> Get directions</a>
          </address>
        </div>
      </section>

      <section className="tana-section contact-help" aria-labelledby="contact-help-title">
        <h2 id="contact-help-title" className="section-h2">Find it on this website</h2>
        <ul>
          {HELP.map(({ view, href, title, text }) => (
            <li key={view}>
              <PageLink href={href} onGo={() => onNavigate(view)}>
                <strong>{title} <ArrowRight size={18} aria-hidden="true" /></strong>
                <span>{text}</span>
              </PageLink>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
