import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import {
  ArrowDown, ArrowUpRight, CalendarClock, CalendarDays, Download, FileText, HandHeart, Mic, Presentation, Scale, Send, ShieldCheck,
} from 'lucide-react';
import { ContactLines } from '../components/ContactLines';
import { CONTACTS, EVENT_2027 } from '../data/conference';
import { ABSTRACT_GUIDELINES } from '../data/landing';
import {
  abstractCategories, abstractPortalOpen, authorError, closedMessage, countWords, declarations, indianDate, isAccepted, presentationFormats, presentBy, presenterDateOver, WORD_LIMIT,
  type Submission, type SubmissionWindow,
} from '../data/abstracts';
import { delegateDashboardOpen } from '../data/updates';
import { download, OutOfDate, readAttachment, request, useRequest } from '../abstractClient';
import { ReviewQueue } from '../components/ReviewQueue';
import { Kasavu } from '../components/KeralaScenes';
import { PageMascot } from '../components/PageMascot';
import { useFlyIn } from '../components/useFlyIn';
import { PageLink, type PageView } from '../components/Header';

const { VITE_ABSTRACT_PORTAL_URL, VITE_ABSTRACT_REVIEW_URL } = import.meta.env;
const tabs = ['Submit abstract', 'Check status', 'Reviewer sign-in'] as const;
type Tab = typeof tabs[number];

const SECTIONS = [
  { id: 'formats', label: 'Presentation formats' },
  { id: 'deadline', label: 'Deadline and registration' },
  { id: 'eligibility', label: 'Eligibility' },
  { id: 'structure', label: 'Format and structure' },
  { id: 'ethics', label: 'Ethics and consent' },
  { id: 'categories', label: 'Categories' },
  { id: 'e-poster', label: 'E-poster guidelines' },
  { id: 'changes', label: 'Changes and withdrawals' },
  { id: 'review', label: 'Review and important dates' },
] as const;

const ETHICS_ICONS = [ShieldCheck, HandHeart, Scale];
const FORMAT_ICONS = [Mic, Presentation];

/** While the guidelines are a draft, every date of theirs says so where it stands. */
export function dated(text: string) {
  const { draft, opens, deadline, selection, presenterRegistration } = ABSTRACT_GUIDELINES;
  if (!draft) return text;
  // Without a digit it is "To be announced" or "No deadline". The deadline comes with and without its time, longest first.
  const all = [deadline, deadline.split(',')[0], opens, selection, presenterRegistration].filter(date => /\d/.test(date));
  if (!all.length) return text;
  return text.replace(new RegExp(all.map(date => date.replace(/[()]/g, '\\$&')).join('|'), 'g'), '$& (provisional)');
}

function DraftNotice({ children }: { children: string }) {
  return ABSTRACT_GUIDELINES.draft ? <p className="abs-draft tana-shell" role="note">{children}</p> : null;
}

function SectionHead({ n, id, title, lede }: { n: number; id: string; title: string; lede?: string }) {
  return (
    <header className="abs-head" data-fly="left">
      <span className="abs-num" aria-hidden="true">{String(n).padStart(2, '0')}</span>
      <div>
        <h2 id={`${id}-title`}>{title}</h2>
        {lede && <p>{lede}</p>}
      </div>
    </header>
  );
}

function Rules({ items }: { items: readonly string[] }) {
  return (
    <ol className="abs-rules">
      {items.map((t, i) => <li key={t} data-fly style={{ '--d': i } as CSSProperties}>{dated(t)}</li>)}
    </ol>
  );
}

