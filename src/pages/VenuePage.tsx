import { ArrowUpRight, BedDouble, MapPin } from 'lucide-react';
import { PageMascot } from '../components/PageMascot';
import { ProvenanceBadge } from '../components/ProvenanceBadge';
import { Tba } from '../components/Tba';
import {
  ACCOMMODATION_2026_REF,
  EVENT_2027,
  KERALA_DESTINATIONS,
  TRAVEL_ITINERARIES_2026_REF,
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
          <h2 className="section-h2" style={{ marginBottom: '10px' }}>
            {ACCOMMODATION_2026_REF.venue}
          </h2>
          <div>
            <ProvenanceBadge collection="ACCOMMODATION_2026_REF" />
            <span className="pill-badge" style={{ background: '#ffffff' }}>
              <BedDouble size={14} aria-hidden="true" /> 2027 Tariffs · <Tba />
            </span>
          </div>
          <p style={{ marginTop: '14px', color: 'var(--muted)', maxWidth: '72ch' }}>
            {ACCOMMODATION_2026_REF.note}
          </p>

          <div className="session-list" style={{ marginTop: '22px' }}>
            {ACCOMMODATION_2026_REF.rates.map((r) => (
              <div key={r.roomType} className="session-row">
                <div className="session-time">{r.roomType}</div>
                <div className="session-talk-item">
                  <span>
                    <strong>Preferential Rate:</strong> {r.earlyRate}
                  </span>
                  <span style={{ color: 'var(--muted)' }}>Post-cutoff: {r.postCutoff}</span>
                </div>
              </div>
            ))}
          </div>

          <ul style={{ marginTop: '18px', paddingLeft: '18px', color: 'var(--muted)', fontSize: '14px' }}>
            {ACCOMMODATION_2026_REF.policies.map((pol) => (
              <li key={pol} style={{ marginBottom: '4px' }}>
                {pol}
              </li>
            ))}
          </ul>
          <p style={{ marginTop: '12px', fontSize: '13px', fontWeight: 700, color: 'var(--coral-text)' }}>
            Status: {ACCOMMODATION_2026_REF.portalStatus}
          </p>
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: 0 }}>
        <h2 className="section-h2">Travel Itineraries (ispae2026.com)</h2>
        <ProvenanceBadge collection="TRAVEL_ITINERARIES_2026_REF" />
        <div className="roster-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))' }}>
          {TRAVEL_ITINERARIES_2026_REF.map((item) => (
            <a
              key={item.id}
              href={item.pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="portrait-card"
              style={{
                padding: '20px 22px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '14px',
              }}
            >
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{item.title}</h3>
                <span className="meta-subline" style={{ marginTop: '6px' }}>
                  {item.edition} · {item.duration}
                </span>
                <p style={{ marginTop: '8px', fontSize: '13px', color: 'var(--muted)' }}>
                  {item.summary}
                </p>
              </div>
              <span style={{ fontSize: '13px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                Open itinerary PDF <ArrowUpRight size={15} />
              </span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
