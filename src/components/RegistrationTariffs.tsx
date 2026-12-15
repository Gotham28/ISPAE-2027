import { useRef, useState, type CSSProperties } from 'react';
import { Check, Copy, Landmark, UsersRound } from 'lucide-react';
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

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rg-pay-row">
      <dt>{label}</dt>
      <dd>
        <span className="tabular">{value}</span>
        <button
          type="button"
          className="rg-copy"
          aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
          onClick={() => {
            void navigator.clipboard?.writeText(value).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1600);
            });
          }}
        >
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </dd>
    </div>
  );
}

export function RegistrationTariffs({ onOpenTerms }: { onOpenTerms: () => void }) {
  const open = openWindow();
  const [active, setActive] = useState(open ?? 'early');
  const root = useRef<HTMLDivElement>(null);
  useFlyIn(root);
  const spot = money(TARIFFS.spot, 'INR');
  const pay = TARIFFS.payment;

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
            <h2 id="pay-title">Spot registration and payment</h2>
            <p>Pay by NEFT or IMPS to the KAPE conference account, then enter the transaction reference in the form below.</p>
          </div>
        </header>

        <div className="rg-pay-grid">
          <div className="rg-spot" data-fly="left">
            <UsersRound size={28} aria-hidden="true" />
            <p>Spot registration at the venue</p>
            <strong>{spot}</strong>
            <span>plus GST</span>
          </div>
          <div className="rg-pay" data-fly="right">
            <h3><Landmark size={20} aria-hidden="true" />Payment details</h3>
            <dl>
              <div className="rg-pay-row"><dt>Account name</dt><dd>{pay.accountName}</dd></div>
              <CopyRow label="Account number" value={pay.accountNumber} />
              <CopyRow label="IFSC" value={pay.ifsc} />
              <div className="rg-pay-row"><dt>Bank</dt><dd>{pay.bank}</dd></div>
            </dl>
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
