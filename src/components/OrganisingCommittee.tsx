import { CONTENT_REGISTRY, contentTreatment } from '../config/provenance';
import { COMMITTEE_ROLES } from '../data/landing';
import { Tba } from './Tba';

/** Placeholder committee: roles only, each "To be announced". No names or photos are invented. */
export function OrganisingCommittee() {
  const placeholder = contentTreatment(CONTENT_REGISTRY.COMMITTEE_ROLES) === 'placeholder';
  return (
    <section className="committee tana-section tana-shell" aria-labelledby="committee-title">
      <p className="eyebrow">KAPE &amp; IAP TVM</p>
      <h2 id="committee-title">Organising committee</h2>
      <ul className="committee-grid">
        {COMMITTEE_ROLES.map((member) => (
          <li key={member.role}>
            <span className="committee-seat" aria-hidden="true" />
            <strong>{member.role}</strong>
            {placeholder || !member.name ? <Tba /> : <span>{member.name}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
