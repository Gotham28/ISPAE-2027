import { COMMITTEE_ROLES } from '../data/landing';

/** Placeholder committee: roles only, each "To be announced". No names or photos are invented. */
export function OrganisingCommittee() {
  return (
    <section className="committee tana-section tana-shell" aria-labelledby="committee-title">
      <p className="eyebrow">KAPE &amp; IAP TVM</p>
      <h2 id="committee-title">Organising committee</h2>
      <ul className="committee-grid">
        {COMMITTEE_ROLES.map((member) => (
          <li key={member.role}>
            <span className="committee-seat" aria-hidden="true" />
            <strong>{member.role}</strong>
            <span className="committee-tba">{member.name || 'To be announced'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
