import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Download, Paperclip } from 'lucide-react';
import { download, draftsOf, focusHere, OutOfDate, readBase64, request, useRequest } from '../abstractClient';
import { indianDate, type ReviewSession } from '../data/abstracts';
import {
  BODY_LIMIT, FILE_RULE, fileFormat, textParts, TITLE_LIMIT, updateLabels,
  type CoordinatorUpdate, type DelegateUpdate, type FileFormat, type Page, type UpdateFile, type UpdateLabel,
} from '../data/updates';

// The coordinators' Updates tab, and how a post looks to delegates. Both use UpdatePost, so the preview is the real thing.

/** Plain text with links. Never HTML: whatever is typed is shown as typed. */
export function PostText({ text }: { text: string }) {
  return (
    <p className="post-text">
      {textParts(text).map((part, i) => part.link
        ? <a key={i} href={part.link} target="_blank" rel="noopener noreferrer">{part.text}<span className="visually-hidden"> (opens in a new tab)</span></a> : part.text)}
    </p>
  );
}

export const fileSize = ({ size }: UpdateFile) => size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;

type Post = Pick<DelegateUpdate, 'label' | 'title' | 'body' | 'published_at' | 'edited_at'>;
export function UpdatePost({ post, children }: { post: Post; children?: ReactNode }) {
  return (
    <article className="post">
      <p className="post-meta">
        <span className={`pill-badge post-${post.label.toLowerCase()}`}>{post.label}</span>
        <span>{indianDate(post.published_at)}{post.edited_at && `, edited ${indianDate(post.edited_at)}`}</span>
      </p>
      <h3>{post.title}</h3>
      <PostText text={post.body} />
      {children}
    </article>
  );
}

const parts = ['label', 'title', 'body'];

interface Chosen { file: File; format: FileFormat; picture: string }

interface PostFormProps {
  /** The coordinator, for the text that is kept when the sign-in ends. */
  me: number;
  /** The one being edited. Without it, a new one. */
  post?: CoordinatorUpdate;
  onSaved: (message: string) => void;
  /** The text is dropped. */
  onCancel: () => void;
  onTyped?: () => void;
}

