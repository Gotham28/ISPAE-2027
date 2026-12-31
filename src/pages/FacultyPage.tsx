import { PageMascot } from '../components/PageMascot';
import { SaveButton } from '../components/Planner';
import { faculty } from '../data/itinerary';
import { Tba } from '../components/Tba';
import { EVENT_2027 } from '../data/conference';
import { COMMITTEES, unbroken } from '../data/landing';
import { MemberPortrait } from '../components/OrganisingCommittee';

interface FacultyPageProps {
  initialQuery?: string;
}

export function FacultyPage(_props: FacultyPageProps) {
  void _props;
  return (
    <div className="tana-shell faculty-page">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="namaste" />
          <div>
            <h1>Faculty &amp; Committee</h1>
            <div style={{ marginTop: '12px' }}>
              <span className="pill-badge">{EVENT_2027.hosts}</span>
            </div>
          </div>
          <div>
            <p>
              Organising leadership for the <strong>{EVENT_2027.title}</strong> in{' '}
              {EVENT_2027.mainCity}. Invited international and national faculty will be announced
              shortly.
            </p>
          </div>
        </div>

        <div className="subpage-banner-media">
          <img
            src="/images/generated/spotlight-5.jpg"
            alt="Pediatric endocrinology faculty and delegates conversing in a traditional Keralam courtyard"
          />
        </div>
      </section>

      <section className="tana-section committees" aria-label="Committees">
        {COMMITTEES.map(({ title, members }) => (
          <div className="committees-group" key={title}>
            <h2 className="section-h2">{title}</h2>
            <ul>
              {members.map(member => (
                <li key={member.role + member.name}>
                  <MemberPortrait member={member} />
                  <div>
                    <h3>{unbroken(member.name)}</h3>
                    {member.role !== title && <p>{member.role}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="tana-section" style={{ paddingTop: 0 }}>
        <div style={{ padding: '28px', border: '1px solid var(--border)', borderRadius: '14px', background: 'var(--surface-subtle)' }}>
          <h2 className="section-h2" style={{ marginBottom: '8px' }}>Invited Faculty</h2>
          {faculty.map(member => <article key={member.id}><h3>{member.name}</h3><p>{member.detail}</p><SaveButton id={member.id} /></article>)}
          {!faculty.length && <p style={{ color: 'var(--muted)', fontSize: '15px' }}>
            International and national faculty roster <Tba />.
          </p>}
        </div>
      </section>
    </div>
  );
}
