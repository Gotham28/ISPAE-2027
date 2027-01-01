import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, CreditCard, Printer, RefreshCw } from 'lucide-react';
import { TARIFFS } from '../data/landing';
import { EVENT_GATES } from '../config/event';
import { LIVE_TEST, showsRegistered } from '../config/registration';
import { DelegatePass, type Pass } from './DelegatePass';
import { earnStamp } from './UnniGuide';
import { message, pay, statusFor, type Payment, type Quote, type Registration } from '../paymentClient';

function money(amount: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 0 }).format(amount / 100);
}

const unavailable = {
  test_closed: 'The temporary live test is closed.',
  fee_pending: 'The committee will announce this fee later.',
  tax_policy_pending: 'Online payment opens once the committee confirms the tax treatment for this fee.',
  currency_pending: 'Online payment in US dollars is not open yet.',
  registration_closed: 'Online registration has closed.',
  unknown_category: 'Please select a current registration category.',
};

export function FeeSummary({ quote }: { quote: Quote }) {
  if (!quote.available && quote.reason !== 'currency_pending') return <p role="status">{unavailable[quote.reason]}</p>;
  const period = TARIFFS.windows.find(window => window.id === quote.period);
  const included = quote.gstIncluded && <span>GST included</span>;
  return (
    <>
    <div className="payment-quote">
      <div>
        <strong>{quote.category}</strong>
        {quote.category === LIVE_TEST ? <span>Real payment for organisers only, no conference admission</span>
          : <span>{period?.label} · {period?.when} (IST)</span>}
      </div>
      <div>
        <strong>{quote.available ? money(quote.amountPaise) : `USD ${quote.amountMinor / 100}`}</strong>
        {included}
      </div>
    </div>
    {!quote.available && <p role="status">{unavailable[quote.reason]}</p>}
    {quote.available && quote.category !== LIVE_TEST && EVENT_GATES.termsPublished && (
      <p>Before paying, review the <a className="terms-link" href="/terms" target="_blank" rel="noopener noreferrer">registration and cancellation terms (opens in a new tab)</a>.</p>
    )}
    </>
  );
}

function DelegateSummary({ delegate }: { delegate: Registration }) {
  return (
    <div className="reg-summary-grid">
      <div><small>{delegate.category === LIVE_TEST ? 'Tester' : 'Delegate'}</small><strong>{delegate.name}</strong><span>{delegate.email}</span></div>
      <div><small>Category</small><strong>{delegate.category}</strong></div>
    </div>
  );
}

const payments = {
  unverified: 'Payment requires verification',
  pending: 'Payment pending',
  paid: 'Payment received',
  manually_paid: 'Payment confirmed by the Secretariat',
  refunded: 'Payment refunded',
  partially_refunded: 'Partial refund recorded',
};

/** Only the server's answer makes someone registered. The gateway test never does. */
function heading(payment: Payment | undefined, category: string, busy: boolean) {
  if (!payment) return busy ? 'Checking your payment…' : 'Payment not checked';
  if (category === LIVE_TEST) return payments[payment.status];
  if (showsRegistered({ ...payment, category })) return 'You are registered';
  if (payment.status === 'refunded') return 'You are no longer registered';
  return 'Not registered yet';
}

