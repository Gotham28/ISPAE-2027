import { BedDouble, MapPin } from 'lucide-react';
import { PageMascot } from '../components/PageMascot';
import { ProvenanceBadge } from '../components/ProvenanceBadge';
import { Tba } from '../components/Tba';
import {
  EVENT_2027,
  KERALA_DESTINATIONS,
} from '../data/conference';

export function VenuePage() {
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="explore" />
          <div>
            <h1>Venues, Stay &amp; Travel</h1>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">{EVENT_2027.mainCity}</span>
            </div>
          </div>
          <div>
            <p>
              The 2027 meeting spans two coastal landmarks in southern Keralam: the{' '}
              <strong>PET Programme at Poovar Island Resort</strong> ({EVENT_2027.petDates}) and
              the <strong>10th Biennial Meeting at Hotel Udayasamudra, Kovalam</strong> (
              {EVENT_2027.mainDates}).
            </p>
          </div>
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: '48px' }}>
        <div className="portrait-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))' }}>
          <div className="portrait-card">
            <div className="portrait-photo" style={{ aspectRatio: '16 / 10' }}>
              <img
                src="/images/hotel-udayasamudra.jpg"
                alt="Hotel Udayasamudra Leisure Beach Resort in Kovalam illuminated beside the pool at dusk"
              />
            </div>
            <div className="portrait-body" style={{ padding: '22px' }}>
              <h3>{EVENT_2027.mainVenue}</h3>
              <span className="meta-subline">Main Congress · {EVENT_2027.mainDates}</span>
              <p style={{ marginTop: '10px', fontSize: '14px', color: 'var(--muted)' }}>
                Kovalam’s crescent beaches sit 14 km from Thiruvananthapuram city center and approx.
                15 km from Trivandrum International Airport (TRV).
              </p>
              <p style={{ marginTop: '14px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '13px' }}>
                <MapPin size={15} /> {EVENT_2027.mainCity}
              </p>
            </div>
          </div>

          <div className="portrait-card" style={{ background: 'var(--surface-subtle)' }}>
            <div className="portrait-photo" style={{ aspectRatio: '16 / 10' }}>
              <img
                src="/images/generated/spotlight-2.jpg"
                alt="Poovar Island Resort emerald backwater estuary and waterfront training pavilions"
              />
            </div>
            <div className="portrait-body" style={{ padding: '22px' }}>
              <h3>{EVENT_2027.petVenue}</h3>
              <span className="meta-subline">PET Programme · {EVENT_2027.petDates}</span>
              <ProvenanceBadge collection="EVENT_2027" />
              <p style={{ marginTop: '10px', fontSize: '14px', color: 'var(--muted)' }}>
                Serene island estuary setting 18 km south of Kovalam where the Neyyar River meets
                the Arabian Sea—dedicated to the residential Pediatric Endocrinology Training
                programme.
              </p>
              <p style={{ marginTop: '14px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '13px' }}>
                <MapPin size={15} /> Poovar, Thiruvananthapuram
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: 0 }}>
        <h2 className="section-h2">Discover Thiruvananthapuram &amp; Keralam</h2>
        <ProvenanceBadge collection="KERALA_DESTINATIONS" />
        <div className="portrait-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' }}>
          {KERALA_DESTINATIONS.map((dest) => (
            <article
              key={dest.id}
              className="portrait-card"
              style={{ padding: '22px 24px', background: 'var(--surface-subtle)' }}
            >
              <h3 style={{ fontSize: '20px', fontWeight: 700 }}>{dest.name}</h3>
              <span className="meta-subline" style={{ marginTop: '6px' }}>
                {dest.category} · {dest.distance}
              </span>
              <p style={{ marginTop: '10px', fontSize: '14px', color: 'var(--muted)' }}>
                {dest.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: 0 }}>
        <div
          style={{
            background: 'var(--surface-subtle)',
            padding: '32px',
            border: '1px solid var(--border)',
          }}
        >
          <h2 className="section-h2" style={{ marginBottom: '10px' }}>Accommodation</h2>
          <div>
            <span className="pill-badge" style={{ background: '#ffffff' }}>
              <BedDouble size={14} aria-hidden="true" /> 2027 Tariffs · <Tba />
            </span>
          </div>
          <p style={{ marginTop: '14px', color: 'var(--muted)', maxWidth: '72ch' }}>
            Preferential accommodation details for Hotel Udayasamudra (Kovalam) and Poovar Island
            Resort (Poovar) will be announced by the organisers.
          </p>
        </div>
      </section>
    </div>
  );
}