/** What is typed stays in this page's memory until it is saved or cancelled, also after the 30 minutes of a sign-in. */
function PostForm({ me, post, onSaved, onCancel, onTyped }: PostFormProps) {
  const drafts = draftsOf(me);
  const key = (part: string) => `update ${post ? `${post.id} ${post.version}` : 'new'} ${part}`;
  const [found] = useState(() => [['title', post?.title ?? ''], ['body', post?.body ?? '']].some(([part, before]) => (drafts.get(key(part)) ?? before) !== before));
  const [label, setLabel] = useState(() => (drafts.get(key('label')) ?? post?.label ?? 'Update') as UpdateLabel);
  const [title, setTitle] = useState(() => drafts.get(key('title')) ?? post?.title ?? '');
  const [body, setBody] = useState(() => drafts.get(key('body')) ?? post?.body ?? '');
  const keep = (part: string, text: string) => { drafts.set(key(part), text); onTyped?.(); };
  const forget = () => [...parts, 'request'].forEach(part => drafts.delete(key(part)));
  const [chosen, setChosen] = useState<Chosen>();
  const [fileError, setFileError] = useState('');
  const [dropFile, setDropFile] = useState(false);
  const [preview, setPreview] = useState(false);
  const { busy, error, run } = useRequest();

  useEffect(() => () => { if (chosen?.picture) URL.revokeObjectURL(chosen.picture); }, [chosen]);

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    onTyped?.();
    setFileError('');
    setChosen(undefined);
    if (!file) return;
    const format = await file.arrayBuffer().then(bytes => fileFormat(new Uint8Array(bytes)), () => undefined);
    if (!format) {
      input.value = '';
      setFileError(`Choose ${FILE_RULE}.`);
      return;
    }
    setChosen({ file, format, picture: format === 'pdf' ? '' : URL.createObjectURL(file) });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!preview) return setPreview(true);
    void run(async () => {
      // The same for every attempt with this form, so that an attempt whose answer was lost does not publish twice.
      const requestId = drafts.get(key('request')) ?? crypto.randomUUID();
      drafts.set(key('request'), requestId);
      await request(post ? 'update-edit' : 'update-publish', {
        coordinator: me, id: post?.id, version: post?.version, request_id: requestId, label, title, body,
        file: chosen && await readBase64(chosen.file), remove_file: dropFile || undefined,
      });
      forget();
      onSaved(post ? 'The post is changed.' : 'The post is published.');
    });
  }

  const file = chosen ? { format: chosen.format, size: chosen.file.size } : dropFile ? null : post?.file;
  return (
    <form className="post-form" onSubmit={submit} aria-busy={busy}>
      <h3 ref={post && focusHere} tabIndex={-1}>{post ? 'Edit post' : 'Write a post'}</h3>
      {found && <p>Your unfinished text is back. Choose the file again if there was one.</p>}
      <div hidden={preview}>
        <fieldset className="post-labels" disabled={busy}>
          <legend>Label</legend>
          {updateLabels.map(option => (
            <label key={option}><input type="radio" name="label" value={option} checked={label === option} onChange={() => { setLabel(option); keep('label', option); }} />{option}</label>
          ))}
        </fieldset>
        <div className="form-field">
          <label htmlFor="post-title">Title</label>
          <input id="post-title" value={title} maxLength={TITLE_LIMIT} required disabled={busy} onChange={event => { setTitle(event.target.value); keep('title', event.target.value); }} />
        </div>
        <div className="form-field">
          <label htmlFor="post-body">Text</label>
          <textarea id="post-body" rows={7} value={body} maxLength={BODY_LIMIT} required disabled={busy} aria-describedby="post-body-note"
            onChange={event => { setBody(event.target.value); keep('body', event.target.value); }} />
          <p id="post-body-note">Plain text. A complete web address, such as https://ispae2027.com, becomes a link.</p>
        </div>
        <div className="form-field">
          <label htmlFor="post-file">{post?.file ? 'Replace the file (optional)' : 'File (optional)'}</label>
          <input id="post-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" disabled={busy} aria-describedby="post-file-note"
            onChange={event => void choose(event.currentTarget)} />
          <p id="post-file-note">Attach {FILE_RULE}.</p>
          {fileError && <p role="alert">{fileError}</p>}
        </div>
        {post?.file && !chosen && (
          <label className="post-check"><input type="checkbox" checked={dropFile} disabled={busy} onChange={event => setDropFile(event.target.checked)} />
            Remove the present {post.file.format.toUpperCase()}</label>
        )}
      </div>
      {preview && (
        <div className="post-preview" ref={focusHere} tabIndex={-1} aria-label="Preview">
          <p className="desk-quiet">Registered delegates will see this on My Conference. Nobody is emailed.</p>
          <UpdatePost post={{ label, title, body, published_at: post?.published_at ?? new Date().toISOString(), edited_at: null }}>
            {chosen?.picture && <img className="post-picture" src={chosen.picture} alt="" />}
            {file && !chosen?.picture && <p className="post-file"><Paperclip size={16} aria-hidden="true" />{file.format.toUpperCase()}, {fileSize(file)}</p>}
          </UpdatePost>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="reg-success-actions">
        <button className="btn-lime" disabled={busy}>{busy ? 'Saving…' : !preview ? 'Preview' : post ? 'Save changes' : 'Publish'}</button>
        {preview && <button type="button" className="btn-outline" disabled={busy} onClick={event => { setPreview(false); event.currentTarget.form?.querySelector('h3')?.focus(); }}>Back to editing</button>}
        {(post || title || body) && <button type="button" className="btn-outline" disabled={busy} onClick={() => { forget(); onCancel(); }}>{post ? 'Cancel' : 'Clear'}</button>}
      </div>
    </form>
  );
}

const eventNames = { published: 'Published', edited: 'Edited', removed: 'Removed' } as const;
const dateAndTime = (value: string) => new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

/** `round` goes up when the coordinator asks for a refresh. */
export function UpdatesDesk({ round }: { round: number }) {
  const [me, setMe] = useState<number>();
  const [page, setPage] = useState<Page<CoordinatorUpdate>>();
  const [editing, setEditing] = useState<number>();
  const [removing, setRemoving] = useState<number>();
  /** A new empty form after each published post. */
  const [written, setWritten] = useState(0);
  const [notice, setNotice] = useState('');
  /** Where the keyboard goes when the buttons that were used are gone. */
  const list = useRef<HTMLHeadingElement>(null);
  const { busy, error, run } = useRequest();

  const load = useCallback(async () => {
    const [session, found] = await Promise.all([request<ReviewSession>('session'), request<Page<CoordinatorUpdate>>('updates')]);
    setMe(session.id);
    setPage(found);
  }, []);
  useEffect(() => {
    void run(load);
    // Only when the tab opens and on Refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const saved = (message: string) => {
    setEditing(undefined);
    setRemoving(undefined);
    setWritten(count => count + 1);
    setNotice(message);
    void run(load);
  };

  return (
    <>
      <p>Posts for registered delegates, on their My Conference page. Nobody is emailed about them. Wording and promotions need the organisers’ approval first.</p>
      {notice && <p key={`notice ${written}`} role="status" ref={focusHere} tabIndex={-1}>{notice}</p>}
      {me !== undefined && editing === undefined && <PostForm key={`form ${me} ${written}`} me={me} onSaved={saved} onTyped={() => setNotice('')}
        onCancel={() => { setNotice(''); setWritten(count => count + 1); list.current?.focus(); }} />}
      {error && <p role="alert">{error}</p>}
      <h3 ref={list} tabIndex={-1}>Posts</h3>
      {!page ? !error && <p role="status">Loading posts…</p> : !page.posts.length && <p>No posts yet.</p>}
      <ul className="post-list">
        {page?.posts.map(post => (
          <li key={post.id}>
            {me !== undefined && editing === post.id ? <PostForm key={me} me={me} post={post} onSaved={saved} onCancel={() => { setEditing(undefined); list.current?.focus(); }} /> : (
              <>
                {post.removed_at && <p className="desk-late">Removed. Delegates no longer see this.</p>}
                <UpdatePost post={post} />
                <div className="reg-success-actions">
                  {post.file && (
                    <button className="btn-outline" disabled={busy} onClick={() => void run(async () => {
                      const { format, file } = await request<{ format: string; file: string }>('update-file', { id: post.id });
                      download(`ISPAE-2027-update-${post.id}.${format}`, Uint8Array.from(atob(file), char => char.charCodeAt(0)));
                    })}><Download size={16} aria-hidden="true" />{post.file.format.toUpperCase()}, {fileSize(post.file)}</button>
                  )}
                  {!post.removed_at && removing !== post.id && (
                    <>
                      <button className="btn-outline" disabled={busy} onClick={() => { setNotice(''); setRemoving(undefined); setEditing(post.id); }}>Edit<span className="visually-hidden"> {post.title}</span></button>
                      <button className="btn-outline" disabled={busy} onClick={() => { setNotice(''); setRemoving(post.id); }}>Remove<span className="visually-hidden"> {post.title}</span></button>
                    </>
                  )}
                </div>
                {removing === post.id && (
                  <div className="desk-confirm" ref={focusHere} tabIndex={-1}>
                    <p>Remove this post for all delegates? It stays in this list, but cannot be published again.</p>
                    <div className="reg-success-actions">
                      <button className="btn-lime" disabled={busy} onClick={() => void run(async () => {
                        try {
                          await request('update-remove', { coordinator: me, id: post.id, version: post.version });
                        } catch (problem) {
                          if (problem instanceof OutOfDate) await load();
                          throw problem;
                        }
                        setRemoving(undefined);
                        setNotice('The post is removed.');
                        await load();
                      })}>Remove</button>
                      <button className="btn-outline" disabled={busy} onClick={() => { setRemoving(undefined); list.current?.focus(); }}>Go back</button>
                    </div>
                  </div>
                )}
                <details className="desk-history">
                  <summary>History ({post.history.length})</summary>
                  <ol>
                    {post.history.map((item, i) => (
                      <li key={i}>
                        <p><strong>{eventNames[item.event]}</strong><br />{dateAndTime(item.created_at)} by {item.actor}</p>
                        {item.event !== 'removed' && <details><summary>Text at that time</summary><p><strong>{item.label}: {item.title}</strong></p><PostText text={item.body} /></details>}
                      </li>
                    ))}
                  </ol>
                </details>
              </>
            )}
          </li>
        ))}
      </ul>
      {page?.more && (
        <button className="btn-outline" disabled={busy} onClick={() => void run(async () => {
          const next = await request<Page<CoordinatorUpdate>>('updates', { before: page.posts.at(-1)!.id });
          setPage({ posts: [...page.posts, ...next.posts], more: next.more });
        })}>Show older posts</button>
      )}
    </>
  );
}
