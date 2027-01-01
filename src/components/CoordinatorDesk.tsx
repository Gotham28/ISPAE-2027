import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import {
  daysToNotify, extensionDays, indianDate, isAccepted, isDecided, isFinal, notifyDate, OVERDUE_DAYS, presentBy, presenterDateOver, type CoordinatorAbstract,
  type CoordinatorRow, type EmailOverview, type EmailProblem, type FacultyOverview, type HistoryEntry,
} from '../data/abstracts';
import { abstractColumns, toCsv } from '../data/exports';
import { delegateDashboardOpen } from '../data/updates';
import { UpdatesDesk } from './UpdatesDesk';
import { download, focusHere, OutOfDate, request, shortDate, showOpened, useRequest } from '../abstractClient';

/** No final decision after the day by which authors should know. */
const late = (row: CoordinatorRow) => !isFinal(row.status) && (daysToNotify() ?? 0) < 0;
const daysWaiting = (row: CoordinatorRow) =>
  row.status === 'With faculty' && row.assigned_at ? Math.floor((Date.now() - Date.parse(row.assigned_at)) / 86400000) : 0;
const needsPerson = (row: CoordinatorRow) => row.status === 'With faculty' && !row.assignee_active;
/** Accepted, but its presenter cannot present yet. */
const unpaid = (row: CoordinatorRow) => isAccepted(row.status) && row.presenter_status !== 'Paid';
const presenterDate = (row: CoordinatorRow) => indianDate(presentBy(row.present_by));

const views: { label: string; shows: (row: CoordinatorRow) => boolean }[] = [
  { label: 'To assign', shows: row => row.status === 'Submitted' || needsPerson(row) },
  { label: 'With faculty', shows: row => row.status === 'With faculty' },
  { label: 'Overdue', shows: row => daysWaiting(row) >= OVERDUE_DAYS },
  { label: 'Returned', shows: row => row.status === 'Returned' },
  { label: 'Accepted', shows: row => isAccepted(row.status) },
  { label: 'Presenter payment review', shows: unpaid },
  { label: 'Rejected', shows: row => row.status === 'Rejected' },
  { label: 'Withdrawn', shows: row => row.status === 'Withdrawn' },
  { label: 'All', shows: () => true },
];

const eventNames: Record<EmailProblem['event'], string> = {
  invited: 'Invited', enrolled: 'Passkey set up', deactivated: 'Deactivated',
  imported: 'Received before assignment began', submitted: 'Submitted', resubmitted: 'Revised by the author', assigned: 'Assigned',
  reassigned: 'Reassigned', returned: 'Returned to the author', accepted: 'Accepted', rejected: 'Rejected', 'handed back': 'Handed back', reopened: 'Reopened',
  presenter: 'Presenter confirmed', extended: 'Later date for the presenter', withdrawn: 'Withdrawn', restored: 'Restored', reminder: 'Presenter reminder',
};

const dateAndTime = (value: string) =>
  new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

function FacultyPanel({ faculty: { people, log, elsewhere }, reload }: { faculty: FacultyOverview; reload: () => Promise<void> }) {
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
          <p>They open the Abstracts page, choose Reviewer sign-in, then Use invitation. An email tells them to expect the code from you, and another tells them when it is used.</p>
        </div>
      )}
      {elsewhere > 0 && (
        <p className="desk-late">{elsewhere} active {elsewhere === 1 ? 'account belongs' : 'accounts belong'} to an earlier address of this website and cannot sign in here. Invite those people again. The organiser’s command line lists them.</p>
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
                <div className="desk-confirm" ref={focusHere} tabIndex={-1}>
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
      <details className="desk-history">
        <summary>Account log ({log.length})</summary>
        <ol>
          {log.map(item => (
            <li key={item.id}>
              <p><strong>{item.person} · {eventNames[item.event]}</strong>{item.role === 'coordinator' && ' · Coordinator'}
                <br />{dateAndTime(item.created_at)} · {item.event === 'enrolled' ? 'with the invitation code' : `by ${item.actor ?? 'the organiser’s command line'}`}</p>
            </li>
          ))}
        </ol>
      </details>
    </>
  );
}

const emailStates: Record<EmailProblem['state'], string> = {
  failed: 'Not sent', check: 'May have arrived', retrying: 'Not sent yet, tries again by itself', missing: 'Could not be prepared, so nobody was emailed',
};

