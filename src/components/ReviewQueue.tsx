import { useEffect, useState, type FormEvent } from 'react';
import { startAuthentication, startRegistration, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';
import { Download, RefreshCw } from 'lucide-react';
import { decisions, type Submission } from '../data/abstracts';
import { download, request, useRequest } from '../abstractClient';

function exportList(rows: Submission[]) {
  const cells = rows.map(entry => [
    entry.id, entry.title, entry.authors, entry.institution, entry.email, entry.status, entry.updated_at,
  ].map(value => {
    const text = String(value).replace(/"/g, '""');
    const prefix = /^\s*[=+@-]/.test(text) ? "'" : '';
    return '"' + prefix + text + '"';
  }).join(','));
  download('ISPAE-abstracts.csv', '\uFEFFID,Title,Authors,Institution,Email,Status,Updated\r\n' + cells.join('\r\n'));
}

export function ReviewQueue() {
  const [enroll, setEnroll] = useState(false);
  const [checking, setChecking] = useState(true);
  const [expires, setExpires] = useState<string | null>(null);
  const [entries, setEntries] = useState<Submission[]>();
  const [selected, setSelected] = useState<number>();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useRequest();
  const entry = entries?.find(item => item.id === selected);

  function clearSession() {
    setExpires(null);
    setEntries(undefined);
    setSelected(undefined);
    setQuery('');
    setFilter('All');
    setNotice('');
  }

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const session = await request<{ expires: string | null }>('session');
        if (active && session.expires) {
          setExpires(session.expires);
          const list = await request<Submission[]>('list');
          if (active) setEntries(list);
        }
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setChecking(false);
      }
    }
    void restore();
    window.addEventListener('review-session-ended', clearSession);
    return () => {
      active = false;
      window.removeEventListener('review-session-ended', clearSession);
    };
  }, []);

  useEffect(() => {
    if (!expires) return;
    const timeout = window.setTimeout(clearSession, Math.max(0, Date.parse(expires) - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [expires]);

  async function loadQueue() {
    const list = await request<Submission[]>('list');
    setEntries(list);
    setNotice('');
  }

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const invite = new FormData(form).get('invite');
    void run(async () => {
      const response = enroll
        ? await startRegistration({ optionsJSON: await request<PublicKeyCredentialCreationOptionsJSON>('begin', { invite }) })
        : await startAuthentication({ optionsJSON: await request<PublicKeyCredentialRequestOptionsJSON>('begin') });
      form.reset();
      await request('finish', { response });
      setEnroll(false);
      const session = await request<{ expires: string | null }>('session');
      if (!session.expires) throw new Error('Enable cookies to sign in.');
      setExpires(session.expires);
      await loadQueue();
    });
  }

  if (checking) return <p role="status">Checking reviewer session…</p>;
  if (!entries || !expires) {
    const local = window.location.hostname === '127.0.0.1';
    return (
      <form className="reg-form-card selection-content" onSubmit={signIn}>
        <h2 className="section-h2">{enroll ? 'Set up your passkey' : 'Reviewer sign-in'}</h2>
        {local ? (
          <a className="btn-outline" href={window.location.origin.replace('127.0.0.1', 'localhost') + '/abstracts'}>
            Open localhost for reviewer passkeys
          </a>
        ) : !window.PublicKeyCredential || !window.isSecureContext ? (
          <p>Open the conference site over HTTPS in a browser that supports passkeys.</p>
        ) : (
          <>
            {enroll ? (
              <div className="form-field">
                <label htmlFor="invite">One-time invitation from the organiser</label>
                <input id="invite" name="invite" type="password" required autoComplete="one-time-code" disabled={busy} />
              </div>
            ) : <p>Use your device’s passkey to open the review queue for 30 minutes.</p>}
            {error && <p role="alert">{error}</p>}
            <div className="reg-success-actions">
              <button className="btn-lime" disabled={busy}>
                {busy ? 'Verifying…' : enroll ? 'Create passkey' : 'Sign in with passkey'}
              </button>
              <button type="button" className="btn-outline" disabled={busy} onClick={() => setEnroll(!enroll)}>
                {enroll ? 'Back to sign-in' : 'Use invitation'}
              </button>
            </div>
          </>
        )}
      </form>
    );
  }

  function decide(event: FormEvent<HTMLFormElement>, current: Submission) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run(async () => {
      const updated = await request<Submission>('decide', {
        id: current.id, version: current.version, decision: fields.get('decision'), feedback: fields.get('feedback'),
      });
      setEntries(list => list?.map(item => item.id === updated.id ? updated : item));
      setSelected(undefined);
      setNotice(`Decision saved for #${updated.id} · ${updated.status}`);
    });
  }

  function getDocument(current: Submission) {
    void run(async () => {
      const data = await request<{ document: string }>('download', {
        id: current.id, version: current.version,
      });
      const bytes = Uint8Array.from(atob(data.document), char => char.charCodeAt(0));
      download(`ISPAE-${current.id}.${current.format}`, bytes);
    });
  }

  const visible = entries.filter(item =>
    (filter === 'All' || filter === item.status) &&
    [item.title, item.authors, item.institution, String(item.id)].some(value =>
      value.toLowerCase().includes(query.trim().toLowerCase())),
  );

  return (
    <div className="reg-form-card selection-content">
      <div className="filter-bar">
        <h2>Review abstracts</h2>
        <div className="reg-success-actions">
          <button className="btn-outline" disabled={busy} onClick={() => void run(loadQueue)}><RefreshCw size={16} />Refresh</button>
          <button className="btn-outline" disabled={busy} onClick={() => void run(async () => {
            await request('logout');
            clearSession();
          })}>Sign out</button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {entry ? (
        <article key={entry.version} className="selection-content">
          <button className="btn-outline" disabled={busy} onClick={() => setSelected(undefined)}>Back to queue</button>
          <div className="review-note">
            <span className="pill-badge">#{entry.id} · {entry.status}</span>
            <h3>{entry.title}</h3>
            <p>{entry.authors} · {entry.institution}</p>
            <p>{entry.email}</p>
            <p>{entry.body}</p>
            {entry.feedback && <p>Feedback · {entry.feedback}</p>}
            {entry.format && (
              <button className="btn-outline" disabled={busy} onClick={() => getDocument(entry)}>
                <Download size={16} />Download {entry.format.toUpperCase()}
              </button>
            )}
          </div>
          {entry.status === 'Submitted' && (
            <form onSubmit={event => decide(event, entry)}>
              <div className="form-field">
                <label htmlFor="decision">Decision</label>
                <select id="decision" name="decision" required defaultValue="">
                  <option value="" disabled>Choose a decision</option>
                  {decisions.map(value => <option key={value}>{value}</option>)}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="feedback">Feedback for the author · Required for revisions</label>
                <textarea rows={4} id="feedback" name="feedback" maxLength={3000} />
              </div>
              <button className="btn-lime" disabled={busy}>{busy ? 'Saving…' : 'Save decision'}</button>
            </form>
          )}
        </article>
      ) : (
        <>
          <div className="filter-bar">
            <div className="form-field">
              <input aria-label="Search abstracts" type="search" placeholder="Title, author, institution or ID"
                value={query} onChange={event => setQuery(event.target.value)} />
            </div>
            <div className="form-field">
              <select aria-label="Filter by decision" value={filter} onChange={event => setFilter(event.target.value)}>
                {['All', 'Submitted', ...decisions].map(value => <option key={value}>{value}</option>)}
              </select>
            </div>
            <button className="btn-outline" disabled={!visible.length} onClick={() => exportList(visible)}>
              <Download size={16} />Export CSV
            </button>
          </div>
          <div className="session-list">
            {!visible.length && <p>{entries.length ? 'No matching abstracts.' : 'No submissions yet.'}</p>}
            {visible.map(item => (
              <button className="session-row" key={item.id} onClick={() => { setSelected(item.id); setNotice(''); }}>
                <span className="session-time">#{item.id} · {item.status}</span>
                <span><strong>{item.title}</strong><br />{item.authors}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
