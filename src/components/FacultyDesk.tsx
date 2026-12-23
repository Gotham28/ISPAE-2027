import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { needsRemarks, type Decision, type FacultyAbstract, type FacultyRow } from '../data/abstracts';
import { draftsOf, focusHere, OutOfDate, request, shortDate, showOpened, useRequest } from '../abstractClient';

const choices: { decision: Decision; label: string; confirm: string }[] = [
  { decision: 'Accepted (oral)', label: 'Accept for oral', confirm: 'Accept this abstract for oral presentation?' },
  { decision: 'Accepted (e-poster)', label: 'Accept for e-poster', confirm: 'Accept this abstract for e-poster presentation?' },
  { decision: 'Returned', label: 'Return with remarks', confirm: 'Return this abstract to the author with your remarks?' },
  { decision: 'Rejected', label: 'Reject', confirm: 'Reject this abstract? This is final for the author, who will see your remarks and cannot send a revision.' },
];

export function FacultyDesk({ me }: { me: number }) {
  const [rows, setRows] = useState<FacultyRow[]>();
  const [entry, setEntry] = useState<FacultyAbstract>();
  const drafts = draftsOf(me);
  const [, redraw] = useState(0);
  const key = (row: FacultyRow, name: 'remarks' | 'reason') => `${row.id} ${row.version} ${name}`;
  const typed = (row: FacultyRow, name: 'remarks' | 'reason') => drafts.get(key(row, name)) ?? '';
  function type(row: FacultyRow, name: 'remarks' | 'reason', text: string) {
    if (text) drafts.set(key(row, name), text);
    else drafts.delete(key(row, name));
    redraw(count => count + 1);
  }
  const [pending, setPending] = useState<Decision | 'Cannot review'>();
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useRequest();
  const listHeading = useRef<HTMLHeadingElement>(null);
  const decisionHeading = useRef<HTMLHeadingElement>(null);
  const wasOpen = useRef(false);

  async function load() {
    setRows(await request<FacultyRow[]>('list'));
  }
  useEffect(() => {
    void run(load);
    // Only once, when the desk opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back in the list, the keyboard starts at its heading.
  useEffect(() => {
    if (wasOpen.current && !entry) listHeading.current?.focus();
    wasOpen.current = Boolean(entry);
  }, [entry]);

  function show(id: number) {
    void run(async () => {
      setNotice('');
      const found = await request<FacultyAbstract>('open', { id });
      setPending(undefined);
      setEntry(found);
    });
  }

  function save(current: FacultyAbstract, decision: Decision | 'Cannot review') {
    void run(async () => {
      const target = { id: current.id, version: current.version };
      try {
        if (decision === 'Cannot review') await request('hand-back', { ...target, reason: typed(current, 'reason') });
        else await request('decide', { ...target, decision, feedback: typed(current, 'remarks') });
      } catch (problem) {
        // Show what it has become, or the list if it has gone to someone else.
        if (problem instanceof OutOfDate) {
          await load();
          setPending(undefined);
          setEntry(await request<FacultyAbstract>('open', { id: current.id }).catch(() => undefined));
        }
        throw problem;
      }
      drafts.delete(key(current, 'remarks'));
      drafts.delete(key(current, 'reason'));
      setEntry(undefined);
      setNotice(decision === 'Cannot review'
        ? `#${current.id} has gone back to the coordinators.` : `Decision saved for #${current.id} · ${decision}`);
      await load();
    });
  }

  if (entry) {
    const choice = choices.find(item => item.decision === pending);
    const remarks = typed(entry, 'remarks');
    const button = ({ decision, label }: typeof choices[number]) => (
      <button key={decision} className={needsRemarks(decision) ? 'btn-outline' : 'btn-lime'}
        disabled={busy || (needsRemarks(decision) && !remarks.trim())} onClick={() => setPending(decision)}>
        {label}
      </button>
    );
    return (
      <article className="desk-entry" key={entry.version} ref={showOpened} tabIndex={-1}>
        <button className="btn-outline" disabled={busy} onClick={() => setEntry(undefined)}>Back to my abstracts</button>
        <span className="pill-badge">#{entry.id} · {entry.status}</span>
        <h3>{entry.title}</h3>
        <dl className="desk-facts">
          <div><dt>Category</dt><dd>{entry.category || 'Not given'}</dd></div>
          <div><dt>Author prefers</dt><dd>{entry.preferred_format || 'Not given'}</dd></div>
        </dl>
        <p className="desk-text">{entry.body}</p>
        {entry.feedback && <div className="review-note"><strong>Latest remarks to the author</strong><p>{entry.feedback}</p></div>}
        {error && <p role="alert">{error}</p>}
        {entry.status === 'With faculty' && (
          <section aria-label="Your decision">
            <h4 ref={decisionHeading} tabIndex={-1}>Your decision</h4>
            <div className="form-field">
              <label htmlFor="remarks">Remarks for the author · Required when returning or rejecting</label>
              <textarea id="remarks" rows={5} maxLength={3000} disabled={busy} value={remarks} onChange={e => type(entry, 'remarks', e.target.value)} />
            </div>
            {!pending && (
              <>
                <div className="reg-success-actions">
                  {choices.filter(item => item.decision !== 'Rejected').map(button)}
                  <button className="btn-outline" disabled={busy} onClick={() => setPending('Cannot review')}>Cannot review</button>
                </div>
                <div className="desk-reject">
                  <p>Not suitable for the meeting, even after changes?</p>
                  {choices.filter(item => item.decision === 'Rejected').map(button)}
                </div>
              </>
            )}
            {pending && (
              <div className="review-note" role="group" aria-label="Confirm" key={pending} ref={focusHere} tabIndex={-1}>
                <p>{choice?.confirm ?? 'Hand this abstract back to the coordinators? You will no longer see it.'}</p>
                {!choice && (
                  <div className="form-field desk-wide">
                    <label htmlFor="reason">Reason, seen by the coordinators only · Optional</label>
                    <input id="reason" maxLength={1000} disabled={busy} value={typed(entry, 'reason')} onChange={e => type(entry, 'reason', e.target.value)}
                      placeholder="For example, a conflict of interest" />
                  </div>
                )}
                <div className="reg-success-actions">
                  <button className="btn-lime" disabled={busy || (choice && needsRemarks(choice.decision) && !remarks.trim())}
                    onClick={() => save(entry, pending)}>{busy ? 'Saving…' : 'Confirm'}</button>
                  <button className="btn-outline" disabled={busy} onClick={() => {
                    setPending(undefined);
                    decisionHeading.current?.focus();
                  }}>Go back</button>
                </div>
              </div>
            )}
          </section>
        )}
      </article>
    );
  }

  const waiting = rows?.filter(row => row.status === 'With faculty') ?? [];
  const others = rows?.filter(row => row.status !== 'With faculty') ?? [];
  const list = (items: FacultyRow[]) => (
    <div className="session-list">
      {items.map(row => (
        <button className="session-row" key={row.id} disabled={busy} onClick={() => show(row.id)}>
          <span className="session-time">#{row.id} · {row.status}</span>
          <span><strong>{row.title}</strong><br />{row.category}{row.status === 'With faculty' && ` · Assigned ${shortDate(row.assigned_at)}`}
            {typed(row, 'remarks') && ' · Remarks not sent yet'}</span>
        </button>
      ))}
    </div>
  );
  return (
    <>
      <div className="filter-bar">
        <h2 ref={listHeading} tabIndex={-1}>My abstracts</h2>
        <button className="btn-outline" disabled={busy} onClick={() => void run(load)}><RefreshCw size={16} aria-hidden="true" />Refresh</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {rows && (
        <>
          <h3>Waiting for your decision ({waiting.length})</h3>
          {waiting.length ? list(waiting) : <p>Nothing is waiting for you.</p>}
          {others.length > 0 && <><h3>Decided or with the author ({others.length})</h3>{list(others)}</>}
        </>
      )}
    </>
  );
}