export function RegistrationPayment({ registration, reset }: { registration: Registration; reset: () => void }) {
  const [payment, setPayment] = useState<Payment & { pass?: Pass }>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  /** Paid just now, on this screen. Not when an earlier registration is looked up. */
  const [celebrate, setCelebrate] = useState(false);
  const [copyLabel, setCopyLabel] = useState('Copy reference ID');
  const receipt = payment?.receipt;
  const quote = payment?.quote;
  const authorized = payment?.attempt === 'authorized';
  const registered = !!payment && showsRegistered({ ...payment, category: registration.category });
  const test = registration.category === LIVE_TEST;

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(registration.referenceCode);
      setCopyLabel('Reference copied');
    } catch {
      setCopyLabel('Select and copy the reference above');
    }
  }

  useEffect(() => {
    let active = true;
    statusFor(registration)
      .then(result => { if (active) setPayment(result.payment); })
      .catch(err => { if (active) setError(message(err)); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [registration]);

  useEffect(() => { if (registered) earnStamp('delegate'); }, [registered]);

  async function update(openCheckout: boolean) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const next = openCheckout && quote?.available
        ? await pay(registration, quote)
        : (await statusFor(registration)).payment;
      setPayment(next);
      if (showsRegistered({ ...next, category: registration.category }) && !registered) setCelebrate(true);
      if (openCheckout && next.status === 'pending' && (!next.attempt || next.attempt === 'failed')) {
        setNotice(test ? 'Checkout closed. You can resume with the reference above.'
          : 'Payment was not completed. You are not registered yet. Pay to complete your registration.');
      }
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="reg-success-panel payment-panel" aria-busy={busy}>
      {celebrate && <div className="unni-celebrate" aria-hidden="true">
        <img className="plan-cheer" src="/images/mascot/mascot-wave.png" alt="" />
        {Array.from({ length: 12 }, (_, i) => <i key={i} style={{ left: (i + 1) * 7 + '%', animationDelay: (i * 7 % 11) / 10 + 's' }} />)}
      </div>}
      {test && <p className="payment-test">Live ₹10 gateway test. This receipt does not grant conference admission.</p>}
      {payment?.mode === 'test' && <p className="payment-test">Test mode · Simulated payments only</p>}
      <div className="reg-success-head" role="status">
        {registered || (test && receipt) ? <CheckCircle2 size={24} /> : <Clock size={24} />}
        <div>
          <h3>{heading(payment, registration.category, busy)}</h3>
          {payment && !test && payment.status !== 'pending' && <p>{payments[payment.status]}</p>}
          <p>Reference ID <strong className="tabular payment-reference">{registration.referenceCode}</strong></p>
          <button type="button" className="copy-reference no-print" onClick={copyReference} aria-live="polite">
            {copyLabel}
          </button>
          <p>Details saved {new Date(registration.createdAt).toLocaleString('en-IN')}</p>
          {payment?.status === 'pending' && (
            <p>{!test && !authorized && 'Pay to complete your registration. '}Keep this reference. Use it with your email under Check registration to come back later.</p>
          )}
        </div>
      </div>
      {registered && payment.pass && <DelegatePass registration={registration} pass={payment.pass} />}
      <DelegateSummary delegate={registration} />
      {registration.emailing && payment?.status === 'pending' && !authorized && <p>If you do not pay now, we will email this reference to {registration.email} once.</p>}
      {payment?.status === 'unverified' && !registered && <p>Contact the Secretariat about your earlier payment before you pay again.</p>}
      {payment?.status === 'manually_paid' && <p>Your earlier payment is confirmed. No further payment is needed.</p>}
      {receipt && (
        <>
        <div className="payment-quote">
          <div>
            <strong>Original payment · {receipt.method?.toUpperCase()}</strong>
            <span>{receipt.id} · {new Date(receipt.paidAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</span>
          </div>
          <strong>{money(receipt.amountMinor, receipt.currency)}</strong>
        </div>
        {receipt.refundedMinor > 0 && (
          <p>Processed refunds recorded for this payment total <strong>{money(receipt.refundedMinor, receipt.currency)}</strong>.</p>
        )}
        {receipt.extraCapture && (
          <p>Multiple payments were captured for this registration. Captures in {receipt.currency} total{' '}
            <strong>{money(receipt.capturedMinor, receipt.currency)}</strong>. Processed refunds total{' '}
            <strong>{money(receipt.totalRefundedMinor, receipt.currency)}</strong>.</p>
        )}
        {payment?.status === 'paid' && <p>Keep your reference private. You can open this receipt again with your email and reference under Check registration.</p>}
        </>
      )}
      {authorized && !registered && <p role="status">The bank has approved this payment but it is not confirmed yet{test ? '' : ', so you are not registered yet'}. Please wait a few minutes and refresh. Do not pay again.</p>}
      {payment?.status === 'pending' && !authorized && quote && (
        <>
          <FeeSummary quote={quote} />
          {payment.attempt === 'created' && <p role="status">A payment was started and has no result yet. If you approved it, wait a few minutes and refresh before you pay again.</p>}
          {payment.attempt === 'failed' && <p>The last payment failed. You can try again with this reference.</p>}
          {quote.available && !payment.enabled && <p>Online payment is unavailable right now. Your details are saved, so you can come back and pay.</p>}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className="reg-error-banner">{error}</p>}
      <div className="reg-success-actions no-print">
        {quote?.available && payment?.enabled && !authorized && !error && (
          <button type="button" className="btn-lime" disabled={busy} onClick={() => update(true)}>
            <CreditCard size={18} /> {payment.mode === 'test' ? 'Test payment' : 'Pay'} · {money(quote.amountPaise)}
          </button>
        )}
        <button type="button" className="btn-outline" disabled={busy} onClick={() => update(false)}>
          <RefreshCw size={16} /> {busy ? 'Please wait…' : 'Refresh status'}
        </button>
        <button type="button" className="btn-outline" disabled={busy} onClick={() => window.print()}>
          <Printer size={16} /> {receipt ? 'Print / Save receipt' : 'Print this page'}
        </button>
        <button type="button" className="btn-outline" disabled={busy} onClick={reset}>Back to registration</button>
      </div>
    </div>
  );
}
