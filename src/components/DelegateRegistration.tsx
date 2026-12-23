import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Printer } from 'lucide-react';
import { earnStamp } from './UnniGuide';
import { categories, meals, type RegistrationSummary } from '../config/registration';
import { EVENT_GATES } from '../config/event';
import { EVENT_2027 } from '../data/conference';

import { post, type Quote } from '../paymentClient';
import { FeeSummary, RegistrationPayment } from './RegistrationPayment';

const fields = [
  ['name', 'Full name', 'name'],
  ['contactNo', 'Phone number', 'tel'],
  ['designation', 'Designation', 'organization-title'],
  ['institution', 'Institution', 'organization'],
  ['stateCity', 'City and state', 'address-level2'],
] as const;

/** While registration is closed, only the check of an existing registration is offered. */
export function DelegateRegistration() {
  const [config, setConfig] = useState({ preview: false, enabled: false });
  const [review, setReview] = useState<Quote>();
  const [showPayment, setShowPayment] = useState(false);
  const requestId = useRef('');
  const open = EVENT_GATES.registrationOpen || config.preview;
  useEffect(() => {
    let active = true;
    post<typeof config>('payments/config', {}).then(result => {
      if (!active) return;
      setConfig(result);
      if (result.preview) setLookup(false);
    }).catch(() => { /* Registration lookup remains available independently of payments. */ });
    return () => { active = false; };
  }, []);
  const [completion, setCompletion] = useState(0);
  const [lookup, setLookup] = useState(!open);
  const [member, setMember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<RegistrationSummary>();
  const panel = useRef<HTMLElement>(null);

  function changeMode(check: boolean) {
    requestId.current = '';
    setReview(undefined);
    setShowPayment(false);
    setCompletion(0);
    setLookup(check);
    setMember(false);
    setReceipt(undefined);
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      if (!lookup && config.enabled && !review) {
        const quote = await post<Quote>('payments/quote', { category: fields.category });
        setReview(quote);
        requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start' }));
        return;
      }
      if (!lookup) requestId.current ||= crypto.randomUUID();
      const response = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, requestId: requestId.current, action: lookup ? 'lookup' : 'register' }),
      });
      const result = await response.json();
      if (!response.ok || !result.registration?.referenceCode) {
        setError(result.error || 'Could not complete your request. Please try again.');
        return;
      }
      setShowPayment(result.payments === true);
      setReceipt(result.registration);
      earnStamp('delegate');
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start' }));
    } catch {
      setError('Could not reach the registration service. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="registration-form" ref={panel} className="delegate-portal tana-shell" aria-label="Registration portal">
      {config.preview && <p className="payment-test">Test preview. Use sample details only. No real payments will be taken.</p>}
      {receipt && showPayment ? (
        <RegistrationPayment registration={receipt} reset={() => changeMode(!open)} />
      ) : receipt ? (
        <div className="reg-success-panel selection-content" role="status">
          {!lookup && <div className="unni-celebrate" aria-hidden="true">
            <img className="plan-cheer" src="/images/mascot/mascot-wave.png" alt="" />
            {Array.from({ length: 12 }, (_, i) => <i key={i} style={{ left: (i + 1) * 7 + '%', animationDelay: (i * 7 % 11) / 10 + 's' }} />)}
          </div>}
          <div className="reg-success-head">
            <CheckCircle2 aria-hidden="true" />
            <div>
              <h2>Registration received</h2>
              <p>{EVENT_2027.title} · {EVENT_2027.mainDates}</p>
              <p>Save this private reference. Use it with your email to retrieve this record.</p>
            </div>
          </div>
          <div className="reg-summary-grid">
            <div><small>Reference</small><strong>{receipt.referenceCode}</strong></div>
            <div><small>Delegate</small><strong>{receipt.name}</strong><span>{receipt.email}</span></div>
            <div><small>Category</small><strong>{receipt.category}</strong></div>
            <div><small>Submitted</small><strong>{new Date(receipt.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'long' })}</strong></div>
          </div>
          {receipt.emailing && <p className="reg-lookup-lead">We will also email this reference to {receipt.email}. If it does not arrive, check your spam folder. Your registration is saved either way.</p>}
          <p className="reg-lookup-lead">This acknowledges your submission. Payment and attendance confirmation are separate.</p>
          <div className="reg-success-actions no-print">
            <button className="btn-lime" onClick={() => window.print()}><Printer size={16} />Print or save</button>
            {open && <button className="btn-outline" onClick={() => changeMode(false)}>New registration</button>}
            <button className="btn-outline" onClick={() => changeMode(true)}>Check registration</button>
          </div>
        </div>
      ) : (
        <div className="reg-form-card">
          {open && <div className="reg-mode-bar" role="group" aria-label="Registration options">
            {['New registration', 'Check registration'].map((text, i) => (
              <button key={text} disabled={busy} aria-pressed={Number(lookup) === i}
                className={Number(lookup) === i ? 'reg-mode-tab is-active' : 'reg-mode-tab'}
                onClick={() => { if (Number(lookup) !== i) changeMode(i === 1); }}>{text}</button>
            ))}
          </div>}
          <form key={String(lookup)} className="reg-form-body selection-content" onSubmit={submit} aria-busy={busy}
            onInput={e => {
              const fields = Array.from(e.currentTarget.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[required]'));
              setCompletion(fields.filter(field => field.validity.valid).length / fields.length);
            }}>
            {review && <>
              <h2>Review your registration fee</h2>
              <FeeSummary quote={review} />
              {!review.available && <p>You can save your registration and check back when online payment opens.</p>}
              <button type="button" className="btn-outline" disabled={busy} onClick={() => setReview(undefined)}>Edit details</button>
            </>}
            <div hidden={!!review}>
            {!lookup && <div className="form-progress" role="progressbar" aria-label="Registration fields completed"
              aria-valuenow={Math.round(100 * completion)}><i style={{ transform: 'scaleX(' + completion + ')' }} /></div>}
            <h2>{lookup ? 'Find your registration' : 'Delegate details'}</h2>
            {!open && <p className="reg-lookup-lead">Already registered? Enter your email and reference to see your record.</p>}
            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="reg-email">{lookup ? 'Registered email' : 'Email address'}</label>
                <input id="reg-email" name="email" type="email" autoComplete="email" maxLength={200} required disabled={busy} />
              </div>
              {lookup ? (
                <div className="form-field">
                  <label htmlFor="reg-ref">Registration reference</label>
                  <input id="reg-ref" name="ref" autoComplete="off" placeholder="ISPAE27-…" required maxLength={64} disabled={busy} />
                </div>
              ) : (
                <>
                  {fields.map(([name, label, auto]) => (
                    <div className="form-field" key={name}>
                      <label htmlFor={'reg-' + name}>{label}</label>
                      <input id={'reg-' + name} name={name} type={auto === 'tel' ? 'tel' : 'text'} autoComplete={auto}
                        minLength={auto === 'tel' ? 7 : 1} maxLength={auto === 'tel' ? 32 : 160} required disabled={busy} />
                    </div>
                  ))}
                  <div className="form-field">
                    <label htmlFor="reg-category">Registration category</label>
                    <select name="category" id="reg-category" defaultValue="" required disabled={busy}
                      onChange={e => setMember(e.target.value === 'ISPAE Member')}>
                      <option disabled value="">Choose a category</option>
                      {categories.map(c => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="reg-diet">Meal preference</label>
                    <select id="reg-diet" name="dietary" defaultValue="" required disabled={busy}>
                      <option disabled value="">Choose a meal</option>
                      {meals.map(m => <option key={m}>{m}</option>)}
                    </select>
                  </div>
                  {member && <div className="form-field">
                    <label htmlFor="reg-member">ISPAE membership number{!config.enabled && ' (optional)'}</label>
                    <input id="reg-member" name="membershipNo" required={config.enabled} maxLength={80} disabled={busy} />
                  </div>}
                </>
              )}
            </div>
            </div>
            {error && <p className="reg-error-banner" role="alert">{error}</p>}
            <button className="btn-lime reg-submit-btn" disabled={busy}>
              {busy ? 'Please wait…' : lookup ? 'Find registration' : config.enabled && !review ? 'Review fee' : 'Submit registration'} <ArrowRight size={17} />
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
