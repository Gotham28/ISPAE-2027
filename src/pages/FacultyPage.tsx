import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { PageMascot } from '../components/PageMascot';
import { EVENT_2027 } from '../data/conference';
import { ProvenanceBadge } from '../components/ProvenanceBadge';
import { Tba } from '../components/Tba';
import {
  INTERNATIONAL_FACULTY,
  NATIONAL_FACULTY_2026,
  PATRONS_AND_LEADERSHIP,
} from '../data/faculty';

interface FacultyPageProps {
  initialQuery?: string;
}

export function FacultyPage({ initialQuery = '' }: FacultyPageProps) {
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const qLower = query.trim().toLowerCase();

  const filteredNational = useMemo(() => {
    if (!qLower) return NATIONAL_FACULTY_2026;
    return NATIONAL_FACULTY_2026.filter((name) => name.toLowerCase().includes(qLower));
  }, [qLower]);

  const matchHighlight = (name: string) =>
    Boolean(qLower) && name.toLowerCase().includes(qLower);

  return (
    <div className="tana-shell faculty-page">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="namaste" />
          <div>
            <h1>Faculty &amp; Committee</h1>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">2027 Keralam · <Tba /></span>
            </div>
          </div>
          <div>
            <p>
              While KAPE &amp; IAP TVM finalize the 2027 Organising Committee and Faculty for{' '}
              {EVENT_2027.mainCity}, explore the Patrons, Advisor, 3 International Faculty, and all{' '}
              {NATIONAL_FACULTY_2026.length} directory speakers published on{' '}
              <strong>ispae2026.com</strong>.
            </p>
          </div>
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: '48px' }}>
        {qLower && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              padding: '14px 18px',
              marginBottom: '28px',
              border: '1px solid var(--coral-soft)',
              background: 'var(--surface-subtle)',
            }}
          >
            <span style={{ fontSize: '14px' }}>
              Filtering faculty roster for <strong>{query}</strong>
            </span>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '7px 14px', fontSize: '12px' }}
              onClick={() => setQuery('')}
            >
              Show all faculty
            </button>
          </div>
        )}
        <h2 className="section-h2">Patrons, Advisors &amp; Organising Leadership</h2>
        <ProvenanceBadge collection="PATRONS_AND_LEADERSHIP" />
        <div className="portrait-grid">
          {PATRONS_AND_LEADERSHIP.map((person) => (
            <article
              key={person.name}
              className="portrait-card"
              style={
                matchHighlight(person.name)
                  ? { outline: '3px solid var(--coral)', outlineOffset: '-3px' }
                  : undefined
              }
            >
              <div className="portrait-photo">
                {person.image && <img src={person.image} alt={person.name} />}
              </div>
              <div className="portrait-body">
                <h3>{person.name}</h3>
                <p>{person.role}</p>
              </div>
            </article>
          ))}
        </div>

        <h2 className="section-h2">International Faculty</h2>
        <ProvenanceBadge collection="INTERNATIONAL_FACULTY" />
        <div className="portrait-grid">
          {INTERNATIONAL_FACULTY.map((person) => (
            <article
              key={person.name}
              className="portrait-card"
              style={
                matchHighlight(person.name)
                  ? { outline: '3px solid var(--coral)', outlineOffset: '-3px' }
                  : undefined
              }
            >
              <div className="portrait-photo">
                {person.image && <img src={person.image} alt={person.name} />}
              </div>
              <div className="portrait-body">
                <h3>{person.name}</h3>
                <p>{person.role}</p>
              </div>
            </article>
          ))}
        </div>

        <div className="filter-bar" style={{ marginTop: '24px' }}>
          <div>
            <h2 className="section-h2" style={{ marginBottom: '4px' }}>
              Complete Faculty Directory ({NATIONAL_FACULTY_2026.length})
            </h2>
            <p style={{ color: 'var(--muted)', fontSize: '14px' }}>
              Full alphabetical roster from ispae2026.com/faculty.php.
            </p>
            <ProvenanceBadge collection="NATIONAL_FACULTY_2026" />
          </div>
          <div className="search-input-wrap">
            <Search size={16} />
            <input
              type="search"
              aria-label="Search faculty directory"
              placeholder="Filter faculty by name…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="roster-grid">
          {filteredNational.map((name) => (
            <div key={name} className="roster-chip">
              {name}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
