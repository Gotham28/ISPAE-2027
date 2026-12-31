import { Mail, Phone } from 'lucide-react';
import type { Contact } from '../data/conference';

/** The numbers and email of one contact, to call or write with a tap. */
export function ContactLines({ contact: { phones, email, emailLabel } }: { contact: Contact }) {
  return (
    <>
      {phones.map(({ number, label }, i) => (
        <span key={number} className="contact-line">
          {label && label !== phones[i - 1]?.label && <small>{label}</small>}
          <a href={'tel:' + number.replaceAll(' ', '')}><Phone size={16} aria-hidden="true" /> {number}</a>
        </span>
      ))}
      {email && <span className="contact-line">{emailLabel && <small>{emailLabel}</small>}<a href={'mailto:' + email}><Mail size={16} aria-hidden="true" /> {email}</a></span>}
    </>
  );
}
