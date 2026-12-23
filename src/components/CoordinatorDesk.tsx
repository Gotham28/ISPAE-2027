import { useEffect, useState, type FormEvent } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import {
  isAccepted, OVERDUE_DAYS, type AbstractEvent, type CoordinatorAbstract, type CoordinatorRow, type FacultyMember, type HistoryEntry,
} from '../data/abstracts';
import { download, request, shortDate, showOpened, useRequest } from '../abstractClient';

const daysWaiting = (row: CoordinatorRow) =>
  row.status === 'With faculty' && row.assigned_at ? Math.floor((Date.now() - Date.parse(row.assigned_at)) / 86400000) : 0;
const needsPerson = (row: CoordinatorRow) => row.status === 'With faculty' && !row.assignee_active;

const views: { label: string; shows: (row: CoordinatorRow) => boolean }[] = [
  { label: 'To assign', shows: row => row.status === 'Submitted' || needsPerson(row) },
  { label: 'With faculty', shows: row => row.status === 'With faculty' },
  { label: 'Overdue', shows: row => daysWaiting(row) >= OVERDUE_DAYS },
  { label: 'Returned', shows: row => row.status === 'Returned' },
  { label: 'Accepted', shows: row => isAccepted(row.status) },
  { label: 'All', shows: () => true },
];

const eventNames: Record<AbstractEvent, string> = {
  imported: 'Received before assignment began', submitted: 'Submitted', resubmitted: 'Revised by the author', assigned: 'Assigned',
  reassigned: 'Reassigned', returned: 'Returned to the author', accepted: 'Accepted', 'handed back': 'Handed back', reopened: 'Reopened',
};

