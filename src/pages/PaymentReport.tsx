import { useCallback, useEffect, useRef, useState } from 'react';
import { download } from '../abstractClient';
import { message, type Mode } from '../paymentClient';
import { createPaymentReportSession } from './paymentReportSession';

interface Entry {
  reference: string;
  name: string;
  email: string;
  category: string;
  registeredAt: string;
  status: string;
  orderId: string | null;
  paymentId: string | null;
  capturedAt: string | null;
  currency: string | null;
  method: string | null;
  attempt: string | null;
  errorCode: string | null;
  orderAmount: number | null;
  captured: number;
  refunded: number;
  refundState: string | null;
  receiptStatus: string | null;
  extraCapture: boolean;
}

const money = (paise: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' });
const rowDay = (row: Entry) => day.format(new Date(row.capturedAt ?? row.registeredAt));

function exportEntries(rows: Entry[]) {
  function cell(value: unknown) {
    const text = String(value ?? '').replaceAll('"', '""');
    return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text + '"';
  }
  const header = ['Reference', 'Delegate', 'Email', 'Category', 'Registered (UTC)', 'Status', 'Order',
    'Payment', 'Method', 'Attempt', 'Error', 'Capture recorded (UTC)', 'Currency', 'Order amount',
    'Captured', 'Processed refunds', 'Refund states', 'Receipt email', 'Extra capture'];
  const entries = rows.map(row => [row.reference, row.name, row.email, row.category, row.registeredAt, row.status,
    row.orderId, row.paymentId, row.method, row.attempt, row.errorCode, row.capturedAt, row.currency,
    row.orderAmount == null ? '' : row.orderAmount / 100, row.captured / 100, row.refunded / 100, row.refundState,
    row.receiptStatus, row.extraCapture ? 'Yes' : '']);
  download('ISPAE-payments.csv', '\uFEFF' + [header, ...entries].map(row => row.map(cell).join(',')).join('\r\n'));
}

export default function PaymentReport() {
  const session = useRef(createPaymentReportSession()).current;
  const [key, setKey] = useState('');
  const [report, setReport] = useState<{ mode: Mode; emailEnabled: boolean; rows: Entry[] }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [date, setDate] = useState('');

  const signOut = useCallback(() => {
    session.invalidate();
    setKey('');
    setReport(undefined);
    setBusy(false);
    setError('');
    setFilter('');
    setDate('');
    setSearch('');
  }, [session]);

  useEffect(() => {
    if (!report) return;
    const timer = window.setTimeout(signOut, 15 * 60 * 1000);
    return () => window.clearTimeout(timer);
  }, [report, signOut]);

  async function load() {
    const request = session.begin();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/payments/report', {
        method: 'POST', headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(20000),
      });
      const data = await response.json();
      if (!session.isCurrent(request)) return;
      if (!response.ok) {
        signOut();
        setError(data.error || 'Report unavailable.');
        return;
      }
      setReport(data);
    } catch (err) {
      if (session.isCurrent(request)) setError(message(err));
    } finally {
      if (session.isCurrent(request)) setBusy(false);
    }
  }

  const rows = (report?.rows ?? []).filter(row =>
    (!filter || row.status === filter || row.attempt === filter)
    && (!date || rowDay(row) === date)
    && [row.reference, row.name, row.email, row.category, row.orderId, row.paymentId, row.method, row.receiptStatus,
      row.extraCapture && 'extra capture']
      .join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const count = new Set(rows.map(row => row.reference)).size;
  const captured = rows.reduce((sum, row) => sum + row.captured, 0);
  const refunds = rows.reduce((sum, row) => sum + row.refunded, 0);

  return (
    <main className="tana-shell tana-section payment-report">
      <a href="/register">← Registration</a>
      <h1>ISPAE payments</h1>
      {error && <p role="alert" className="reg-error-banner">{error}</p>}
      {!report ? (
        <form className="reg-form-card reg-form-body" onSubmit={event => { event.preventDefault(); void load(); }}>
          <div className="form-field">
            <label htmlFor="organiser-access">Organiser access key</label>
            <input id="organiser-access" value={key} onChange={event => setKey(event.target.value)}
              type="password" required autoComplete="off" />
          </div>
          <button className="btn-lime" disabled={busy}>{busy ? 'Opening…' : 'Open payment report'}</button>
        </form>
      ) : (
        <>
          {report.mode === 'test' && <p className="payment-test">Test mode · Simulated payments only</p>}
          <div className="reg-success-actions">
            <button className="btn-outline" disabled={busy} onClick={load}>{busy ? 'Refreshing…' : 'Refresh'}</button>
            <button className="btn-lime" disabled={!rows.length} onClick={() => exportEntries(rows)}>Export filtered CSV</button>
            <button className="btn-outline" onClick={signOut}>Sign out</button>
          </div>
          <div className="form-grid-3">
            <label className="form-field">Search
              <input type="search" placeholder="Delegate, ID or category" value={search} onChange={e => setSearch(e.target.value)} />
            </label>
            <label className="form-field">Status or attempt
              <select value={filter} onChange={e => setFilter(e.target.value)}>
                <option value="">All</option>
                {['pending', 'paid', 'failed', 'authorized', 'partially_refunded', 'refunded', 'unverified'].map(value =>
                  <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
              </select>
            </label>
            <label className="form-field">Capture or registration date (IST)
              <input type="date" value={date} onChange={e => setDate(e.target.value)} />
            </label>
          </div>
          <div className="reg-summary-grid">
            <div><small>Delegates</small><strong>{count}</strong></div>
            <div><small>Captured</small><strong>{money(captured)}</strong></div>
            <div><small>Processed refunds recorded</small><strong>{money(refunds)}</strong></div>
            <div><small>After recorded refunds, before charges</small><strong>{money(captured - refunds)}</strong></div>
          </div>
          <p>Each row shows one payment attempt or a registration awaiting payment. Verify settlement in the merchant dashboard.</p>
          {report.emailEnabled && <p>Accepted emails have reached the mail provider. Check its delivery log for bounces.
            Search for “needs review” to find receipts that ran out of retries.</p>}
          <div className="rg-table-wrap">
            <table className="rg-table">
              <thead><tr><th>Delegate</th><th>Registration</th><th>Attempt</th><th>Captured</th><th>Refunds</th></tr></thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.paymentId ?? row.orderId ?? row.reference}>
                    <th scope="row">{row.name}<small>{row.email}</small><small>{row.category}</small></th>
                    <td>{row.status.replaceAll('_', ' ')}<small>{row.reference}</small><small>{rowDay(row)}</small></td>
                    <td>{row.attempt ?? '—'} {row.method}<small>{row.paymentId}</small><small>{row.orderId}</small><small>{row.errorCode}</small></td>
                    <td>{money(row.captured)}{row.extraCapture && <small>Extra capture</small>}
                      {row.receiptStatus && <small>Email · {row.receiptStatus}</small>}</td>
                    <td>{money(row.refunded)}<small>{row.refundState}</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && <p>No matching records.</p>}
        </>
      )}
    </main>
  );
}
