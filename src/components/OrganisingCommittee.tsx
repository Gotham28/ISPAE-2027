import { COMMITTEE_ROLES } from '../data/landing';
import { Tba } from './Tba';

/** Organising committee: confirmed members show their portrait and name; pending roles show TBA. */
export function OrganisingCommittee() {
  return (
    <section className="committee tana-section tana-shell" data-reveal="committee" aria-labelledby="committee-title">
      <p className="eyebrow">KAPE &amp; IAP TVM</p>
      <h2 id="committee-title">Organising committee</h2>
      <ul className="committee-grid">
        {COMMITTEE_ROLES.map((member) => (
          <li key={member.role}>
            {member.photo ? (
              <img
                src={member.photo}
                alt={member.name}
                width={88}
                height={88}
                loading="lazy"
                style={{
                  width: '88px',
                  height: '88px',
                  marginBottom: '8px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  objectPosition: 'center 20%',
                  border: '2px solid var(--border-strong)',
                  background: 'var(--surface-subtle)',
                }}
              />
            ) : (
              <span className="committee-seat" aria-hidden="true" />
            )}
            <strong>{member.role}</strong>
            {member.name ? <span>{member.name}</span> : <Tba />}
          </li>
        ))}
      </ul>
    </section>
  );
}
