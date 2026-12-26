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
              <span className="pill-badge">PET School · Three-day residential programme</span>
            </div>
          </div>
          <div>
            <p style={{ fontSize: '20px', color: 'var(--foreground)' }}>
              <strong>{EVENT_2027.petDates}</strong><br />
              {EVENT_2027.petVenue}
            </p>
            <p>
              ISPAE organises this training programme. {EVENT_2027.petDetails}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
