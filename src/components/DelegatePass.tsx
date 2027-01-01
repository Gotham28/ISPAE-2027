import { Download, Printer } from 'lucide-react';
import { EVENT_FACTS } from '../config/event';
import type { Registration } from '../paymentClient';

/** From the server (server/pass.ts), only for someone who is registered now. */
export interface Pass {
  /** The QR as a picture. It holds a random code: no name, email or reference. */
  qr: string;
  dates: string;
}

/** Prints the pass alone. The registration reference on the same page is private, so the two never share a sheet. */
function printPass() {
  const page = document.documentElement;
  page.dataset.print = 'pass';
  // Some phones never say that printing ended, so the next touch or key ends it too. Another print must not start like this.
  const ends = ['afterprint', 'pointerdown', 'keydown'];
  const end = () => {
    delete page.dataset.print;
    ends.forEach(name => window.removeEventListener(name, end, true));
  };
  ends.forEach(name => window.addEventListener(name, end, true));
  window.print();
}

/** Printing the pass alone needs this (global.css). Older browsers can still save the QR picture. */
const canPrintAlone = typeof CSS !== 'undefined' && CSS.supports('selector(:has(*))');

/** DRAFT wording, for the Organising Committee to approve or change. */
export function DelegatePass({ registration, pass }: { registration: Registration; pass: Pass }) {
  return (
    <section className="delegate-pass" aria-labelledby="delegate-pass-title">
      <img className="delegate-pass-qr" src={pass.qr} width={220} height={220} alt="QR code of your conference pass" />
      <div className="delegate-pass-text">
        <p className="delegate-pass-event">10th ISPAE Biennial Meeting 2027</p>
        <h3 id="delegate-pass-title">Conference pass</h3>
        <strong className="delegate-pass-name">{registration.name}</strong>
        <p>{registration.category}</p>
        <p>{pass.dates}<br />{EVENT_FACTS.venueFull}</p>
        <p className="delegate-pass-note">Show this QR at the conference. It is for you only, so do not share it.</p>
        <div className="delegate-pass-actions no-print">
          {canPrintAlone && <button type="button" className="btn-outline" onClick={printPass}><Printer size={16} /> Print or save pass</button>}
          <a className="btn-outline" href={pass.qr} download="ISPAE-2027-pass-QR.png"><Download size={16} /> Save QR picture</a>
        </div>
      </div>
    </section>
  );
}
