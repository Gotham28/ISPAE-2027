import { EVENT_2027 } from '../data/conference';
import { PageMascot } from '../components/PageMascot';

export function PetPage() {
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <div>
            <PageMascot pose="present" />
            <h1>Pediatric Endocrinology Training</h1>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">{EVENT_2027.petDates} · {EVENT_2027.petVenue}</span>
            </div>
          </div>
          <div>
            <p>
              The residential PET programme takes place at <strong>{EVENT_2027.petVenue}</strong>{' '}
              from <strong>{EVENT_2027.petDates}</strong>. Programme details will be announced.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
