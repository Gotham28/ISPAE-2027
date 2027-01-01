import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Download, LogOut } from 'lucide-react';
import { focusHere, useRequest } from '../abstractClient';
import { ask, fileAddress, forgetLink, linkToken, Refused, SignedOut } from '../delegateClient';
import { fileSize, UpdatePost } from '../components/UpdatesDesk';
import { indianDate, type Status } from '../data/abstracts';
import { CONTACTS } from '../data/conference';
import { ContactLines } from '../components/ContactLines';
import {
  delegateDashboardOpen, type DelegateUpdate, type MyConference, type OwnAbstract, type Page, type PaymentStatus,
} from '../data/updates';

// DRAFT wording on this page, for the organisers to approve or change.

type SignedIn = Extract<MyConference, { signedIn: true }>;

const paymentNames: Record<PaymentStatus, string> = {
  unverified: 'Not confirmed', pending: 'Not paid', paid: 'Paid', partially_refunded: 'Paid, partly refunded', refunded: 'Refunded',
};
/** Delegates need not know whose desk the abstract is on. */
const abstractNames: Partial<Record<Status, string>> = { Submitted: 'Received', 'With faculty': 'Under review', Returned: 'Returned for changes', Rejected: 'Not selected' };

function AskForLink({ lead }: { lead?: string }) {
  const [asked, setAsked] = useState('');
  const { busy, error, run } = useRequest();
  if (asked) {
    return (
      <div className="reg-form-card" role="status">
        <h2 ref={focusHere} tabIndex={-1}>Check your email</h2>
        <p>If {asked} is on a registration, a sign-in link is on its way. It works once, for 15 minutes.</p>
        <p>Nothing after a few minutes? Look in your spam folder, and check that this is the address you registered with.</p>
        <p>We can send only a limited number of these emails a day, so a link may not arrive. Try again tomorrow. Until then, <a href="/register#registration-form">Check registration</a> shows your payment status with your reference.</p>
        <button type="button" className="btn-outline" onClick={() => setAsked('')}>Use another address</button>
      </div>
    );
  }
  return (
    <form className="reg-form-card" aria-busy={busy} onSubmit={(event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const email = String(new FormData(event.currentTarget).get('email')).trim();
      void run(async () => {
        await ask('link', { email });
        setAsked(email);
      });
    }}>
      <h2>Sign in</h2>
      {lead && <p role="alert">{lead}</p>}
      <p id="mine-email-note">Enter the email address you registered with. We will send you a link to sign in. You need no password.</p>
      <div className="form-field">
        <label htmlFor="mine-email">Registered email</label>
        <input id="mine-email" name="email" type="email" autoComplete="email" maxLength={200} required disabled={busy} aria-describedby="mine-email-note" />
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="btn-lime" disabled={busy}>{busy ? 'Please wait…' : 'Email me a link'}</button>
      <p className="mine-quiet">Sent an abstract without registering? Use <a href="/abstracts">Check status</a> with your tracking code.</p>
    </form>
  );
}

/** A link that is only opened is not used up: mail programs open links by themselves. */
function UseLink({ token, onDone }: { token: string; onDone: (problem?: string) => void }) {
  const { busy, error, run } = useRequest();
  return (
    <div className="reg-form-card">
      <h2>Open My Conference</h2>
      <p>You stay signed in on this device for 30 days. On a shared device, sign out when you have finished.</p>
      {error && <p role="alert">{error}</p>}
      <button type="button" className="btn-lime" disabled={busy} onClick={() => void run(async () => {
        try {
          await ask('sign-in', { token });
        } catch (problem) {
          // Expired or used: the form for a new link replaces this. Anything else can be tried again here.
          if (!(problem instanceof Refused)) throw problem;
          forgetLink();
          return onDone(problem.message);
        }
        forgetLink();
        onDone();
      })}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </div>
  );
}

