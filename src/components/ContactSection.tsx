import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Landmark, Printer, Search } from 'lucide-react';
import { EVENT_2027, SECRETARIAT_CONTACT } from '../data/conference';
import { transitionView } from '../transitionView';

const REGISTRATION_CATEGORIES = [
  'ISPAE Member',
  'Non ISPAE Member',
  'Trainees / PGs',
  'International Delegates',
  'Pediatricians and Physicians (1-day)',
  'Allied HCPs',
] as const;

export function ContactSection() {
  const [mode, setMode] = useState<'register' | 'lookup'>('register');
  const [lookupRef, setLookupRef] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [contactNo, setContactNo] = useState('');
  const [designation, setDesignation] = useState('');
  const [institution, setInstitution] = useState('');
  const [stateCity, setStateCity] = useState('');
  const [otherSpecify, setOtherSpecify] = useState('');
  const [category, setCategory] = useState<string>(REGISTRATION_CATEGORIES[0]);
  const [isMember, setIsMember] = useState<'Yes' | 'No'>('Yes');
  const [membershipNo, setMembershipNo] = useState('');
  const [dietary, setDietary] = useState<'Veg' | 'Non Veg'>('Veg');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [referenceCode, setReferenceCode] = useState<string | null>(null);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const formCard = useRef<HTMLDivElement>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !contactNo.trim()) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          contactNo: contactNo.trim(),
          designation: designation.trim(),
          institution: institution.trim(),
          stateCity: stateCity.trim(),
          otherSpecify: otherSpecify.trim(),
          category,
          isMember,
          membershipNo: membershipNo.trim(),
          dietary,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        registration?: { referenceCode?: string; createdAt?: string };
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Could not submit your registration. Please try again.');
        return;
      }
      setReferenceCode(data.registration?.referenceCode ?? null);
      setSubmittedAt(data.registration?.createdAt ?? null);
      transitionView(() => {
        setSubmitted(true);
        formCard.current?.scrollIntoView({ block: 'start' });
      });
    } catch {
      setErrorMsg('Network error while saving your registration. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!lookupRef.trim() || !lookupEmail.trim()) return;
    setLookupError(null);
    setLookupLoading(true);
    try {
      const qs = new URLSearchParams({
        ref: lookupRef.trim().toUpperCase(),
        email: lookupEmail.trim().toLowerCase(),
      });
      const res = await fetch(`/api/register?${qs.toString()}`);
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        registration?: {
          referenceCode: string;
          name: string;
          email: string;
          contactNo: string;
          designation: string;
          institution: string;
          stateCity: string;
          otherSpecify: string;
          category: string;
          isMember: 'Yes' | 'No';
          membershipNo: string;
          dietary: 'Veg' | 'Non Veg';
          createdAt: string;
        };
      };
      if (!res.ok || !data.ok || !data.registration) {
        setLookupError(data.error || 'No matching registration found.');
        return;
      }
      const r = data.registration;
      setReferenceCode(r.referenceCode);
      setName(r.name);
      setEmail(r.email);
      setContactNo(r.contactNo);
      setDesignation(r.designation);
      setInstitution(r.institution);
      setStateCity(r.stateCity);
      setOtherSpecify(r.otherSpecify);
      setCategory(r.category);
      setIsMember(r.isMember);
      setMembershipNo(r.membershipNo);
      setDietary(r.dietary);
      setSubmittedAt(r.createdAt);
      transitionView(() => {
        setSubmitted(true);
        formCard.current?.scrollIntoView({ block: 'start' });
      });
    } catch {
      setLookupError('Network error while checking registration status.');
    } finally {
      setLookupLoading(false);
    }
  };

  const resetForm = () => {
    setSubmitted(false);
    setErrorMsg(null);
    setLookupError(null);
    setMode('register');
    setReferenceCode(null);
    setSubmittedAt(null);
    setName('');
    setEmail('');
    setContactNo('');
    setDesignation('');
    setInstitution('');
    setStateCity('');
    setOtherSpecify('');
    setCategory(REGISTRATION_CATEGORIES[0]);
    setIsMember('Yes');
    setMembershipNo('');
    setDietary('Veg');
  };

  const summaryBody = [
    `10th ISPAE Biennial Meeting 2027 — Registration Confirmation`,
    referenceCode ? `Reference ID: ${referenceCode}` : null,
    `Name: ${name}`,
    `Email: ${email}`,
    `Contact No.: ${contactNo}`,
    `Designation: ${designation}`,
    `Institution: ${institution}`,
    `State: ${stateCity}`,
    otherSpecify ? `Others: ${otherSpecify}` : null,
    `Registration Category: ${category}`,
    `ISPAE Member: ${isMember}${membershipNo ? ` (Membership No.: ${membershipNo})` : ''}`,
    `Dietary Choice: ${dietary}`,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <section className="tana-section tana-shell" aria-label="ISPAE 2027 delegate registration form">
      <div className="reg-form-card" ref={formCard}>
        <div className="reg-form-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            <img
              src="/images/mascot/mascot-scroll.png"
              alt=""
              aria-hidden="true"
              className="tana-mascot-inline tana-mascot-scroll"
            />
            <div>
              <h2>ISPAE 2027 · Registration Form</h2>
              <p>
                {EVENT_2027.title} · {EVENT_2027.mainDates} · {EVENT_2027.mainVenue},{' '}
                {EVENT_2027.mainCity}
              </p>
            </div>
          </div>
          <span className="pill-badge">{EVENT_2027.hosts}</span>
        </div>

        <div className="reg-mode-bar no-print" role="tablist" aria-label="Registration options">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register' && !submitted}
            className={`reg-mode-tab ${mode === 'register' ? 'is-active' : ''}`}
            onClick={() => {
              if (submitted) resetForm();
              setMode('register');
              setErrorMsg(null);
            }}
          >
            New Registration
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'lookup'}
            className={`reg-mode-tab ${mode === 'lookup' ? 'is-active' : ''}`}
            onClick={() => {
              setSubmitted(false);
              setMode('lookup');
              setLookupError(null);
            }}
          >
            <Search size={14} aria-hidden="true" />
            <span>Check Registration Status</span>
          </button>
        </div>

        {submitted ? (
          <div className="reg-success-panel" role="status">
            <div className="reg-success-head">
              <CheckCircle2 size={24} aria-hidden="true" />
              <div>
                <h3>Registration Confirmed for {name}</h3>
                <p>
                  Your delegate details have been saved securely in the ISPAE 2027 database.
                  {referenceCode ? (
                    <>
                      {' '}Reference ID: <strong className="tabular">{referenceCode}</strong>
                    </>
                  ) : null}
                  {submittedAt ? ` · Saved ${new Date(submittedAt).toLocaleString()}` : ''}
                </p>
              </div>
            </div>

            <div className="reg-summary-grid">
              <div>
                <small>1. Personal Details</small>
                <strong>{name}</strong>
                <span>{email} · {contactNo}</span>
              </div>
              <div>
                <small>2. Professional Details</small>
                <strong>{designation || '—'}</strong>
                <span>
                  {institution || '—'} · {stateCity || '—'}
                  {otherSpecify ? ` (${otherSpecify})` : ''}
                </span>
              </div>
              <div>
                <small>3–5. Category, Membership &amp; Diet</small>
                <strong>{category}</strong>
                <span>
                  ISPAE Member: {isMember}
                  {membershipNo ? ` · #${membershipNo}` : ''} · Diet: {dietary}
                </span>
              </div>
            </div>

            <div className="reg-bank-card reg-receipt-bank">
              <div className="reg-bank-icon">
                <Landmark size={20} aria-hidden="true" />
              </div>
              <dl className="reg-bank-dl">
                <div>
                  <dt>Account Name</dt>
                  <dd>Kairali Association of Pediatric Endocrinology (KAPE)</dd>
                </div>
                <div>
                  <dt>Account Number</dt>
                  <dd className="tabular">926010030121515</dd>
                </div>
                <div>
                  <dt>IFSC</dt>
                  <dd className="tabular">UTIB0002746</dd>
                </div>
                <div>
                  <dt>Bank</dt>
                  <dd>Axis Bank, Sreekariyam, Thiruvananthapuram, Keralam</dd>
                </div>
              </dl>
            </div>

            <div className="reg-success-actions no-print">
              <a
                href={`mailto:${SECRETARIAT_CONTACT.secretariat2026.email}?subject=${encodeURIComponent(
                  `ISPAE 2027 Registration — ${name}`,
                )}&body=${encodeURIComponent(summaryBody)}`}
                className="btn-lime"
              >
                <span>Email Registration Copy to Secretariat</span>
                <ArrowRight size={16} aria-hidden="true" />
              </a>
              <button
                type="button"
                className="btn-outline"
                onClick={() => window.print()}
              >
                <Printer size={16} aria-hidden="true" />
                <span>Print Receipt</span>
              </button>
              <button type="button" className="btn-outline" onClick={() => transitionView(resetForm)}>
                Register Another Delegate
              </button>
            </div>
          </div>
        ) : mode === 'lookup' ? (
          <form onSubmit={handleLookup} className="reg-form-body">
            <fieldset className="reg-fieldset">
              <legend className="reg-legend">Look Up Your Saved Registration</legend>
              <p className="reg-lookup-lead">
                Enter the Reference ID shown on your confirmation screen (for example{' '}
                <strong className="tabular">ISPAE27-580A96</strong>) and the email address you
                registered with to view or re-print your receipt.
              </p>
              <div className="form-grid-2">
                <div className="form-field">
                  <label htmlFor="lookup-ref">Reference ID *</label>
                  <input
                    id="lookup-ref"
                    type="text"
                    required
                    placeholder="ISPAE27-XXXXXX"
                    value={lookupRef}
                    onChange={(e) => setLookupRef(e.target.value.toUpperCase())}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="lookup-email">Registered Email *</label>
                  <input
                    id="lookup-email"
                    type="email"
                    required
                    placeholder="doctor@hospital.org"
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                  />
                </div>
              </div>
            </fieldset>

            {lookupError && (
              <div role="alert" className="reg-error-banner">
                {lookupError}
              </div>
            )}

            <button type="submit" className="btn-lime reg-submit-btn" disabled={lookupLoading}>
              <span>{lookupLoading ? 'Searching Database…' : 'Find My Registration'}</span>
              <Search size={17} aria-hidden="true" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="reg-form-body">
            {/* 1. Personal Details */}
            <fieldset className="reg-fieldset">
              <legend className="reg-legend">1. Personal Details</legend>
              <div className="form-grid-3">
                <div className="form-field">
                  <label htmlFor="reg-name">Name *</label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    placeholder="Dr. Full Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="reg-email">Email *</label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    placeholder="doctor@hospital.org"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="reg-phone">Contact No. *</label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    placeholder="10-digit mobile / WhatsApp"
                    value={contactNo}
                    onChange={(e) => setContactNo(e.target.value)}
                  />
                </div>
              </div>
            </fieldset>

            {/* 2. Professional Details */}
            <fieldset className="reg-fieldset">
              <legend className="reg-legend">2. Professional Details</legend>
              <div className="form-grid-2">
                <div className="form-field">
                  <label htmlFor="reg-designation">Designation *</label>
                  <input
                    id="reg-designation"
                    type="text"
                    required
                    placeholder="e.g. Consultant Pediatric Endocrinologist"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="reg-institution">Institution *</label>
                  <input
                    id="reg-institution"
                    type="text"
                    required
                    placeholder="Hospital / Medical College"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="reg-state">State *</label>
                  <input
                    id="reg-state"
                    type="text"
                    required
                    placeholder="State / City"
                    value={stateCity}
                    onChange={(e) => setStateCity(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="reg-other">Others - Specify</label>
                  <input
                    id="reg-other"
                    type="text"
                    placeholder="Optional notes or specialization"
                    value={otherSpecify}
                    onChange={(e) => setOtherSpecify(e.target.value)}
                  />
                </div>
              </div>
            </fieldset>

            {/* 3. Registration Category */}
            <fieldset className="reg-fieldset">
              <legend className="reg-legend">3. Registration Category (select one)</legend>
              <div className="reg-category-grid" role="radiogroup" aria-label="Registration Category">
                {REGISTRATION_CATEGORIES.map((item) => (
                  <label
                    key={item}
                    className={`reg-choice-box ${category === item ? 'is-selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="regCategory"
                      value={item}
                      checked={category === item}
                      onChange={() => setCategory(item)}
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* 4. Membership & 5. Dietary Choice */}
            <div className="form-grid-2">
              <fieldset className="reg-fieldset">
                <legend className="reg-legend">4. Membership</legend>
                <div className="reg-inline-radios">
                  <span className="reg-inline-label">ISPAE Member:</span>
                  {(['Yes', 'No'] as const).map((val) => (
                    <label
                      key={val}
                      className={`reg-choice-chip ${isMember === val ? 'is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="isIspaemember"
                        value={val}
                        checked={isMember === val}
                        onChange={() => setIsMember(val)}
                      />
                      <span>{val}</span>
                    </label>
                  ))}
                </div>
                <div className="form-field" style={{ marginTop: '12px', marginBottom: 0 }}>
                  <label htmlFor="reg-member-no">Membership No.</label>
                  <input
                    id="reg-member-no"
                    type="text"
                    placeholder={isMember === 'Yes' ? 'Enter ISPAE membership ID' : 'Optional'}
                    value={membershipNo}
                    onChange={(e) => setMembershipNo(e.target.value)}
                  />
                </div>
              </fieldset>

              <fieldset className="reg-fieldset">
                <legend className="reg-legend">5. Dietary Choice</legend>
                <div className="reg-inline-radios">
                  {(['Veg', 'Non Veg'] as const).map((diet) => (
                    <label
                      key={diet}
                      className={`reg-choice-box ${dietary === diet ? 'is-selected' : ''}`}
                      style={{ flex: 1 }}
                    >
                      <input
                        type="radio"
                        name="dietaryChoice"
                        value={diet}
                        checked={dietary === diet}
                        onChange={() => setDietary(diet)}
                      />
                      <span>{diet}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            {/* 6. Payment Details */}
            <fieldset className="reg-fieldset reg-bank-fieldset">
              <legend className="reg-legend">6. Payment Details (Official Bank Account)</legend>
              <div className="reg-bank-card">
                <div className="reg-bank-icon">
                  <Landmark size={20} aria-hidden="true" />
                </div>
                <dl className="reg-bank-dl">
                  <div>
                    <dt>Account Name</dt>
                    <dd>Kairali Association of Pediatric Endocrinology (KAPE)</dd>
                  </div>
                  <div>
                    <dt>Account Number</dt>
                    <dd className="tabular">926010030121515</dd>
                  </div>
                  <div>
                    <dt>IFSC</dt>
                    <dd className="tabular">UTIB0002746</dd>
                  </div>
                  <div>
                    <dt>Bank</dt>
                    <dd>Axis Bank, Sreekariyam, Thiruvananthapuram, Keralam</dd>
                  </div>
                </dl>
              </div>
            </fieldset>

            {errorMsg && (
              <div
                role="alert"
                style={{
                  padding: '12px 16px',
                  borderRadius: '10px',
                  border: '1px solid #dc2626',
                  background: '#fef2f2',
                  color: '#991b1b',
                  fontSize: '14.5px',
                  fontWeight: 600,
                }}
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              className="btn-lime reg-submit-btn"
              disabled={submitting}
              style={submitting ? { opacity: 0.7, cursor: 'wait' } : undefined}
            >
              <span>{submitting ? 'Saving Registration…' : 'Submit Delegate Registration'}</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