function exportList(rows: CoordinatorRow[]) {
  const cells = rows.map(row => [
    row.id, row.title, row.authors, row.institution, row.email, row.category, row.preferred_format, row.status,
    row.assignee_name ?? '', row.assigned_at ?? '', row.updated_at,
  ].map(value => {
    const text = String(value).replace(/"/g, '""');
    return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text + '"';
  }).join(','));
  download('ISPAE-abstracts.csv',
    '\uFEFFID,Title,Authors,Institution,Email,Category,Preferred,Status,Faculty,Assigned,Updated\r\n' + cells.join('\r\n'));
}

function FacultyPanel({ people, reload }: { people: FacultyMember[]; reload: () => Promise<void> }) {
  const [invited, setInvited] = useState<{ name: string; invite: string }>();
  const [leaving, setLeaving] = useState<number>();
  const { busy, error, run } = useRequest();

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void run(async () => {
      setInvited(undefined);
      const made = await request<{ invite: string }>('invite', { name: fields.get('name'), email: fields.get('email') });
      setInvited({ name: String(fields.get('name')), invite: made.invite });
      form.reset();
      await reload();
    });
  }

  return (
    <>
      <form onSubmit={invite}>
        <h3>Invite a faculty member</h3>
        <div className="desk-pair">
          <div className="form-field">
            <label htmlFor="faculty-name">Full name</label>
            <input id="faculty-name" name="name" maxLength={160} required disabled={busy} />
          </div>
          <div className="form-field">
            <label htmlFor="faculty-email">Email</label>
            <input id="faculty-email" name="email" type="email" maxLength={254} required disabled={busy} />
          </div>
        </div>
        <button className="btn-lime" disabled={busy}>{busy ? 'Saving…' : 'Create invitation'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {invited && (
        <div className="review-note" role="status">
          <p>Invitation for <strong>{invited.name}</strong>. Send it privately. It works once, for 7 days, and is shown only now.</p>
          <code>{invited.invite}</code>
          <p>They open the Abstracts page, choose Reviewer sign-in, then Use invitation.</p>
        </div>
      )}
      <h3>Faculty ({people.filter(p => p.active).length} active)</h3>
      {!people.length && <p>No faculty yet.</p>}
      <ul className="desk-people">
        {people.map(person => {
          const expired = person.invite_until && Date.parse(person.invite_until) < Date.now();
          const state = !person.active ? 'Deactivated' : person.enrolled ? 'Active' : expired ? 'Invitation expired'
            : `Invited, until ${shortDate(person.invite_until!)}`;
          return (
            <li key={person.id}>
              <div>
                <strong>{person.name || person.email}</strong>
                <p>{person.email} · {state} · {person.open} waiting</p>
              </div>
              {person.active && (leaving === person.id ? (
                <div className="desk-confirm">
                  <p>End access now?{person.open > 0 && ` Reassign the ${person.open} waiting afterwards.`}</p>
                  <div className="reg-success-actions">
                    <button className="btn-lime" disabled={busy} onClick={() => void run(async () => {
                      await request('deactivate', { id: person.id });
                      setLeaving(undefined);
                      setInvited(undefined);
                      await reload();
                    })}>Deactivate</button>
                    <button className="btn-outline" disabled={busy} onClick={() => setLeaving(undefined)}>Go back</button>
                  </div>
                </div>
              ) : <button className="btn-outline" disabled={busy} onClick={() => setLeaving(person.id)}>Deactivate</button>)}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function History({ entries, busy, getDocument }: {
  entries: HistoryEntry[]; busy: boolean; getDocument: (format: string, sentWith: number) => void;
}) {
  return (
    <details className="desk-history">
      <summary>History ({entries.length})</summary>
      <ol>
        {entries.map(item => (
          <li key={item.version}>
            <p>
              <strong>{eventNames[item.event]}</strong>
              {item.event === 'accepted' && ` · ${item.status}`}
              {(item.event === 'assigned' || item.event === 'reassigned' || item.event === 'reopened') && item.assignee && ` · to ${item.assignee}`}
              <br />{shortDate(item.created_at)} · {item.actor ?? 'Author'}
            </p>
            {item.note && <p className="desk-text">{item.note}</p>}
            {item.body !== null && (
              <details>
                <summary>Text sent with this version</summary>
                <p><strong>{item.title}</strong><br />{item.authors} · {item.institution}<br />{item.category} · {item.preferred_format}</p>
                <p className="desk-text">{item.body}</p>
                {item.format && (
                  <button className="btn-outline" disabled={busy} onClick={() => getDocument(item.format!, item.version)}>
                    <Download size={16} aria-hidden="true" />Download this {item.format.toUpperCase()}
                  </button>
                )}
              </details>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}

export function CoordinatorDesk() {
  const [rows, setRows] = useState<CoordinatorRow[]>();
  const [people, setPeople] = useState<FacultyMember[]>([]);
  const [entry, setEntry] = useState<CoordinatorAbstract>();
  const [view, setView] = useState('To assign');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useRequest();

  async function load() {
    const [list, faculty] = await Promise.all([request<CoordinatorRow[]>('list'), request<FacultyMember[]>('faculty')]);
    setRows(list);
    setPeople(faculty);
  }
  useEffect(() => {
    void run(load);
    // Only once, when the desk opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function save(action: string, data: object, message: string) {
    void run(async () => {
      await request(action, data);
      setEntry(undefined);
      setNotice(message);
      await load();
    });
  }

  if (!rows) return error ? <p role="alert">{error}</p> : <p role="status">Loading abstracts…</p>;

  if (entry) {
    const target = { id: entry.id, version: entry.version };
    const assigned = entry.status === 'With faculty';
    const available = people.filter(p => p.active && !(assigned && p.id === entry.assignee_id));
    const getDocument = (format: string, sentWith?: number) => void run(async () => {
      const data = await request<{ document: string }>('download', { ...target, sent_with: sentWith });
      download(`ISPAE-${entry.id}${sentWith ? '-v' + sentWith : ''}.${format}`, Uint8Array.from(atob(data.document), char => char.charCodeAt(0)));
    });
    return (
      <article className="desk-entry" ref={showOpened} tabIndex={-1}>
        <button className="btn-outline" disabled={busy} onClick={() => setEntry(undefined)}>Back to the list</button>
        <span className="pill-badge">#{entry.id} · {entry.status}</span>
        <h3>{entry.title}</h3>
        <dl className="desk-facts">
          <div><dt>Authors</dt><dd>{entry.authors}</dd></div>
          <div><dt>Institution</dt><dd>{entry.institution}</dd></div>
          <div><dt>Email</dt><dd>{entry.email}</dd></div>
          <div><dt>Category</dt><dd>{entry.category || 'Not given'}</dd></div>
          <div><dt>Author prefers</dt><dd>{entry.preferred_format || 'Not given'}</dd></div>
          {entry.assignee_name && <div><dt>Faculty</dt><dd>{entry.assignee_name}{!entry.assignee_active && ' (deactivated)'}</dd></div>}
        </dl>
        <p className="desk-text">{entry.body}</p>
        {entry.format && (
          <button className="btn-outline" disabled={busy} onClick={() => getDocument(entry.format!)}>
            <Download size={16} aria-hidden="true" />Download {entry.format.toUpperCase()}
          </button>
        )}
        {entry.feedback && <div className="review-note"><strong>Latest remarks to the author</strong><p>{entry.feedback}</p></div>}
        {error && <p role="alert">{error}</p>}

        {(entry.status === 'Submitted' || assigned) && (
          <form key={entry.version} onSubmit={event => {
            event.preventDefault();
            const faculty = Number(new FormData(event.currentTarget).get('faculty'));
            const name = people.find(p => p.id === faculty)?.name;
            save(assigned ? 'reassign' : 'assign', { ...target, faculty }, `#${entry.id} is now with ${name}.`);
          }}>
            <h4>{assigned ? 'Give to someone else' : 'Assign to faculty'}</h4>
            <p className="review-note">Faculty see the title and text, but no author, institution, email or attachment. Check that the title and text do not name the authors or their hospital.</p>
            <div className="form-field">
              <label htmlFor="faculty">Faculty member</label>
              <select id="faculty" name="faculty" required defaultValue="" disabled={busy}>
                <option value="" disabled>{available.length ? 'Choose a faculty member' : 'Invite faculty first'}</option>
                {available.map(p => <option key={p.id} value={p.id}>{p.name || p.email} · {p.open} waiting{p.enrolled ? '' : ' · not signed in yet'}</option>)}
              </select>
            </div>
            <button className="btn-lime" disabled={busy || !available.length}>{busy ? 'Saving…' : assigned ? 'Reassign' : 'Assign'}</button>
          </form>
        )}
        {isAccepted(entry.status) && (
          <form onSubmit={event => {
            event.preventDefault();
            save('reopen', { ...target, reason: new FormData(event.currentTarget).get('reason') }, `#${entry.id} is open again with ${entry.assignee_name}.`);
          }}>
            <h4>Reopen the decision</h4>
            <div className="form-field">
              <label htmlFor="reopen-reason">Reason, kept in the history</label>
              <textarea id="reopen-reason" name="reason" rows={3} maxLength={1000} required disabled={busy} />
            </div>
            <button className="btn-outline" disabled={busy}>Reopen</button>
          </form>
        )}
        <History entries={entry.history} busy={busy} getDocument={getDocument} />
      </article>
    );
  }

  const shows = views.find(item => item.label === view)?.shows;
  const search = query.trim().toLowerCase();
  const visible = rows.filter(row => shows?.(row) && [row.title, row.authors, row.institution, row.assignee_name ?? '', String(row.id)]
    .some(value => value.toLowerCase().includes(search)));
  return (
    <>
      <div className="filter-bar">
        <h2>{view === 'Faculty' ? 'Faculty' : 'Abstracts'}</h2>
        <button className="btn-outline" disabled={busy} onClick={() => void run(load)}><RefreshCw size={16} aria-hidden="true" />Refresh</button>
      </div>
      <div className="segmented-pills" role="group" aria-label="Show">
        {[...views.map(item => ({ label: item.label, count: rows.filter(item.shows).length })),
          { label: 'Faculty', count: people.filter(p => p.active).length }].map(({ label, count }) => (
          <button key={label} aria-pressed={view === label} className={`seg-pill ${view === label ? 'is-active' : ''}`}
            onClick={() => { setView(label); setNotice(''); }}>{label} ({count})</button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {view === 'Faculty' ? <FacultyPanel people={people} reload={load} /> : (
        <>
          <div className="filter-bar">
            <div className="form-field desk-search">
              <input aria-label="Search abstracts" type="search" placeholder="Title, author, institution, faculty or ID"
                value={query} onChange={event => setQuery(event.target.value)} />
            </div>
            <button className="btn-outline" disabled={!visible.length} onClick={() => exportList(visible)}>
              <Download size={16} aria-hidden="true" />Export CSV
            </button>
          </div>
          <div className="session-list">
            {!visible.length && <p>{search ? 'No matching abstracts.' : 'Nothing here.'}</p>}
            {visible.map(row => {
              const days = daysWaiting(row);
              return (
                <button className="session-row" key={row.id} disabled={busy} onClick={() => void run(async () => {
                  setNotice('');
                  setEntry(await request<CoordinatorAbstract>('open', { id: row.id }));
                })}>
                  <span className="session-time">#{row.id} · {row.status}</span>
                  <span>
                    <strong>{row.title}</strong><br />{row.authors}
                    {row.status === 'With faculty' && (
                      <><br /><span className={needsPerson(row) || days >= OVERDUE_DAYS ? 'desk-late' : 'desk-quiet'}>
                        {needsPerson(row) ? `${row.assignee_name} was deactivated. Choose someone else.`
                          : `${row.assignee_name} · ${days === 0 ? 'since today' : days === 1 ? '1 day' : days + ' days'}${days >= OVERDUE_DAYS ? ', overdue' : ''}`}
                      </span></>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
