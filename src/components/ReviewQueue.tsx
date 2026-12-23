import { useEffect, useState, type FormEvent } from 'react';
import { startAuthentication, startRegistration, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';
import type { ReviewSession } from '../data/abstracts';
import { request, useRequest } from '../abstractClient';
import { CoordinatorDesk } from './CoordinatorDesk';
import { FacultyDesk } from './FacultyDesk';

const WARN_MINUTES = 5;

/** Passkey sign-in, then the screen for the person's role. The server decides the role on every request. */
export function ReviewQueue() {
  const [enroll, setEnroll] = useState(false);
  const [checking, setChecking] = useState(true);
  const [session, setSession] = useState<ReviewSession>({ expires: null });
  const [ending, setEnding] = useState(false);
  const { busy, error, run } = useRequest();
  const { expires } = session;

  useEffect(() => {
    let active = true;
    const ended = () => setSession({ expires: null });
    request<ReviewSession>('session')
      .then(found => { if (active) setSession(found); })
      .catch(() => {})
      .finally(() => { if (active) setChecking(false); });
    window.addEventListener('review-session-ended', ended);
    return () => {
      active = false;
      window.removeEventListener('review-session-ended', ended);
    };
  }, []);

  useEffect(() => {
    if (!expires) return;
    const left = Date.parse(expires) - Date.now();
    const end = window.setTimeout(() => setSession({ expires: null }), Math.max(0, left));
    const warn = window.setTimeout(() => setEnding(true), Math.max(0, left - WARN_MINUTES * 60000));
    return () => {
      window.clearTimeout(end);
      window.clearTimeout(warn);
      setEnding(false);
    };
  }, [expires]);

  async function finish(response: unknown) {
    await request('finish', { response });
    const found = await request<ReviewSession>('session');
    if (!found.expires) throw new Error('Enable cookies to sign in.');
    setSession(found);
  }
  const askPasskey = async () =>
    startAuthentication({ optionsJSON: await request<PublicKeyCredentialRequestOptionsJSON>('begin') });

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const invite = new FormData(form).get('invite');
    void run(async () => {
      const response = enroll
        ? await startRegistration({ optionsJSON: await request<PublicKeyCredentialCreationOptionsJSON>('begin', { invite }) })
        : await askPasskey();
      form.reset();
      await finish(response);
      setEnroll(false);
    });
  }

  if (checking) return <p role="status">Checking your session…</p>;
  if (!expires) {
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
                <label htmlFor="invite">One-time invitation code</label>
                <input id="invite" name="invite" type="password" required autoComplete="one-time-code" disabled={busy} />
              </div>
            ) : <p>For KAPE coordinators and faculty. Use your device’s passkey to sign in for 30 minutes.</p>}
            {error && <p role="alert">{error}</p>}
            <div className="reg-success-actions desk-actions">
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

  return (
    <div className="reg-form-card selection-content desk">
      <div className="filter-bar">
        <p>Signed in as <strong>{session.name}</strong> · {session.role === 'coordinator' ? 'Coordinator' : 'Faculty'}</p>
        <button className="btn-outline" disabled={busy} onClick={() => void run(async () => {
          await request('logout');
          setSession({ expires: null });
        })}>Sign out</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {ending && (
        <div className="review-note" role="alert">
          <p>Your sign-in ends at {new Date(expires).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}.
            {session.role === 'faculty' && ' Remarks you have typed stay on this page until you close it.'}</p>
          <button className="btn-outline" disabled={busy} onClick={() => void run(async () => finish(await askPasskey()))}>
            {busy ? 'Verifying…' : 'Sign in again now'}
          </button>
        </div>
      )}
      {session.role === 'coordinator' ? <CoordinatorDesk key={session.id} /> : <FacultyDesk key={session.id} me={session.id!} />}
    </div>
  );
}
