import { useEffect, useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { DOWNLOADS_LIST, EVENT_2027 } from '../data/conference';
import { DAY_1_PROGRAMME, DAY_2_PROGRAMME, type ScientificSession } from '../data/programme';
import type { PageView } from '../components/Header';
import { ProvenanceBadge } from '../components/ProvenanceBadge';

interface ProgrammePageProps {
  onNavigate: (view: PageView) => void;
  initialQuery?: string;
}

type DayTab = 'day1' | 'day2';
type CategoryFilter = 'all' | 'plenary' | 'symposium' | 'panel' | 'research' | 'ceremony';

export function ProgrammePage({ onNavigate, initialQuery = '' }: ProgrammePageProps) {
  const [day, setDay] = useState<DayTab>('day1');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    setQuery(initialQuery);
    if (!initialQuery) return;
    const q = initialQuery.toLowerCase();
    const inDay1 = DAY_1_PROGRAMME.some((s) => s.title.toLowerCase().includes(q));
    const inDay2 = DAY_2_PROGRAMME.some((s) => s.title.toLowerCase().includes(q));
    if (!inDay1 && inDay2) setDay('day2');
  }, [initialQuery]);

  const sessions = day === 'day1' ? DAY_1_PROGRAMME : DAY_2_PROGRAMME;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((s: ScientificSession) => {
      const catMatch = category === 'all' || s.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      const haystack = [
        s.title,
        s.speaker,
        s.chairpersons,
        s.moderator,
        s.panelists,
        s.judges,
        s.sessionInCharge,
        ...(s.talks?.map((t) => `${t.title} ${t.speaker ?? ''}`) ?? []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [sessions, category, query]);

  const progPdf = DOWNLOADS_LIST.find((d) => d.id === 'prog-2026-pdf');

  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <h1>Scientific Programme</h1>
              <img
                src="/images/mascot/mascot-doctor.png"
                alt=""
                aria-hidden="true"
                className="tana-mascot-inline tana-mascot-doctor"
              />
            </div>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">
                {EVENT_2027.mainDates} · {EVENT_2027.mainVenue}
              </span>
            </div>
          </div>
          <div>
            <p>
              The 2027 Keralam scientific grid is currently under curation by KAPE &amp; IAP TVM.
              Until it is announced, the two-day schedule below is the{' '}
              <strong>2026 reference programme</strong> from ISPAE 2026, shown for reference only.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '16px' }}>
              {progPdf && (
                <a href={progPdf.url} target="_blank" rel="noreferrer" className="btn-lime">
                  <Download size={16} /> Download 2026 reference schedule (PDF)
                </a>
              )}
              <button
                type="button"
                className="btn-outline"
                onClick={() => onNavigate('workshops')}
              >
                View 3 Clinical Workshops
              </button>
            </div>
          </div>
        </div>

        <div className="subpage-banner-media">
          <img
            src="/images/generated/spotlight-1.jpg"
            alt="Sunlit coastal medical congress auditorium hall in Kovalam, Kerala"
          />
        </div>
      </section>

      <section className="tana-section" style={{ paddingTop: '48px' }}>
        <div className="filter-bar">
          <div className="segmented-pills" role="tablist" aria-label="Select conference day">
            <button
              type="button"
              role="tab"
              aria-selected={day === 'day1'}
              className={`seg-pill ${day === 'day1' ? 'is-active' : ''}`}
              onClick={() => setDay('day1')}
            >
              Day 1 (Saturday)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={day === 'day2'}
              className={`seg-pill ${day === 'day2' ? 'is-active' : ''}`}
              onClick={() => setDay('day2')}
            >
              Day 2 (Sunday)
            </button>
          </div>
          <ProvenanceBadge collection={day === 'day1' ? 'DAY_1_PROGRAMME' : 'DAY_2_PROGRAMME'} />

          <div className="search-input-wrap">
            <Search size={16} />
            <input
              type="search"
              aria-label="Search sessions or speakers"
              placeholder="Search topic, speaker, or chair…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="segmented-pills" style={{ marginBottom: '24px' }} role="group" aria-label="Filter by format">
          {(
            [
              ['all', 'All sessions'],
              ['plenary', 'Plenary & Guidelines'],
              ['symposium', 'Symposia & Case Talks'],
              ['panel', 'Panels & Debates'],
              ['research', 'Oral & Posters'],
              ['ceremony', 'Ceremonies & GBM'],
            ] as [CategoryFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`seg-pill ${category === id ? 'is-active' : ''}`}
              aria-pressed={category === id}
              style={{ padding: '7px 14px', fontSize: '13px' }}
              onClick={() => setCategory(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div key={`${day}-${category}`} className="session-list selection-content">
          {filtered.length === 0 ? (
            <div className="session-row">
              <div className="session-time">No matches</div>
              <div>Try clearing your filter or search query to browse all reference sessions.</div>
            </div>
          ) : (
            filtered.map((session) => (
              <article
                key={session.id}
                className={`session-row ${session.category === 'break' ? 'is-break' : ''}`}
              >
                <div>
                  <div className="session-time">{session.time}</div>
                  {session.sessionInCharge && (
                    <div className="session-meta-line">
                      In-charge: {session.sessionInCharge}
                    </div>
                  )}
                </div>

                <div>
                  <h3 style={{ fontSize: '20px', fontWeight: 700 }}>{session.title}</h3>
                  {session.speaker && (
                    <p className="session-meta-line">
                      <strong>Speaker:</strong> {session.speaker}
                    </p>
                  )}
                  {session.chairpersons && (
                    <p className="session-meta-line">
                      <strong>Chairpersons:</strong> {session.chairpersons}
                    </p>
                  )}
                  {session.moderator && (
                    <p className="session-meta-line">
                      <strong>Moderator:</strong> {session.moderator}
                    </p>
                  )}
                  {session.panelists && (
                    <p className="session-meta-line">
                      <strong>Panelists:</strong> {session.panelists}
                    </p>
                  )}
                  {session.judges && (
                    <p className="session-meta-line">
                      <strong>Judges:</strong> {session.judges}
                    </p>
                  )}

                  {session.talks && session.talks.length > 0 && (
                    <div className="session-talks">
                      {session.talks.map((t, i) => (
                        <div key={i} className="session-talk-item">
                          <span>
                            {t.code ? <strong>{t.code}. </strong> : null}
                            {t.timeOverride ? <strong>{t.timeOverride} · </strong> : null}
                            {t.title}
                          </span>
                          {t.speaker && <span className="session-talk-speaker">{t.speaker}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
