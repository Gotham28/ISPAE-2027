import { ArrowRight } from 'lucide-react';
import { PageLink, type PageView } from '../components/Header';
import { ContactLines } from '../components/ContactLines';
import { PageMascot } from '../components/PageMascot';
import { CONTACTS, EVENT_2027, SECRETARIAT_CONTACT } from '../data/conference';

const HELP: { view: PageView; href: string; title: string; text: string }[] = [
  { view: 'contact', href: '/register', title: 'Registration', text: 'See the fees, register, or check a registration you already made.' },
  { view: 'abstracts', href: '/abstracts', title: 'Abstracts', text: 'Read the guidelines and the current submission status.' },
  { view: 'venue', href: '/venue', title: 'Venue and travel', text: 'Find the hotel, flights, trains and places to stay.' },
];

/** The contact page at /contact. The view named `contact` is registration, at /register. */
export function SecretariatPage({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const { secretary } = SECRETARIAT_CONTACT;
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="namaste" />
          <h1>Contact us</h1>
          <p>Questions about the {EVENT_2027.title}? Choose the right number below.</p>
        </div>
      </section>

      <section className="tana-section contact-cards" aria-label="Contact details">
        <div className="guide-block">
          <h2 className="guide-heading">Organising Secretary</h2>
          <address>
            <strong>{secretary}</strong>
            <ContactLines contact={{ ...CONTACTS.general, email: '' }} />
          </address>
        </div>
        {[CONTACTS.secretariat, CONTACTS.general, CONTACTS.registration, CONTACTS.abstracts].map(contact => (
          <div className="guide-block" key={contact.title}>
            <h2 className="guide-heading">{contact.title}</h2>
            <address>
              <span>{contact.text}</span>
              <ContactLines contact={contact} />
            </address>
          </div>
        ))}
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