/** "#12", or the account it is about. */
const about = (email: EmailProblem) => email.number === null ? 'a faculty account' : '#' + email.number;
const needAttention = (emails: EmailOverview) => emails.problems.filter(email => email.state !== 'retrying').length;

function EmailPanel({ emails: { on, limit, reserved, waiting, since, problems }, reload }: { emails: EmailOverview; reload: () => Promise<void> }) {
  const [asking, setAsking] = useState<string>();
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useRequest();

  function resend(email: EmailProblem) {
    void run(async () => {
      setNotice('');
      await request('resend', { id: Number(email.id), second_copy: email.state === 'check',
        missing: email.state === 'missing' ? (email.number === null ? 'account' : 'abstract') : undefined });
      setAsking(undefined);
      setNotice(`The email about ${about(email)} is waiting to go out. If it fails, it comes back to this list.`);
      await reload();
    });
  }

  return (
    <>
      <p>Emails about abstracts and faculty accounts that did not go out, or may not have. Every submission, assignment and decision is saved all the same.</p>
      {!on && <p className="desk-late">Email is not set up on this website yet. Nothing goes out until it is.</p>}
      <p>{waiting && since ? `${waiting} waiting to go out, the oldest since ${dateAndTime(since)}. They go out by themselves, at most about ${limit} a day, ${reserved} of them kept for decisions and presenter reminders, and fewer on days with many other emails. Decisions and reminders go first, then receipts, faculty and coordinators.`
        : 'No email is waiting to go out.'}</p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!problems.length && <p>No email needs attention.</p>}
      <ul className="desk-people">
        {problems.map(email => (
          <li key={email.state + email.event + email.id}>
            <div>
              <strong>{about(email)} · {eventNames[email.event]}</strong>
              <p>{email.recipient && `To ${email.to_author ? 'the author, ' : ''}${email.recipient} · `}{shortDate(email.created_at)}</p>
              <p className={email.state === 'retrying' ? undefined : 'desk-late'}>{emailStates[email.state]}{email.reason && ` (${email.reason})`}</p>
            </div>
            {(email.state === 'failed' || email.state === 'missing') && <button className="btn-outline" disabled={busy} onClick={() => resend(email)}>Send again</button>}
            {email.state === 'check' && (asking === email.id ? (
              <div className="desk-confirm" ref={focusHere} tabIndex={-1}>
                <p>This email may have arrived already. Sending again can give the person a second copy.</p>
                <div className="reg-success-actions">
                  <button className="btn-lime" disabled={busy} onClick={() => resend(email)}>Send anyway</button>
                  <button className="btn-outline" disabled={busy} onClick={() => setAsking(undefined)}>Go back</button>
                </div>
              </div>
            ) : <button className="btn-outline" disabled={busy} onClick={() => setAsking(email.id)}>Send again</button>)}
          </li>
        ))}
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
              {(item.event === 'accepted' || item.event === 'restored') && ` · ${item.status}`}
              {item.event === 'presenter' && item.presenter && ` · ${item.presenter}`}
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
  const [faculty, setFaculty] = useState<FacultyOverview>({ people: [], log: [], elsewhere: 0 });
  const { people } = faculty;
  const [emails, setEmails] = useState<EmailOverview>({ on: true, limit: 0, reserved: 0, waiting: 0, since: null, problems: [] });
  const [entry, setEntry] = useState<CoordinatorAbstract>();
  const [view, setView] = useState('To assign');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [round, setRound] = useState(0);
  const { busy, error, run } = useRequest();
  const listHeading = useRef<HTMLHeadingElement>(null);
  const wasOpen = useRef(false);

  async function load() {
    const [list, accounts, mail] = await Promise.all([
      request<CoordinatorRow[]>('list'), request<FacultyOverview>('faculty'), request<EmailOverview>('emails'),
    ]);
    setRows(list);
    setFaculty(accounts);
    setEmails(mail);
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

  function save(action: string, data: { id: number; version: number; faculty?: number; reason?: unknown; until?: string }, message: string) {
    void run(async () => {
      try {
        await request(action, data);
      } catch (problem) {
        if (problem instanceof OutOfDate) {
          await load();
          setEntry(await request<CoordinatorAbstract>('open', { id: data.id }).catch(() => undefined));
        }
        throw problem;
      }
      setEntry(undefined);
      setNotice(message);
      await load();
    });
  }

  if (!rows) return error ? <p role="alert">{error}</p> : <p role="status">Loading abstracts…</p>;

  if (entry) {
    const target = { id: entry.id, version: entry.version };
    const assigned = entry.status === 'With faculty';
    const available = people.filter(p => p.active && !(assigned && p.id === entry.assignee_id) && p.email.toLowerCase() !== entry.email.toLowerCase());
    const getDocument = (format: string, sentWith?: number) => void run(async () => {
      const data = await request<{ document: string }>('download', { ...target, sent_with: sentWith });
      download(`ISPAE-${entry.id}${sentWith ? '-v' + sentWith : ''}.${format}`, Uint8Array.from(atob(data.document), char => char.charCodeAt(0)));
    });
    return (
      <article className="desk-entry" key={entry.version} ref={showOpened} tabIndex={-1}>
        <button className="btn-outline" disabled={busy} onClick={() => setEntry(undefined)}>Back to the list</button>
        <span className="pill-badge">#{entry.id} · {entry.status}</span>
        <h3>{entry.title}</h3>
        <dl className="desk-facts">
          <div><dt>Authors</dt><dd>{entry.authors}</dd></div>
          <div><dt>Institution</dt><dd>{entry.institution}</dd></div>
          <div><dt>Email</dt><dd>{entry.email}</dd></div>
          <div><dt>Category</dt><dd>{entry.category || 'Not given'}</dd></div>
          <div><dt>Author prefers</dt><dd>{entry.preferred_format || 'Not given'}</dd></div>
          {entry.assignee_name && <div><dt>Faculty</dt><dd>{entry.assignee_name}{!entry.assignee_active && ' (cannot sign in any more)'}</dd></div>}
          <div><dt>Presenter</dt><dd>{entry.presenter_status}{entry.presenter_name && ` · ${entry.presenter_name} · ${entry.presenter_category}`}</dd></div>
          {isAccepted(entry.status) && <div><dt>Presenter registered and paid by</dt><dd>{presenterDate(entry)}{unpaid(entry) && presenterDateOver(entry.present_by) && <span className="desk-late"> · Late</span>}</dd></div>}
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
            <p className="review-note">Faculty see the title and text, but no author, institution, email or attachment. Check that the title and text do not name the authors or their hospital. If the abstract is returned, the author’s revision goes straight back to the same person. The author is asked not to add such details, but nobody checks this first.</p>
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
            const until = String(new FormData(event.currentTarget).get('until'));
            save('extend', { ...target, until }, `The presenter of #${entry.id} has until ${indianDate(until + 'T12:00:00+05:30')}.`);
          }}>
            <h4>Give the presenter more time</h4>
            <p className="review-note">For this abstract only, until the end of that day in India. The author sees the new date under Check status, but gets no email about it.</p>
            <div className="form-field">
              <label htmlFor="until">New last day to be registered and paid</label>
              <input id="until" name="until" type="date" {...extensionDays()} required disabled={busy} />
            </div>
            <button className="btn-outline" disabled={busy}>Save the date</button>
          </form>
        )}
        {isDecided(entry.status) && (
          <form onSubmit={event => {
            event.preventDefault();
            save('reopen', { ...target, reason: new FormData(event.currentTarget).get('reason') }, `#${entry.id} is open again${entry.assignee_name ? ` with ${entry.assignee_name}` : ' and needs a faculty member'}.`);
          }}>
            <h4>Reopen the decision</h4>
            <div className="form-field">
              <label htmlFor="reopen-reason">Reason, kept in the history</label>
              <textarea id="reopen-reason" name="reason" rows={3} maxLength={1000} required disabled={busy} />
            </div>
            <button className="btn-outline" disabled={busy}>Reopen</button>
          </form>
        )}
        {entry.status === 'Withdrawn' ? (
          <section>
            <h4>Restore the abstract</h4>
            <p className="review-note">It gets back the status and faculty member it had before. If it would take the author over the limit, withdraw another of their abstracts first. The author is not emailed about this, so tell them yourself. An earlier decision email that had not gone out yet still goes.</p>
            <button className="btn-lime" disabled={busy} onClick={() => save('restore', target, `#${entry.id} is restored.`)}>{busy ? 'Saving…' : 'Restore'}</button>
          </section>
        ) : (
          <form onSubmit={event => {
            event.preventDefault();
            save('withdraw', { ...target, reason: new FormData(event.currentTarget).get('reason') }, `#${entry.id} is withdrawn.`);
          }}>
            <h4>Withdraw the abstract</h4>
            <p className="review-note">It leaves the review and the meeting, and no longer counts towards the author’s limit. The author gets an email without the reason. You can restore it later.</p>
            <div className="form-field">
              <label htmlFor="withdraw-reason">Reason, for coordinators only</label>
              <textarea id="withdraw-reason" name="reason" rows={3} maxLength={1000} required disabled={busy} />
            </div>
            <button className="btn-outline" disabled={busy}>Withdraw</button>
          </form>
        )}
        <History entries={entry.history} busy={busy} getDocument={getDocument} />
      </article>
    );
  }

  const shows = views.find(item => item.label === view)?.shows;
  const left = daysToNotify();
  const undecided = rows.filter(row => !isFinal(row.status)).length;
  const search = query.trim().toLowerCase();
  const visible = rows.filter(row => shows?.(row) && [row.title, row.authors, row.institution, row.assignee_name ?? '', String(row.id)]
    .some(value => value.toLowerCase().includes(search)));
  return (
    <>
      <div className="filter-bar">
        <h2 ref={listHeading} tabIndex={-1}>{view === 'Faculty' || view === 'Emails' || view === 'Updates' ? view : 'Abstracts'}</h2>
        <button className="btn-outline" disabled={busy} onClick={() => { setRound(count => count + 1); void run(load); }}><RefreshCw size={16} aria-hidden="true" />Refresh</button>
      </div>
      <div className="segmented-pills" role="group" aria-label="Show">
        {[...views.map(item => ({ label: item.label, count: rows.filter(item.shows).length })),
          { label: 'Faculty', count: people.filter(p => p.active).length },
          { label: 'Emails', count: needAttention(emails) }].map(({ label, count }) => (
          <button key={label} aria-pressed={view === label} className={`seg-pill ${view === label ? 'is-active' : ''}`}
            onClick={() => { setView(label); setNotice(''); }}>{label} ({count}){label === 'Emails' && emails.waiting > 0 && ` · ${emails.waiting} waiting`}</button>
        ))}
        {delegateDashboardOpen() && (
          <button aria-pressed={view === 'Updates'} className={`seg-pill ${view === 'Updates' ? 'is-active' : ''}`}
            onClick={() => { setView('Updates'); setNotice(''); }}>Updates</button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {view !== 'Updates' && left !== null && undecided > 0 && (
        <p className={left < 0 ? 'desk-late' : 'desk-quiet'}>
          {undecided} {undecided === 1 ? 'abstract has' : 'abstracts have'} no final decision. Authors {left < 0 ? 'were' : 'are'} to be told by {notifyDate()}:{' '}
          {left < 0 ? 'that date has passed' : left === 0 ? 'today' : left === 1 ? '1 day left' : `${left} days left`}.
        </p>
      )}
      {view === 'Faculty' ? <FacultyPanel faculty={faculty} reload={load} />
        : view === 'Emails' ? <EmailPanel emails={emails} reload={load} />
        : view === 'Updates' ? <UpdatesDesk round={round} /> : (
        <>
          <div className="filter-bar">
            <div className="form-field desk-search">
              <input aria-label="Search abstracts" type="search" placeholder="Title, author, institution, faculty or ID"
                value={query} onChange={event => setQuery(event.target.value)} />
            </div>
            <button className="btn-outline" disabled={!visible.length} onClick={() => download('ISPAE-abstracts.csv', toCsv(abstractColumns, visible))}>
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
                  <span className="session-time">#{row.id} · {row.status}{late(row) && <span className="desk-late"> · Late</span>}</span>
                  <span>
                    <strong>{row.title}</strong><br />{row.authors}
                    {row.status === 'With faculty' && (
                      <><br /><span className={needsPerson(row) || days >= OVERDUE_DAYS ? 'desk-late' : 'desk-quiet'}>
                        {needsPerson(row) ? `${row.assignee_name} cannot sign in any more. Choose someone else.`
                          : `${row.assignee_name} · ${days === 0 ? 'since today' : days === 1 ? '1 day' : days + ' days'}${days >= OVERDUE_DAYS ? ', overdue' : ''}`}
                      </span></>
                    )}
                    {isAccepted(row.status) && (
                      <><br /><span className={unpaid(row) && presenterDateOver(row.present_by) ? 'desk-late' : 'desk-quiet'}>
                        Presenter: {row.presenter_status}{row.presenter_name && ` · ${row.presenter_name}`}
                        {unpaid(row) && ` · ${presenterDateOver(row.present_by) ? 'was due' : 'due'} by ${presenterDate(row)}`}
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
