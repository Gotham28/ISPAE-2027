import { ArrowRight } from 'lucide-react';
import { COMMITTEE_ROLES, unbroken, type CommitteeMember } from '../data/landing';

/** The portrait, or the initials until there is one. */
export function MemberPortrait({ member: { name, photo } }: { member: CommitteeMember }) {
  return photo
    ? <img className="member-portrait" src={photo} alt="" width={112} height={112} loading="lazy" />
    : <span className="member-portrait" aria-hidden="true">{name.replace(/^Dr /, '').split(' ').map(word => word[0]).slice(0, 2).join('')}</span>;
}

/** The main organisers, with the way to every committee. */
export function OrganisingCommittee({ onSeeAll }: { onSeeAll: () => void }) {
  return (
    <section className="committee tana-section tana-shell" data-reveal="committee" aria-labelledby="committee-title">
      <p className="eyebrow">KAPE &amp; IAP TVM</p>
      <h2 id="committee-title">Organising committee</h2>
      <ul className="committee-grid">
        {COMMITTEE_ROLES.map((member) => (
          <li key={member.name}>
            <MemberPortrait member={member} />
            <strong>{unbroken(member.name)}</strong>
            <span>{member.role}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="committee-all" onClick={onSeeAll}>See all committees <ArrowRight size={16} aria-hidden="true" /></button>
    </section>
  );
}
