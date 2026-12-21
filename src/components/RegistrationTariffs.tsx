import { useRef, useState, type CSSProperties } from 'react';
import { UsersRound } from 'lucide-react';
import { TARIFFS, type Fee, type TariffRow } from '../data/landing';
import { useFlyIn } from './useFlyIn';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The window open today: the first whose last day has not passed. The early early bird has no year on the poster, so it is never assumed open. */
function openWindow() {
  const now = today();
  return TARIFFS.windows.find((w) => w.until && w.until >= now)?.id;
}

function money(fee: Fee, currency: TariffRow['currency']) {
  if (fee.amount === null) return null;
  return currency === 'USD' ? `USD ${fee.amount}` : `₹${fee.amount.toLocaleString('en-IN')}`;
}

function FeeCell({ fee, currency }: { fee: Fee | undefined; currency: TariffRow['currency'] }) {
  if (!fee) return <><span aria-hidden="true" className="rg-none">–</span><span className="visually-hidden">Not offered</span></>;
  const value = money(fee, currency);
  if (!value) return <span className="rg-tba">To be announced</span>;
  return (
    <>
      <span className="rg-amount">{value}</span>
      {fee.gst === 'incl' && <small>including GST</small>}
      {fee.gst === 'plus' && <small>plus GST</small>}
    </>
  );
}

export function RegistrationTariffs({ onOpenTerms }: { onOpenTerms: () => void }) {
  const open = openWindow();
  const [active, setActive] = useState(open ?? 'early');
  const root = useRef<HTMLDivElement>(null);
  useFlyIn(root);

  // Unpublished: no amounts, windows, offers, payment details or acceptance line (§5.5, §5.6).
  if (!TARIFFS.published) {
    return (
      <div className="rg tana-shell">
        <section className="rg-sec" aria-labelledby="tariffs-title">
          <header className="abs-head">
            <span className="abs-num" aria-hidden="true">01</span>
            <div>
              <h2 id="tariffs-title">Registration fees</h2>
              <p role="status">Fees, categories and payment details will be published by the Organising Committee.</p>
            </div>
          </header>
        </section>
      </div>
    );
  }

  const spot = money(TARIFFS.spot, 'INR');

  return (
    <div ref={root} className="rg tana-shell">
      <section className="rg-sec" aria-labelledby="tariffs-title">
        <header className="abs-head" data-fly="left">
          <span className="abs-num" aria-hidden="true">01</span>
          <div>
            <h2 id="tariffs-title">Registration fees</h2>
            <p>Fees depend on when you register. Pick a period to compare, or read the full table.</p>
          </div>
        </header>

        <div className="rg-periods" role="group" aria-label="Registration period">
          {TARIFFS.windows.map((w, i) => (
            <button
              key={w.id}
              type="button"
              className="rg-period"
              aria-pressed={active === w.id}
              onClick={() => setActive(w.id)}
              data-fly
              style={{ '--d': i } as CSSProperties}
            >
              <span className="rg-period-label">{w.label}</span>
              <span className="rg-period-when">{w.when}</span>
              {open === w.id && <span className="rg-open">Open now</span>}
            </button>
          ))}
        </div>

        <div className="rg-table-wrap" data-fly>
          <table className="rg-table">
            <caption className="visually-hidden">Registration fees by category and period</caption>
            <thead>
              <tr>
                <th scope="col">Category</th>
                {TARIFFS.windows.map((w) => (
                  <th key={w.id} scope="col" className={active === w.id ? 'is-active' : undefined}>
                    {w.label}
                    <small>{w.when}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TARIFFS.rows.map((row) => (
                <tr key={row.category}>
                  <th scope="row">{row.category}</th>
                  {TARIFFS.windows.map((w) => (
                    <td key={w.id} className={active === w.id ? 'is-active' : undefined}>
                      <FeeCell fee={row.fees[w.id]} currency={row.currency} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rg-sec" aria-labelledby="pay-title">
        <header className="abs-head" data-fly="left">
          <span className="abs-num" aria-hidden="true">02</span>
          <div>
            <h2 id="pay-title">Spot registration</h2>
            <p>Payment details will be published by the Organising Committee.</p>
          </div>
        </header>

        <div className="rg-pay-grid">
          <div className="rg-spot" data-fly="left">
            <UsersRound size={28} aria-hidden="true" />
            <p>Spot registration at the venue</p>
            <strong>{spot}</strong>
            <span>plus GST</span>
          </div>
        </div>

        <ul className="rg-notes" data-fly>
          {TARIFFS.notes.map((note) => <li key={note}>{note}</li>)}
          <li>
            Registering means you accept the{' '}
            <button type="button" className="terms-link" onClick={onOpenTerms}>terms and conditions</button>.
          </li>
        </ul>
      </section>
    </div>
  );
}
