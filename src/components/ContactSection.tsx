import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Landmark, Printer } from 'lucide-react';
import { EVENT_2027, SECRETARIAT_CONTACT } from '../data/conference';

const REGISTRATION_CATEGORIES = [
  'ISPAE Member',
  'Non ISPAE Member',
  'Trainees / PGs',
  'International Delegates',
  'Pediatricians and Physicians (1-day)',
  'Allied HCPs',
] as const;

export function ContactSection() {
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
  const [amountPaid, setAmountPaid] = useState('');
  const [utrNo, setUtrNo] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !contactNo.trim()) return;
    setSubmitted(true);
  };

  const resetForm = () => {
    setSubmitted(false);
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
    setAmountPaid('');
    setUtrNo('');
    setPaymentDate('');
  };

  const summaryBody = [
    `10th ISPAE Biennial Meeting 2027 — Registration Form`,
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
    `Amount Paid: ₹${amountPaid}`,
    `Transaction ID / UTR No.: ${utrNo}`,
    `Date of Payment: ${paymentDate}`,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <section className="tana-section tana-shell" aria-label="ISPAE 2027 delegate registration form">
      <div className="reg-form-card">
        <div className="reg-form-banner">
          <div>
            <h2>ISPAE 2027 · Registration Form</h2>
            <p>
              {EVENT_2027.title} · {EVENT_2027.mainDates} · {EVENT_2027.mainVenue},{' '}
              {EVENT_2027.mainCity}
            </p>
          </div>
          <span className="pill-badge">{EVENT_2027.hosts}</span>
        </div>

        {submitted ? (
          <div className="reg-success-panel" role="status">
            <div className="reg-success-head">
              <CheckCircle2 size={24} aria-hidden="true" />
              <div>
                <h3>Registration Details Prepared for {name}</h3>
                <p>
                  Review your submitted delegate details and UTR payment record below. Send a copy
                  to the secretariat or print for your records.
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
              <div>
                <small>7. Payment Confirmation</small>
                <strong>Amount: {amountPaid ? `₹${amountPaid}` : '—'}</strong>
                <span>
                  UTR: {utrNo || '—'} · Date: {paymentDate || '—'}
                </span>
              </div>
            </div>

            <div className="reg-success-actions">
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
              <button type="button" className="btn-outline" onClick={resetForm}>
                Register Another Delegate
              </button>
            </div>
          </div>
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

            {/* 7. Payment Confirmation */}
            <fieldset className="reg-fieldset">
              <legend className="reg-legend">7. Payment Confirmation</legend>
              <div className="form-grid-3">
                <div className="form-field">
                  <label htmlFor="reg-amount">Amount Paid (₹) *</label>
                  <input
                    id="reg-amount"
                    type="text"
                    required
                    placeholder="e.g. 9000"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="reg-utr">Transaction ID / UTR No. *</label>
                  <input
                    id="reg-utr"
                    type="text"
                    required
                    placeholder="Bank UTR / Reference No."
                    value={utrNo}
                    onChange={(e) => setUtrNo(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="reg-paydate">Date of Payment *</label>
                  <input
                    id="reg-paydate"
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                  />
                </div>
              </div>
            </fieldset>

            <button type="submit" className="btn-lime reg-submit-btn">
              <span>Submit Delegate Registration</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
