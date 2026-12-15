import { EVENT_2027 } from '../data/conference';
import { TERMS } from '../data/landing';

export function TermsPage() {
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <div>
            <h1>Terms and conditions</h1>
          </div>
          <div>
            <p>These terms apply to registration for the {EVENT_2027.title} and the PET programme.</p>
            {TERMS.draft && (
              <p className="draft-note">Draft, awaiting approval by the Organising Committee.</p>
            )}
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
