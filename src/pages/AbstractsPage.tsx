import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Download, Send } from 'lucide-react';
import { EVENT_2027 } from '../data/conference';
import { abstractsOpen, type Submission } from '../data/abstracts';
import { download, readAttachment, request, useRequest } from '../abstractClient';
import { ReviewQueue } from '../components/ReviewQueue';

const { VITE_ABSTRACT_PORTAL_URL, VITE_ABSTRACT_REVIEW_URL } = import.meta.env;
const tabs = ['Submit abstract', 'Check status', 'Reviewer sign-in'] as const;
type Tab = typeof tabs[number];

function SubmissionForm({ available, revision, onSaved }: {
  available: boolean;
  revision?: { entry: Submission; code: string };
  onSaved: (entry: Submission, code: string) => void;
}) {
  const entry = revision?.entry;
  const prefix = revision ? 'revision-' : '';
  const code = useRef(revision?.code);
  const [body, setBody] = useState(entry?.body ?? '');
  const { busy, error, run } = useRequest();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if ((event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'draft') {
      const text = [EVENT_2027.title, fields.get('title'), fields.get('authors'),
        fields.get('institution'), fields.get('email'), body].join('\n\n');
      download('ISPAE-2027-abstract-draft.txt', text);
      return;
    }
    if (!available) return;
    void run(async () => {
      const attachment = await readAttachment(fields.get('attachment') as File);
      code.current ??= crypto.randomUUID();
      const saved = await request<Submission>(revision ? 'revise' : 'submit', {
        code: code.current, version: entry?.version,
        title: fields.get('title'), authors: fields.get('authors'),
        institution: fields.get('institution'), email: fields.get('email'), body, ...attachment,
      });
      onSaved(saved, code.current);
    });
  }

  return (
    <form className="reg-form-card" onSubmit={submit} aria-busy={busy}>
      <h2 className="section-h2">{revision ? 'Revise abstract' : available ? 'Submit an abstract' : 'Prepare a draft'}</h2>
      {entry && <p className="review-note">Reviewer feedback · {entry.feedback}</p>}
      <fieldset className="abstract-fields" disabled={busy}>
        <div className="form-field">
          <label htmlFor={prefix + 'title'}>Abstract title</label>
          <input id={prefix + 'title'} name="title" defaultValue={entry?.title} maxLength={300} required />
        </div>
        <div className="form-grid-3">
          <div className="form-field">
            <label htmlFor={prefix + 'authors'}>Authors</label>
            <input id={prefix + 'authors'} name="authors" defaultValue={entry?.authors} maxLength={1000} required={available} />
          </div>
          <div className="form-field">
            <label htmlFor={prefix + 'institution'}>Institution</label>
            <input id={prefix + 'institution'} name="institution" defaultValue={entry?.institution} maxLength={500} required={available} />
          </div>
          <div className="form-field">
            <label htmlFor={prefix + 'email'}>Corresponding author’s email</label>
            <input id={prefix + 'email'} name="email" type="email" defaultValue={entry?.email} maxLength={254} required={available} />
          </div>
        </div>
        <div className="form-field">
          <label htmlFor={prefix + 'abstract'}>Abstract text</label>
          <textarea id={prefix + 'abstract'} rows={8} maxLength={20000} value={body} onChange={e => setBody(e.target.value)} required />
          <small>{body.match(/\S+/g)?.length ?? 0} words</small>
        </div>
        {available && (
          <div className="form-field">
            <label htmlFor={prefix + 'attachment'}>Optional attachment · PDF or DOCX up to 2 MB</label>
            <input type="file" id={prefix + 'attachment'} name="attachment" accept=".pdf,.docx" />
            {entry?.format && <small>The original attachment will be kept unless you replace it.</small>}
          </div>
        )}
        {error && (
          <div role="alert">
            <p>{error}</p>
            {code.current && (
              <p>If the connection was interrupted, use this private code to check whether your submission arrived.
                <code>{code.current}</code>
              </p>
            )}
          </div>
        )}
        <div className="reg-success-actions">
          {available && (
            <button className="btn-lime" type="submit">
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

function Tracking({ onRevise }: { onRevise: (entry: Submission, code: string) => void }) {
  const [code, setCode] = useState('');
  const [entry, setEntry] = useState<Submission>();
  const { busy, error, run } = useRequest();
  return (
    <div className="reg-form-card">
      <h2 className="section-h2">Check submission status</h2>
      <form onSubmit={e => {
        e.preventDefault();
        setEntry(undefined);
        void run(async () => setEntry(await request<Submission>('status', { code: code.trim() })));
      }}>
        <div className="form-field">
          <label htmlFor="tracking">Private tracking code</label>
          <input id="tracking" autoComplete="off" required disabled={busy} value={code}
            onChange={e => { setCode(e.target.value); setEntry(undefined); }} />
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
          {entry.status === 'Revision requested' && (
            <button className="btn-lime" onClick={() => onRevise(entry, code.trim())}>Revise abstract</button>
          )}
        </div>
      )}
    </div>
  );
}

export function AbstractsPage() {
  const [service, setService] = useState<{ available: boolean; preview: boolean }>();
  const [tab, setTab] = useState<Tab>('Submit abstract');
  const [revision, setRevision] = useState<{ entry: Submission; code: string }>();
  const [receipt, setReceipt] = useState<{ entry: Submission; code: string }>();
  const portal = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!abstractsOpen) return;
    const controller = new AbortController();
    fetch('/api/abstracts', { signal: controller.signal })
      .then(response => response.json())
      .then(data => setService({ available: !!data.available, preview: !!data.preview }))
      .catch(() => {
        if (!controller.signal.aborted) setService({ available: false, preview: false });
      });
    return () => controller.abort();
  }, []);

  function saved(entry: Submission, code: string) {
    setReceipt({ entry, code });
    setRevision(undefined);
    setTab('Submit abstract');
    portal.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  // Closed (P0.1b): status only. The open-state portal below is kept for P3.
  if (!abstractsOpen) {
    return (
      <div className="tana-shell">
        <section className="subpage-hero">
          <div className="subpage-hero-grid">
            <h1>Abstracts</h1>
            <p role="status">Abstract submission will open when the scientific committee publishes the guidelines and dates. Details will be published here.</p>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <h1>Abstracts</h1>
          {service?.preview && <p>Local test environment · Use sample information only.</p>}
          {service?.available ? (
            <p>Submit your research and keep the private tracking code to check decisions and reviewer feedback.</p>
          ) : VITE_ABSTRACT_PORTAL_URL ? (
            <a href={VITE_ABSTRACT_PORTAL_URL} className="btn-lime">Submit or check an abstract <ArrowUpRight size={16} /></a>
          ) : (
            <p>{service ? 'Online submissions are unavailable. You can still download a draft.' : 'Checking submission availability…'}</p>
          )}
          {VITE_ABSTRACT_REVIEW_URL && (
            <a href={VITE_ABSTRACT_REVIEW_URL} className="btn-outline">Reviewer sign-in <ArrowUpRight size={16} /></a>
          )}
        </div>
      </section>
      <section ref={portal} className="tana-section abstract-portal">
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
            <div className="reg-form-card" role="status">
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
          ) : (
            <SubmissionForm available={!!service?.available} onSaved={saved} />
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