function Picture({ post }: { post: DelegateUpdate }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="mine-quiet">The picture could not be loaded. Refresh the page to try again.</p>;
  return (
    <a className="post-picture-link" href={fileAddress(post)} target="_blank" rel="noopener">
      <img className="post-picture" loading="lazy" src={fileAddress(post)} alt={`Picture for ${post.title}`} onError={() => setFailed(true)} />
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}

function Updates({ first, onSignedOut }: { first: Page<DelegateUpdate>; onSignedOut: () => void }) {
  const [page, setPage] = useState(first);
  const { busy, error, run } = useRequest();
  return (
    <section className="mine-updates" aria-labelledby="mine-updates-title">
      <h2 id="mine-updates-title">Updates</h2>
      {!page.posts.length && <p>No updates yet. News from the organisers will appear here.</p>}
      {page.posts.map(post => (
        <UpdatePost key={post.id} post={post}>
          {post.file && (post.file.format === 'pdf'
            ? <a className="btn-outline post-file" href={fileAddress(post)} download><Download size={16} aria-hidden="true" />Download PDF, {fileSize(post.file)}</a>
            : <Picture post={post} />)}
        </UpdatePost>
      ))}
      {error && <p role="alert">{error}</p>}
      {page.more && (
        <button type="button" className="btn-outline" disabled={busy} onClick={() => void run(async () => {
          try {
            const next = await ask<Page<DelegateUpdate>>('updates', { before: page.posts.at(-1)!.id });
            setPage({ posts: [...page.posts, ...next.posts], more: next.more });
          } catch (problem) {
            if (problem instanceof SignedOut) return onSignedOut();
            throw problem;
          }
        })}>{busy ? 'Loading…' : 'Show older updates'}</button>
      )}
    </section>
  );
}

function Registrations({ mine }: { mine: SignedIn }) {
  const refunded = mine.view === 'limited' && mine.registrations.every(item => item.payment === 'refunded');
  const has = (payment: PaymentStatus) => mine.view === 'limited' && mine.registrations.some(item => item.payment === payment);
  return (
    <section className="mine-card" aria-labelledby="mine-registration-title">
      <h2 id="mine-registration-title">{mine.view === 'full' ? 'My registration' : 'Not registered yet'}</h2>
      {mine.view === 'limited' && <p>{refunded
        ? 'Your payment was refunded, so this registration is no longer active.'
        : 'We have your details, but no confirmed payment. You are registered once your payment is confirmed.'}</p>}
      {mine.registrations.map(item => (
        <dl key={item.reference}>
          {'name' in item && <div><dt>Name</dt><dd>{item.name}</dd></div>}
          <div><dt>Category</dt><dd>{item.category}</dd></div>
          <div><dt>Reference</dt><dd>{item.reference}</dd></div>
          {'registered_at' in item && <div><dt>Date</dt><dd>{indianDate(item.registered_at)}</dd></div>}
          <div><dt>Payment</dt><dd><span className={`pill-badge mine-${item.payment}`}>{paymentNames[item.payment]}</span></dd></div>
        </dl>
      ))}
      {refunded && <><p>Questions about this? Ask the registration desk.</p><address className="mine-contact"><ContactLines contact={CONTACTS.registration} /></address></>}
      {has('unverified') && <><p>Contact the Secretariat about your earlier payment before you pay again.</p><address className="mine-contact"><ContactLines contact={CONTACTS.secretariat} /></address></>}
      {has('pending') && <>
        <a className="btn-lime" href="/register#registration-form">Go to payment</a>
        <p className="mine-quiet">Choose Check registration there, and enter this reference with your email.</p>
      </>}
    </section>
  );
}

function Abstracts({ abstracts }: { abstracts: OwnAbstract[] }) {
  return (
    <section className="mine-card" aria-labelledby="mine-abstracts-title">
      <h2 id="mine-abstracts-title">My abstracts</h2>
      {!abstracts.length && <p>No abstract was sent with this email address.</p>}
      {abstracts.map(item => (
        <article key={item.number} className="mine-abstract">
          <p className="post-meta"><span className="pill-badge">{abstractNames[item.status] ?? item.status}</span><span>#{item.number}</span></p>
          <h3>{item.title}</h3>
          {item.feedback && <div className="review-note"><strong>Reviewer feedback</strong><p className="post-text">{item.feedback}</p></div>}
        </article>
      ))}
      {abstracts.length > 0 && <p className="mine-quiet">To send a revision or confirm a presenter, use <a href="/abstracts">Check status</a> with your tracking code.</p>}
    </section>
  );
}

type Shown = { state: 'loading' } | { state: 'link'; token: string } | { state: 'out'; problem?: string } | { state: 'in'; mine: SignedIn } | { state: 'failed' };

/** What is shown follows the address once, when the page opens: a link, or whoever is signed in. */
export function MyConferencePage() {
  const [shown, setShown] = useState<Shown>({ state: 'loading' });
  const heading = useRef<HTMLHeadingElement>(null);
  const { busy, error, run } = useRequest();
  const loads = useRef(0);

  const load = useCallback(async () => {
    const turn = ++loads.current;
    setShown({ state: 'loading' });
    const next: Shown = await ask<MyConference>('home').then(
      mine => mine.signedIn ? { state: 'in', mine } : { state: 'out' }, () => ({ state: 'failed' }));
    if (turn === loads.current) setShown(next);
  }, []);

  useEffect(() => {
    if (!delegateDashboardOpen()) return;
    const count = loads;
    const open = () => {
      const token = linkToken();
      count.current++;
      if (token) setShown({ state: 'link', token });
      else void load();
    };
    open();
    // A second link opened in the same tab changes only the part after the #.
    const changed = () => { if (linkToken()) open(); };
    window.addEventListener('hashchange', changed);
    return () => { count.current++; window.removeEventListener('hashchange', changed); };
  }, [load]);

  const signedIn = shown.state === 'in';
  return (
    <div className="tana-shell mine">
      <header className="mine-head">
        <h1 ref={heading} tabIndex={-1}>My Conference</h1>
        {signedIn && <button type="button" className="btn-outline" disabled={busy} onClick={() => void run(async () => {
          await ask('sign-out');
          setShown({ state: 'out' });
          heading.current?.focus();
        })}><LogOut size={16} aria-hidden="true" />Sign out</button>}
      </header>
      {shown.state === 'in' && <p className="mine-who">Signed in as <strong>{shown.mine.email}</strong>. Not you? Sign out.</p>}
      {error && <p role="alert">{error}</p>}
      {!delegateDashboardOpen() ? <p>This page is not open yet. To see your registration, use <a href="/register#registration-form">Check registration</a>.</p>
        : shown.state === 'loading' ? <p role="status">Loading…</p>
          : shown.state === 'failed' ? <div role="alert"><p>This page is unavailable right now. Please try again shortly.</p><button type="button" className="btn-outline" onClick={() => void load()}>Try again</button></div>
            : shown.state === 'link' ? <UseLink key={shown.token} token={shown.token} onDone={problem => {
              if (problem) setShown({ state: 'out', problem });
              else void load();
              heading.current?.focus();
            }} />
              : shown.state === 'out' ? <AskForLink lead={shown.problem} />
                : <div className={shown.mine.view === 'full' ? 'mine-columns' : 'mine-limited'}>
                  <div className="mine-own">
                    <Registrations mine={shown.mine} />
                    {shown.mine.abstracts && <Abstracts abstracts={shown.mine.abstracts} />}
                  </div>
                  {shown.mine.view === 'full' && <Updates first={shown.mine.updates} onSignedOut={() => setShown({ state: 'out', problem: 'Your sign-in has ended. Ask for a new link.' })} />}
                </div>}
    </div>
  );
}