/** Highlights the section in view in the side index. */
function useActiveSection() {
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.id);
    }, { rootMargin: '-30% 0px -60% 0px' });
    SECTIONS.forEach((s) => { const el = document.getElementById(s.id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, []);
  return active;
}

function AbstractGuidelines({ onSubmit, open, onNavigate }: { onSubmit: () => void; open: boolean; onNavigate: (view: PageView) => void }) {
  const g = ABSTRACT_GUIDELINES;
  const active = useActiveSection();
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: smooth() });

  return (
    <div className="abs-layout tana-shell">
      <nav className="abs-index" aria-label="Abstract guidelines">
        <p>On this page</p>
        <ol>
          {SECTIONS.map((s, i) => (
            <li key={s.id}>
              <a href={`#${s.id}`} aria-current={active === s.id ? 'true' : undefined}
                onClick={(e) => { e.preventDefault(); jump(s.id); }}>
                <span>{String(i + 1).padStart(2, '0')}</span>{s.label}
              </a>
            </li>
          ))}
        </ol>
        <button type="button" className="gold-button abs-index-cta" onClick={onSubmit}>{open ? 'Submit abstract' : 'Go to form'} <ArrowDown size={16} aria-hidden="true" /></button>
      </nav>

      <div className="abs-sections">
        <section id="formats" className="abs-sec" aria-labelledby="formats-title">
          <SectionHead n={1} id="formats" title="Presentation formats" lede="The meeting invites original pediatric research for oral or e-poster presentation." />
          <div className="abs-pair">
            {g.formats.map((f, i) => {
              const Icon = FORMAT_ICONS[i];
              return (
                <article key={f.title} className="abs-card" data-fly={i ? 'right' : 'left'}>
                  <span className="abs-icon"><Icon size={22} aria-hidden="true" /></span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </article>
              );
            })}
          </div>
          <p className="abs-note" data-fly>{g.formatNote}</p>
        </section>

        <section id="deadline" className="abs-sec" aria-labelledby="deadline-title">
          <SectionHead n={2} id="deadline" title="Deadline and registration" />
          <p className="abs-deadline">{g.draft ? `Planned deadline: ${dated(g.deadline)}.` : `Submit online by ${g.deadline}. Late submissions will not be accepted.`}</p>
          <Rules items={g.deadlineAndRegistration} />
          <button type="button" className="abs-withdraw" onClick={() => jump('important-dates')}>View important dates and poster resources</button>
        </section>

        <section id="eligibility" className="abs-sec" aria-labelledby="eligibility-title">
          <SectionHead n={3} id="eligibility" title="Eligibility and requirements" />
          <Rules items={g.eligibility} />
        </section>

        <section id="structure" className="abs-sec" aria-labelledby="structure-title">
          <SectionHead n={4} id="structure" title="Abstract format and structure" />
          <div className="abs-limit" data-fly="zoom">
            <strong>{g.wordLimit}</strong>
            <div><b>words at most</b><p>{g.wordLimitNote}</p></div>
          </div>
          <p className="abs-subhead" data-fly>Use these six headings</p>
          <div className="abs-structure">
            {g.structure.map((s, i) => (
              <article key={s.heading} className="abs-card abs-step" data-fly style={{ '--d': i } as CSSProperties}>
                <span className="abs-step-n" aria-hidden="true">{i + 1}</span>
                <h3>{s.heading}</h3>
                <p>{s.text}</p>
              </article>
            ))}
          </div>
          <Rules items={g.formatRules} />
        </section>

        <section id="ethics" className="abs-sec" aria-labelledby="ethics-title">
          <SectionHead n={5} id="ethics" title="Ethics and consent" lede="Research with children carries extra safeguards. Each abstract declares the following." />
          <div className="abs-trio">
            {g.ethics.map((e, i) => {
              const Icon = ETHICS_ICONS[i];
              return (
                <article key={e.title} className="abs-card" data-fly style={{ '--d': i } as CSSProperties}>
                  <span className="abs-icon"><Icon size={22} aria-hidden="true" /></span>
                  <h3>{e.title}</h3>
                  <p>{e.text}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section id="categories" className="abs-sec" aria-labelledby="categories-title">
          <SectionHead n={6} id="categories" title="Abstract categories" lede={g.categoryNote} />
          <div className="abs-categories">
            {g.categories.map((c, i) => (
              <article key={c.code} className="abs-card abs-category" data-fly style={{ '--d': i } as CSSProperties}>
                <span className="abs-letter" aria-hidden="true">{c.code}</span>
                <h3><span className="visually-hidden">Category {c.code}: </span>{c.title}</h3>
                <p>{c.detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="e-poster" className="abs-sec" aria-labelledby="e-poster-title">
          <SectionHead n={7} id="e-poster" title="E-Poster Guidelines" lede="For authors selected to present an e-poster at the meeting." />
          <Rules items={g.posterRules} />
          <h3 className="abs-subhead">Presenting in Kovalam</h3>
          <Rules items={[
            `Register for the conference and confirm your attendance by ${g.presenterRegistration}. You must register before uploading your e-poster.`,
            'Attend your session in person. A judge will ask you to summarise your work and answer questions. Remote presentations are not available.',
            `If you cannot attend, send the replacement presenter’s name to the secretariat before ${g.presenterRegistration}. Only a listed co-author may present in your place, subject to committee approval.`,
          ]} />
          {/* The PDF calls itself a draft, so it goes once the guidelines are published. */}
          {g.draft && <a className="abs-withdraw" href="/ISPAE-2027-E-Poster-Guidelines.pdf" download>Download guidelines (PDF)</a>}
        </section>

        <section id="changes" className="abs-sec" aria-labelledby="changes-title">
          <SectionHead n={8} id="changes" title="Changes and withdrawals" />
          <p>To withdraw an abstract, notify the conference secretariat in writing. Include the abstract title and presenting author’s name.</p>
          <Rules items={g.changes} />
          <address className="abs-secretary">
            <strong>{CONTACTS.secretariat.title}</strong>
            {CONTACTS.secretariat.text}
            <ContactLines contact={CONTACTS.abstracts} />
            <PageLink className="abs-withdraw" href="/contact" onGo={() => onNavigate('secretariat')}>Conference contact details</PageLink>
          </address>
        </section>

        <section id="review" className="abs-sec" aria-labelledby="review-title">
          <SectionHead n={9} id="review" title="Review and decisions" />
          <Rules items={g.review} />
          <h3 className="abs-subhead">Blinded peer review criteria</h3>
          <ul className="abs-criteria">{g.criteria.map(item => <li key={item}>{item}</li>)}</ul>
          <table id="important-dates" className="abs-milestones">
            <caption>Abstract Submission Important Dates</caption>
            <tbody>
              <tr><th scope="row">Submissions open</th><td>{dated(g.opens)}</td></tr>
              <tr><th scope="row">Submission deadline</th><td>{dated(g.deadline)}</td></tr>
              <tr><th scope="row">Notification of selection by</th><td>{dated(g.selection)}</td></tr>
              <tr><th scope="row">Presenter registration deadline</th><td>{dated(g.presenterRegistration)}</td></tr>
            </tbody>
          </table>
        </section>

        <section className="abs-ready" aria-label="Abstract submission and poster resources">
          <div className="abs-ready-actions">
            <button type="button" className="gold-button" onClick={onSubmit} aria-describedby="submission-note">
              Submit Your Abstract <ArrowDown size={16} aria-hidden="true" />
            </button>
            {g.draft && <a className="abs-ghost" href="/ISPAE-2027-E-Poster-Guidelines.pdf" target="_blank" rel="noopener">
              E-Poster Guidelines <ArrowUpRight size={17} aria-hidden="true" /><span className="visually-hidden">PDF, opens in a new tab</span>
            </a>}
            <a className="abs-ghost" href="/ISPAE-2027-E-Poster.pptx" download><Download size={17} aria-hidden="true" />Sample Poster Template<span className="visually-hidden">PowerPoint</span></a>
          </div>
          <p id="submission-note">{open ? 'Save your tracking code after submitting to check your status.' : abstractPortalOpen() ? 'New submissions are currently closed.'
            : g.draft ? `Submissions are closed. The planned opening date is ${dated(g.opens)}. You can still download a draft to your device.`
              : `Submissions open on ${g.opens}. You can already download a draft to your device.`}</p>
        </section>
      </div>
    </div>
  );
}

const smooth = (): ScrollBehavior => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');

function SubmissionForm({ available, revision, onSaved }: {
  available: boolean;
  revision?: { entry: Submission; code: string };
  onSaved: (entry: Submission, code: string) => void;
}) {
  const entry = revision?.entry;
  const prefix = revision ? 'revision-' : '';
  const code = useRef(revision?.code);
  const emailAgain = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState(entry?.body ?? '');
  const [authorWarning, setAuthorWarning] = useState(authorError(entry?.authors ?? ''));
  const words = countWords(body);
  const { busy, error, unclear, run } = useRequest();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if ((event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'draft') {
      const text = [EVENT_2027.title, fields.get('title'), fields.get('authors'),
        fields.get('institution'),
        `Category: ${fields.get('category') || 'not chosen'}`,
        `Preferred presentation: ${fields.get('format')}`, body].join('\n\n');
      download('ISPAE-2027-abstract-draft.txt', text);
      return;
    }
    if (!available) return;
    const address = (name: string) => String(fields.get(name) ?? '').trim().toLowerCase();
    const again = emailAgain.current;
    if (again && address('email') !== address('email-again')) {
      again.setCustomValidity('The two email addresses are not the same. Check both.');
      again.reportValidity();
      return;
    }
    void run(async () => {
      const attachment = await readAttachment(fields.get('attachment') as File);
      code.current ??= crypto.randomUUID();
      const saved = await request<Submission>(revision ? 'revise' : 'submit', {
        code: code.current, version: entry?.version,
        title: fields.get('title'), authors: fields.get('authors'),
        institution: fields.get('institution'), category: fields.get('category'), preferred_format: fields.get('format'),
        reference: fields.get('reference'), email: fields.get('email'), body, declarations: fields.getAll('declarations'),
        ...attachment,
      });
      onSaved(saved, code.current);
    });
  }

  return (
    <form className="reg-form-card" onSubmit={submit} aria-busy={busy}>
      <h2 className="section-h2">{revision ? 'Revise abstract' : available ? 'Submit an abstract' : 'Prepare a draft'}</h2>
      {entry && <p className="review-note">Reviewer feedback · {entry.feedback}</p>}
      {available && (
        <p className="review-note"><strong>Do not write names, hospitals or anything else that could identify you or your team in the title or text.</strong> The
          reviewer is not shown the author and institution fields, but reads the title and text as you send them.
          {revision && ' Your revision goes straight to the reviewer.'}</p>
      )}
      <fieldset className="abstract-fields" disabled={busy}>
        {available && !entry && (
          <>
            <p className="abs-contact">You do not need to register before you submit. If your abstract is accepted, its presenter must be registered and paid by {dated(ABSTRACT_GUIDELINES.presenterRegistration)}.</p>
            <div className="desk-pair" onInput={() => emailAgain.current?.setCustomValidity('')}>
              <div className="form-field">
                <label htmlFor="email">Your email</label>
                <input id="email" name="email" type="email" maxLength={254} autoComplete="email" aria-describedby="email-note" required />
                <small id="email-note">We write to this address about the decision. It stays the contact for this abstract.</small>
              </div>
              <div className="form-field">
                <label htmlFor="email-again">Your email again</label>
                <input ref={emailAgain} id="email-again" name="email-again" type="email" maxLength={254} autoComplete="off" required />
              </div>
            </div>
            <div className="form-field">
              <label htmlFor="reference">Registration reference (optional)</label>
              <input id="reference" name="reference" maxLength={64} autoComplete="off" spellCheck={false} placeholder="ISPAE27-…" aria-describedby="reference-note" />
              <small id="reference-note">Leave this empty if you have not registered and paid. If you enter a reference, your email above must be the one used for that registration.</small>
            </div>
          </>
        )}
        {entry && <p className="abs-contact">Contact for this abstract: {entry.email}. It stays the same.</p>}
        <div className="form-field">
          <label htmlFor={prefix + 'title'}>Abstract title</label>
          <input id={prefix + 'title'} name="title" defaultValue={entry?.title} maxLength={300} required />
        </div>
        <div className="desk-pair">
          <div className="form-field">
            <label htmlFor={prefix + 'authors'}>Authors</label>
            <textarea rows={3} id={prefix + 'authors'} name="authors" defaultValue={entry?.authors} maxLength={1000} required={available}
              aria-describedby={prefix + 'authors-note'} aria-invalid={!!authorWarning}
              onChange={e => {
                const warning = authorError(e.currentTarget.value);
                e.currentTarget.setCustomValidity(warning);
                setAuthorWarning(warning);
              }} />
            <small id={prefix + 'authors-note'} aria-live="polite">{authorWarning || 'Enter one name per line, starting with the presenter. You may add up to five co-authors.'}</small>
          </div>
          <div className="form-field">
            <label htmlFor={prefix + 'institution'}>Institution and location</label>
            <input id={prefix + 'institution'} name="institution" defaultValue={entry?.institution} maxLength={500} required={available} />
          </div>
        </div>
        <div className="desk-pair">
          <div className="form-field">
            <label htmlFor={prefix + 'category'}>Category</label>
            <select id={prefix + 'category'} name="category" defaultValue={entry?.category ?? ''} required={available}>
              <option value="" disabled>Choose a category</option>
              {abstractCategories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor={prefix + 'format'}>Preferred presentation</label>
            <select id={prefix + 'format'} name="format" defaultValue={entry?.preferred_format || presentationFormats[0]}>
              {presentationFormats.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
        </div>
        <div className="form-field">
          <label htmlFor={prefix + 'abstract'}>Abstract text</label>
          <small id={prefix + 'headings'}>{ABSTRACT_GUIDELINES.structure.map(s => s.heading).join(', ')}. Do not include references.</small>
          <textarea id={prefix + 'abstract'} aria-describedby={prefix + 'headings'} rows={10} maxLength={20000} value={body} onChange={e => setBody(e.target.value)} required />
          <small aria-live="polite">
            {words} of {WORD_LIMIT} words{words > WORD_LIMIT ? `. Shorten by ${words - WORD_LIMIT} words before submitting.` : ''}
          </small>
        </div>
        {available && (
          <div className="form-field">
            <label htmlFor={prefix + 'attachment'}>Optional attachment · PDF or DOCX up to 2 MB</label>
            <small>Use single spacing and 11 pt Times New Roman. Place up to one captioned image and one captioned table at the end. Submit the e-poster separately if selected.</small>
            <input type="file" id={prefix + 'attachment'} name="attachment" accept=".pdf,.docx" />
            {entry?.format && <small>The original attachment will be kept unless you replace it.</small>}
          </div>
        )}
        {available && (
          <fieldset className="form-field abstract-declarations">
            <legend>Declarations</legend>
            {declarations.map(text => (
              <label key={text}><input type="checkbox" name="declarations" value={text} required /> {text}</label>
            ))}
          </fieldset>
        )}
        {error && <p role="alert">{error}</p>}
        {unclear && code.current && (
          <div className="review-note" role="status">
            <p>Your {revision ? 'revision' : 'abstract'} may have arrived. Save this private code, then use it under Check status to find out.</p>
            <code>{code.current}</code>
          </div>
        )}
        <div className="reg-success-actions">
          {available && (
            <button className="btn-lime" type="submit" disabled={words > WORD_LIMIT || !!authorWarning}>
              <Send size={16} />{busy ? 'Sending…' : revision ? 'Submit revision' : 'Submit abstract'}
            </button>
          )}
          <button className="btn-outline" value="draft" type="submit" formNoValidate>
            <Download size={17} />Download draft
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function PresenterCredentials({ busy, email }: { busy: boolean; email?: string }) {
  return (
    <div className="desk-pair">
      <div className="form-field">
        <label htmlFor="presenter-reference">Your registration reference</label>
        <input id="presenter-reference" name="reference" maxLength={64} autoComplete="off" spellCheck={false} placeholder="ISPAE27-…" required disabled={busy} />
      </div>
      <div className="form-field">
        <label htmlFor="presenter-email">Your registered email</label>
        <input id="presenter-email" name="email" type="email" maxLength={254} autoComplete="off" required disabled={busy} readOnly={email !== undefined} defaultValue={email} />
      </div>
    </div>
  );
}

export function PresenterConfirmationPage() {
  const [invite] = useState(() => window.location.hash.slice(1));
  const [confirmed, setConfirmed] = useState(false);
  const { busy, error, run } = useRequest();
  const valid = /^[A-Za-z0-9_-]{32}$/.test(invite);

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run(async () => {
      await request('presenter-confirm', { invite, reference: fields.get('reference'), email: fields.get('email') });
      window.history.replaceState(window.history.state, '', window.location.pathname);
      setConfirmed(true);
    });
  }

  return (
    <section className="tana-shell tana-section">
      <div className="reg-form-card">
        <h1 className="section-h2">Confirm your presenter registration</h1>
        {!abstractPortalOpen() ? <p>The abstract service is currently closed.</p>
          : confirmed ? <p role="status">Your registration is linked to the abstract. The submitting author can check its presenter status.</p>
            : !valid ? <p role="alert">Open the full confirmation link from the submitting author.</p>
              : <form onSubmit={confirm} aria-busy={busy}>
                <p>Use this form if you are the author who will present and your registration is paid. Enter your own registration details. The submitting author can see the presenter status.</p>
                <PresenterCredentials busy={busy} />
                <button className="btn-lime" disabled={busy}>{busy ? 'Saving…' : 'Confirm my registration'}</button>
              </form>}
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}

/** For an accepted abstract: payment status and ways to confirm who will present. */
function Presenter({ entry, code, onChange }: { entry: Submission; code: string; onChange: (entry: Submission) => void }) {
  const [notice, setNotice] = useState('');
  const [issued, setIssued] = useState<{ link: string; version: number }>();
  const { busy, error, run } = useRequest();
  const date = dated(indianDate(presentBy(entry.present_by)));
  const over = presenterDateOver(entry.present_by);
  const link = issued?.version === entry.version ? issued.link : '';

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run(async () => {
      setNotice('');
      try {
        onChange(await request<Submission>('presenter', {
          code, version: entry.version, reference: fields.get('reference'), email: fields.get('email'),
        }));
      } catch (problem) {
        // Show what the abstract has become.
        if (problem instanceof OutOfDate) onChange(await request<Submission>('status', { code }).catch(() => entry));
        throw problem;
      }
      setIssued(undefined);
      setNotice('Presenter confirmed.');
    });
  }

  function makeLink() {
    void run(async () => {
      setNotice('');
      try {
        const result = await request<{ invite: string }>('presenter-invite', { code, version: entry.version });
        setIssued({ link: new URL('/abstracts/presenter#' + result.invite, window.location.origin).href, version: entry.version });
      } catch (problem) {
        if (problem instanceof OutOfDate) onChange(await request<Submission>('status', { code }).catch(() => entry));
        throw problem;
      }
    });
  }

  return (
    <section className="abs-presenter" aria-labelledby="presenter-title">
      <h3 id="presenter-title">Presenter</h3>
      <span className="pill-badge">{entry.presenter_status}</span>
      <p>
        {entry.presenter_status === 'Paid' ? 'The presenter is registered and paid by the deadline.'
          : entry.presenter_status === 'Paid after deadline' ? `The presenter paid after the ${date} deadline. Please write to the secretariat for review.`
          : over ? `The presenter had to be registered and paid by ${date}. That date has passed, so please write to the secretariat.`
            : `To present this abstract, the presenter must be registered and paid by ${date}. The presenter can be you or a co-author. Once their payment is confirmed, confirm them here. Someone who has not paid is not registered yet.`}
      </p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!over && <>
        <details key={entry.version}>
          <summary>I will present</summary>
          <form onSubmit={confirm} aria-busy={busy}>
            <p className="abs-contact">Confirm your own registration if you registered with the email on this submission. If you registered with another email, use the confirmation link below.</p>
            <PresenterCredentials busy={busy} email={entry.email} />
            <button className="btn-lime" disabled={busy}>{busy ? 'Saving…' : 'Confirm my registration'}</button>
          </form>
        </details>
        <details>
          <summary>Use a presenter confirmation link</summary>
          <p className="abs-contact">Use the link yourself if you registered with another email, or share it privately with a co-author who will present. The presenter enters their own registration details.</p>
          <button type="button" className="btn-outline" disabled={busy} onClick={makeLink}>
            {link ? 'Replace confirmation link' : 'Create confirmation link'}
          </button>
          {link && <div className="form-field">
            <label htmlFor="presenter-link">Presenter confirmation link</label>
            <input id="presenter-link" readOnly value={link} onFocus={e => e.currentTarget.select()} />
          </div>}
        </details>
      </>}
    </section>
  );
}

function Tracking({ onRevise }: { onRevise: (entry: Submission, code: string) => void }) {
  const [code, setCode] = useState('');
  const [entry, setEntry] = useState<Submission>();
  const latestCode = useRef('');
  const { busy, error, run } = useRequest();
  return (
    <div className="reg-form-card">
      <h2 className="section-h2">Check submission status</h2>
      {delegateDashboardOpen() && <p className="abs-contact">Registered with the same email? You can also see the status on <a className="abs-withdraw" href="/my-conference">My Conference</a>, without the code.</p>}
      <form onSubmit={e => {
        e.preventDefault();
        setEntry(undefined);
        void run(async () => setEntry(await request<Submission>('status', { code: code.trim() })));
      }}>
        <div className="form-field">
          <label htmlFor="tracking">Private tracking code</label>
          <input id="tracking" autoComplete="off" required disabled={busy} value={code}
            onChange={e => { setCode(e.target.value); latestCode.current = e.target.value; setEntry(undefined); }} />
        </div>
        <button className="btn-lime" disabled={busy}>{busy ? 'Checking…' : 'Check status'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {entry && (
        <div className="review-note" role="status">
          <span className="pill-badge">#{entry.id} · {entry.status}</span>
          <h3>{entry.title}</h3>
          <p>{entry.authors}</p>
          {entry.feedback && <p>Reviewer feedback · {entry.feedback}</p>}
          {entry.status === 'Rejected' && <p>This decision is final. The abstract cannot be revised.</p>}
          {entry.status === 'Withdrawn' && <p>The conference has withdrawn this abstract. It will not be presented. If you did not expect this, write to the secretariat.</p>}
          {entry.status === 'Returned' && (
            <button className="btn-lime" onClick={() => onRevise(entry, code.trim())}>Revise abstract</button>
          )}
        </div>
      )}
      {/* An answer that arrives after the code was changed belongs to another abstract, so it is not shown. */}
      {entry && isAccepted(entry.status) && (
        <Presenter entry={entry} code={code.trim()} onChange={next => { if (latestCode.current === code) setEntry(next); }} />
      )}
    </div>
  );
}

export function AbstractsPage({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const [service, setService] = useState<{ available: boolean; submissions: boolean; window?: SubmissionWindow; preview: boolean }>();
  const [tab, setTab] = useState<Tab>('Submit abstract');
  const [revision, setRevision] = useState<{ entry: Submission; code: string }>();
  const [receipt, setReceipt] = useState<{ entry: Submission; code: string }>();
  const portal = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!abstractPortalOpen()) return;
    const controller = new AbortController();
    fetch('/api/abstracts', { signal: controller.signal })
      .then(response => response.json())
      .then(data => setService({ available: !!data.available, submissions: !!data.submissions, window: data.window, preview: !!data.preview }))
      .catch(() => {
        if (!controller.signal.aborted) setService({ available: false, submissions: false, preview: false });
      });
    return () => controller.abort();
  }, []);

  function saved(entry: Submission, code: string) {
    setReceipt({ entry, code });
    setRevision(undefined);
    setTab('Submit abstract');
    portal.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  const root = useRef<HTMLDivElement>(null);
  useFlyIn(root, `${service?.available}-${tab}`);

  const toPortal = (next?: Tab) => {
    if (next) setTab(next);
    portal.current?.focus({ preventScroll: true });
    portal.current?.scrollIntoView({ block: 'start', behavior: smooth() });
  };

  if (!abstractPortalOpen()) {
    return (
      <div ref={root} className="abs-page">
        <section className="subpage-hero tana-shell">
          <div className="subpage-hero-grid">
            <PageMascot pose="laptop" />
            <h1>Abstract Guidelines</h1>
            <p role="status">{ABSTRACT_GUIDELINES.draft
              ? 'Submissions are currently closed. The dates and requirements on this page are provisional until the Scientific Committee confirms them.'
              : `Submissions open on ${ABSTRACT_GUIDELINES.opens} and close on ${ABSTRACT_GUIDELINES.deadline}.`}</p>
            <button type="button" className="btn-outline" style={{ marginTop: 18 }}
              onClick={() => document.getElementById('categories')?.scrollIntoView({ behavior: smooth() })}>
              View abstract categories <ArrowDown size={16} />
            </button>
          </div>
          <div className="subpage-banner-media">
            <img src="/images/generated/spotlight-3.jpg" alt="Clinicians reviewing research findings" />
          </div>
        </section>
        <DraftNotice>Draft guidelines for planning only. The Scientific Committee will confirm the requirements before submissions open.</DraftNotice>
        <AbstractGuidelines open={false} onSubmit={() => toPortal('Submit abstract')} onNavigate={onNavigate} />
        <section ref={portal} tabIndex={-1} id="abstract-portal" className="abstract-portal tana-shell" aria-label="Abstract draft">
          <SubmissionForm available={false} onSaved={saved} />
        </section>
      </div>
    );
  }

  const g = ABSTRACT_GUIDELINES;

  return (
    <div ref={root} className="abs-page">
      <header className="abs-hero">
        <div className="tana-shell" data-fly="zoom">
          <p className="abs-hero-script">Abstract submission</p>
          <h1>Abstract guidelines</h1>
          <p className="abs-hero-sub">Original research in pediatric and adolescent endocrinology and diabetes, for the {EVENT_2027.title}.</p>
          {service?.preview && <p className="abs-hero-sub">Local test environment. Use sample information only.</p>}
          <div className="abs-hero-actions">
            {service?.available ? (
              <>
                {service.submissions && (
                  <button type="button" className="gold-button" onClick={() => toPortal('Submit abstract')}>Submit abstract <ArrowDown size={16} aria-hidden="true" /></button>
                )}
                <button type="button" className="glass-button" onClick={() => toPortal('Check status')}>Check status</button>
              </>
            ) : VITE_ABSTRACT_PORTAL_URL ? (
              <a href={VITE_ABSTRACT_PORTAL_URL} className="gold-button">Submit or check an abstract <ArrowUpRight size={16} aria-hidden="true" /></a>
            ) : (
              <button type="button" className="gold-button" onClick={() => toPortal()}>{service ? 'Prepare a draft' : 'Go to submission'} <ArrowDown size={16} aria-hidden="true" /></button>
            )}
            {VITE_ABSTRACT_REVIEW_URL && (
              <a href={VITE_ABSTRACT_REVIEW_URL} className="glass-button">Reviewer sign-in <ArrowUpRight size={16} aria-hidden="true" /></a>
            )}
          </div>
        </div>
        <Kasavu className="abs-hero-border" />
      </header>

      <dl className="abs-dates tana-shell">
        <div data-fly style={{ '--d': 0 } as CSSProperties}>
          <dt><CalendarClock size={22} aria-hidden="true" />Submission deadline</dt>
          <dd>{dated(g.deadline || 'To be announced')}</dd>
        </div>
        <div data-fly style={{ '--d': 1 } as CSSProperties}>
          <dt><CalendarDays size={22} aria-hidden="true" />Meeting</dt>
          <dd>{EVENT_2027.mainDates}<small>{EVENT_2027.mainVenue}</small></dd>
        </div>
        <div data-fly style={{ '--d': 2 } as CSSProperties}>
          <dt><FileText size={22} aria-hidden="true" />Scientific presentations</dt>
          <dd>Oral and e-poster<small>During the meeting</small></dd>
        </div>
      </dl>

      <DraftNotice>These guidelines are a draft and will be confirmed by the Scientific Committee.</DraftNotice>

      <AbstractGuidelines open={!!service?.submissions} onSubmit={() => toPortal('Submit abstract')} onNavigate={onNavigate} />

      <section ref={portal} tabIndex={-1} id="abstract-portal" className="tana-section abstract-portal tana-shell" aria-labelledby="portal-title">
        <header className="abs-head abs-portal-head" data-fly="left">
          <span className="abs-num" aria-hidden="true">{String(SECTIONS.length + 1).padStart(2, '0')}</span>
          <div>
            <h2 id="portal-title">Submit your abstract</h2>
            <p>Keep the private tracking code shown after submitting. It is how you check decisions and feedback, and confirm the presenter.</p>
          </div>
        </header>
        {service?.available && (
          <div className="segmented-pills" role="group" aria-label="Abstract services">
            {tabs.map(label => (
              <button key={label} aria-pressed={tab === label} className={`seg-pill ${tab === label ? 'is-active' : ''}`}
                onClick={() => setTab(label)}>{label}</button>
            ))}
          </div>
        )}
        {service && <div hidden={tab !== 'Submit abstract'} className="selection-content">
          {receipt ? (
            <div className="reg-form-card delivered" role="status">
              <span className="pill-badge">#{receipt.entry.id} · {receipt.entry.status}</span>
              <h2 className="section-h2">Abstract received</h2>
              <p>{receipt.entry.title}</p>
              <p>Save this private tracking code before leaving. Anyone with it can access your submission.</p>
              <code>{receipt.code}</code>
              <div className="reg-success-actions">
                <button className="btn-lime" onClick={() => download('ISPAE-2027-tracking.txt',
                  [EVENT_2027.title, receipt.entry.title, '#' + receipt.entry.id, receipt.code].join('\n'))}>
                  <Download size={16} />Save tracking code
                </button>
                <button className="btn-outline" onClick={() => setReceipt(undefined)}>Start another abstract</button>
              </div>
            </div>
          ) : service.available && !service.submissions ? (
            <div className="reg-form-card" role="status">
              <h2 className="section-h2">{dated(closedMessage(service.window ?? 'open').replace(/\.$/, ''))}</h2>
              <p>{service.window === 'early' && !g.draft ? `You do not need to register before you submit. If your abstract is accepted, its presenter must be registered and paid by ${g.presenterRegistration}.` : g.draft ? 'Submission dates and eligibility requirements are pending Scientific Committee approval. Check this page for updates.' : 'If you have already submitted, choose Check status to see the decision or send a revision.'}</p>
            </div>
          ) : (
            <SubmissionForm available={service.available} onSaved={saved} />
          )}
        </div>}
        {tab === 'Check status' && (
          <div className="selection-content">
            {revision ? (
              <>
                <button className="btn-outline" onClick={() => setRevision(undefined)}>Cancel revision</button>
                <SubmissionForm revision={revision} available onSaved={saved} />
              </>
            ) : (
              <Tracking onRevise={(entry, code) => setRevision({ entry, code })} />
            )}
          </div>
        )}
        {tab === 'Reviewer sign-in' && <ReviewQueue />}
      </section>
    </div>
  );
}
