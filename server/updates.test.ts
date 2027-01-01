import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { act, createElement, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { Client, Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PostText, UpdatesDesk } from '../src/components/UpdatesDesk';
import { MyConferencePage } from '../src/pages/MyConferencePage';
import { CONTACTS } from '../src/data/conference';
import { FILE_MAX_BYTES, fileFormat, textParts } from '../src/data/updates';
import { localTestDatabase } from './localTestDatabase';
import { isUpdateAction } from './updates';

vi.mock('@vercel/functions', () => ({ waitUntil: () => {} }));
const gates = vi.hoisted(() => ({ delegateDashboardOpen: true, abstractPortalOpen: true }));
vi.mock('../src/config/event.js', async original => {
  const event = await original<typeof import('../src/config/event')>();
  return { ...event, EVENT_GATES: Object.assign(gates, { ...event.EVENT_GATES, ...gates }) };
});

const files = {
  pdf: Buffer.from('%PDF-1.7 text'), jpg: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]),
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]), webp: Buffer.from('RIFF\x01\x02\x03\x04WEBPVP8 '),
};
const refusedFiles = {
  svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), html: Buffer.from('<!doctype html><script>alert(1)</script>'),
  gif: Buffer.from('GIF89a'), zip: Buffer.from('PK\x03\x04'), audio: Buffer.from('RIFF\x01\x02\x03\x04WAVE'), empty: Buffer.alloc(0),
  'late pdf': Buffer.from(' <html>%PDF-1.7'), large: Buffer.concat([files.pdf, Buffer.alloc(FILE_MAX_BYTES)]),
};

describe('files of a post', () => {
  it('are judged by their content', () => {
    for (const [format, file] of Object.entries(files)) expect(fileFormat(file)).toBe(format);
    for (const [kind, file] of Object.entries(refusedFiles)) expect([kind, fileFormat(file)]).toEqual([kind, undefined]);
    expect(fileFormat(Buffer.concat([files.pdf, Buffer.alloc(FILE_MAX_BYTES - files.pdf.length)]))).toBe('pdf');
  });
});

describe('text of a post', () => {
  const html = (text: string) => renderToStaticMarkup(createElement(PostText, { text }));

  it('shows markup and script addresses as harmless text', () => {
    const page = html('<script>alert(1)</script> <img src=x onerror=alert(1)> javascript:alert(1) data:text/html,x <a href="javascript:x">y</a>');
    expect(page).not.toMatch(/<(script|img|a)\b/);
    expect(page).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(page).toContain('javascript:alert(1)');
  });

  it('links complete web addresses only, without the punctuation after them', () => {
    expect(textParts('See https://ispae.org/a?b=1. Or (http://x.test/c), www.y.test')).toEqual([
      { text: 'See ' }, { text: 'https://ispae.org/a?b=1', link: 'https://ispae.org/a?b=1' }, { text: '.' }, { text: ' Or (' },
      { text: 'http://x.test/c', link: 'http://x.test/c' }, { text: '),' }, { text: ' www.y.test' }]);
    expect(html('https://a.test/"onmouseover="alert(1)')).not.toMatch(/<a[^>]* onmouseover/);
    expect(html('https://a.test')).toContain('rel="noopener noreferrer"');
    for (const text of ['https://', 'https://[', 'line\nhttps://a.test\nline', '']) expect(textParts(text).map(part => part.text).join('')).toBe(text);
  });
});

// ---------- The two screens, without a browser ----------

/** As much of a page as React needs to draw on. Events are given to React's own handlers. */
class Element {
  nodeType = 1; childNodes: Element[] = []; parentNode: Element | null = null; style = { setProperty() {} }; attributes = new Map<string, string>();
  ownerDocument: unknown; text = ''; namespaceURI = 'http://www.w3.org/1999/xhtml'; [key: string]: unknown;
  constructor(public nodeName: string, document: unknown) { this.ownerDocument = document; }
  get tagName() { return this.nodeName; }
  get firstChild(): Element | null { return this.childNodes[0] ?? null; }
  get lastChild(): Element | null { return this.childNodes.at(-1) ?? null; }
  get nextSibling(): Element | null { const all = this.parentNode?.childNodes ?? []; return all[all.indexOf(this) + 1] ?? null; }
  get textContent(): string { return this.nodeType === 3 ? this.text : this.childNodes.map(child => child.textContent).join(''); }
  set textContent(text: string) { this.childNodes = []; if (this.nodeType === 3) this.text = text; else if (text) this.appendChild(words(text)); }
  get nodeValue() { return this.text; }
  set nodeValue(text: string) { this.text = text; }
  insertBefore(child: Element, next: Element | null) {
    child.parentNode?.removeChild(child);
    this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, child);
    child.parentNode = this;
    return child;
  }
  appendChild(child: Element) { return this.insertBefore(child, null); }
  removeChild(child: Element) { this.childNodes.splice(this.childNodes.indexOf(child), 1); child.parentNode = null; return child; }
  setAttribute(name: string, value: string) { this.attributes.set(name, String(value)); }
  removeAttribute(name: string) { this.attributes.delete(name); }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  hasAttribute(name: string) { return this.attributes.has(name); }
  addEventListener() {}
  removeEventListener() {}
  contains() { return true; }
  focus() {}
  get all(): Element[] { return this.childNodes.flatMap(child => [child, ...child.all]); }
  get props() { return this[Object.keys(this).find(key => key.startsWith('__reactProps$'))!] as Record<string, (event: object) => void>; }
}
const paper: Record<string, unknown> = { nodeType: 9, addEventListener() {}, removeEventListener() {} };
const words = (text: string) => Object.assign(new Element('#text', paper), { nodeType: 3, text });

describe('the screens', () => {
  let finish: () => void;
  let complaints: string[];
  let answer: (action: string, data: Record<string, unknown>) => [number, object];
  beforeEach(() => {
    complaints = [];
    const create = (name: string) => new Element(name.toUpperCase(), paper);
    const window = Object.assign(new EventTarget(), { document: paper, HTMLIFrameElement: class {}, location: { hash: '', pathname: '/my-conference' } });
    Object.assign(paper, { createElement: create, createElementNS: (_: string, name: string) => create(name), createTextNode: words, defaultView: window, activeElement: null });
    vi.stubGlobal('window', window);
    vi.stubGlobal('document', paper);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      const data = JSON.parse(String(init.body));
      const [status, body] = answer(data.action, data);
      return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    });
    vi.spyOn(console, 'error').mockImplementation((...parts) => { complaints.push(parts.join(' ')); });
    Object.assign(gates, { delegateDashboardOpen: true });
  });
  afterEach(() => {
    finish();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  async function show<P extends object>(what: ComponentType<P>, props: P) {
    const page = new Element('DIV', paper);
    const root = createRoot(page as never);
    finish = () => act(() => root.unmount());
    await act(async () => root.render(createElement(what, props)));
    const find = (test: (element: Element) => boolean) => page.all.find(test)!;
    return {
      page, close: finish,
      count: (text: string) => page.textContent.split(text).length - 1,
      type: (id: string, value: string) => act(async () => find(element => element.props?.id as unknown === id).props.onChange({ target: { value } })),
      value: (id: string) => find(element => element.props?.id as unknown === id).props.value as unknown,
      submit: () => act(async () => find(element => element.nodeName === 'FORM').props.onSubmit({ preventDefault() {} })),
      render: (next: P) => act(async () => root.render(createElement(what, next))),
      choose: (value: string) => act(async () => find(element => element.nodeName === 'INPUT' && element.props.value as unknown === value).props.onChange({})),
      attach: (file: Buffer) => act(async () => find(element => element.props?.id as unknown === 'post-file').props.onChange({ currentTarget: { files: [new File([new Uint8Array(file)], 'a')] } })),
      press: (label: string) => act(async () => find(element => element.nodeName === 'BUTTON' && element.textContent.startsWith(label)).props.onClick({ currentTarget: {} })),
    };
  }

  const posts: object[] = [];
  const staffAnswer = (action: string, data: Record<string, unknown>): [number, object] => {
    if (action === 'session') return [200, { expires: '2027-10-15T00:00:00Z', id: 7, name: 'Dr P', role: 'coordinator' }];
    if (action === 'updates') return [200, { posts: [...posts].reverse(), more: false }];
    if (action === 'update-publish') posts.push({ id: posts.length + 1, version: 1, label: data.label, title: data.title, body: data.body, published_at: '2027-01-01T00:00:00Z',
      edited_at: null, removed_at: null, file: null, history: [] });
    return [200, { saved: true }];
  };

  it('say once that a post is published, also after a second one, and no longer once something else begins', async () => {
    posts.length = 0;
    answer = staffAnswer;
    const desk = await show(UpdatesDesk, { round: 0 });
    for (const title of ['One', 'Two']) {
      await desk.type('post-title', title);
      await desk.type('post-body', 'Text');
      await desk.submit();
      await desk.submit();
      expect([title, desk.count('The post is published.')]).toEqual([title, 1]);
      expect(desk.count('Write a post')).toBe(1);
      expect(desk.value('post-title')).toBe('');
    }
    expect(posts).toHaveLength(2);
    await desk.type('post-title', 'Three');
    expect(desk.count('The post is published.')).toBe(0);
    await desk.press('Remove');
    await desk.press('Remove');
    expect([desk.count('The post is removed.'), desk.count('The post is published.')]).toEqual([1, 0]);
    await desk.press('Edit');
    expect(desk.count('The post is removed.')).toBe(0);
    expect(complaints).toEqual([]);
  });

  it('keep an unfinished post for the same coordinator when the sign-in ends, and for nobody else', async () => {
    posts.length = 0;
    answer = staffAnswer;
    let desk = await show(UpdatesDesk, { round: 0 });
    await desk.type('post-title', 'Half');
    await desk.type('post-body', 'Written');
    desk.close();
    desk = await show(UpdatesDesk, { round: 0 });
    expect([desk.value('post-title'), desk.value('post-body')]).toEqual(['Half', 'Written']);
    await desk.press('Clear');
    expect([desk.value('post-title'), desk.value('post-body')]).toEqual(['', '']);
    await desk.type('post-title', 'Half');
    desk.close();
    answer = (action, data) => action === 'session' ? [200, { expires: '2027-10-15T00:00:00Z', id: 8 }] : staffAnswer(action, data);
    desk = await show(UpdatesDesk, { round: 0 });
    expect([desk.value('post-title'), desk.value('post-body')]).toEqual(['', '']);
  });

  it('drop the text of one coordinator once another has signed in from a second tab, and send whose form it is', async () => {
    posts.length = 0;
    let me = 7;
    const sent: unknown[] = [];
    answer = (action, data) => {
      if (action === 'update-publish') {
        sent.push(data.coordinator);
        return [409, { error: 'Another coordinator has signed in' }]; // As the server does, tested below.
      }
      return action === 'session' ? [200, { expires: '2027-10-15T00:00:00Z', id: me }] : staffAnswer(action, data);
    };
    const desk = await show(UpdatesDesk, { round: 0 });
    await desk.type('post-title', 'Hers');
    await desk.type('post-body', 'Text');
    me = 8;
    await desk.submit();
    await desk.submit();
    expect([sent, desk.count('Another coordinator has signed in'), desk.value('post-title')]).toEqual([[7], 1, 'Hers']);
    await desk.render({ round: 1 });
    expect([desk.value('post-title'), desk.count('unfinished text')]).toEqual(['', 0]);
  });

  it('say that text is back only when some was typed, and drop an old notice when a file is chosen', async () => {
    posts.length = 0;
    answer = staffAnswer;
    const reopened = async (fill: (desk: Awaited<ReturnType<typeof show<{ round: number }>>>) => Promise<unknown>) => {
      const before = await show(UpdatesDesk, { round: 0 });
      await fill(before);
      before.close();
      const after = await show(UpdatesDesk, { round: 0 });
      const said = after.count('Your unfinished text is back');
      after.close();
      return said;
    };
    expect(await reopened(desk => desk.choose('Promotion'))).toBe(0);
    expect(await reopened(async desk => { await desk.type('post-title', 'A'); await desk.type('post-title', ''); })).toBe(0);
    expect(await reopened(desk => desk.type('post-title', 'A'))).toBe(1);
    const desk = await show(UpdatesDesk, { round: 0 });
    await desk.type('post-body', 'Text');
    await desk.submit();
    await desk.submit();
    expect(desk.count('The post is published.')).toBe(1);
    await desk.attach(files.pdf);
    expect(desk.count('The post is published.')).toBe(0);
  });

  it('show a registered delegate without posts that there are none yet, and whose page it is', async () => {
    answer = () => [200, { signedIn: true, view: 'full', email: 'asha@example.org', abstracts: [], updates: { posts: [], more: false },
      registrations: [{ name: 'Dr A', category: 'ISPAE Member', reference: 'ISPAE27-A', registered_at: '2027-01-01T00:00:00Z', payment: 'paid' }] }];
    const mine = await show(MyConferencePage, {});
    expect([mine.count('No updates yet'), mine.count('asha@example.org'), mine.count('Not registered yet')]).toEqual([1, 1, 0]);
    expect(complaints).toEqual([]);
  });

  it('send someone whose earlier payment is not confirmed to the Secretariat, and only those who can pay to the payment', async () => {
    const shown = async (...payments: string[]) => {
      answer = () => [200, { signedIn: true, view: 'limited', email: 'asha@example.org', abstracts: [],
        registrations: payments.map((payment, i) => ({ category: 'ISPAE Member', reference: 'ISPAE27-' + i, payment })) }];
      const mine = await show(MyConferencePage, {});
      return ['Contact the Secretariat about your earlier payment before you pay again.', CONTACTS.secretariat.email!, 'Go to payment'].map(text => mine.count(text));
    };
    expect(await shown('unverified')).toEqual([1, 1, 0]);
    expect(await shown('unverified', 'refunded')).toEqual([1, 1, 0]);
    expect(await shown('pending')).toEqual([0, 0, 1]);
    expect(await shown('unverified', 'pending')).toEqual([1, 1, 1]);
    expect((await shown('refunded'))[2]).toBe(0);
    expect(complaints).toEqual([]);
  });

  it('say what to do when no link arrives, the same for every address', async () => {
    answer = action => [200, action === 'home' ? { signedIn: false } : { asked: true }];
    const mine = await show(MyConferencePage, {});
    vi.stubGlobal('FormData', class { get() { return 'x@example.org'; } });
    await mine.submit();
    expect(mine.count('only a limited number of these emails a day')).toBe(1);
  });
});

const url = localTestDatabase(process.env.TEST_DATABASE_URL);

describe.skipIf(!url)('updates', () => {
  const name = 'ispae_updates_test_' + randomUUID().replaceAll('-', '');
  const origin = 'https://conference.example.org';
  let pool: Pool;
  let coordinator: string;
  let faculty: string;
  let delegate: string;
  const rows = async (query: string, values: unknown[] = []) => (await pool.query(query, values)).rows;
  const hash = (token: string) => createHash('sha256').update(token).digest('hex');
  async function admin(command: string) {
    const client = new Client({ connectionString: url });
    await client.connect();
    await client.query(command);
    await client.end();
  }

  beforeAll(async () => {
    await admin(`CREATE DATABASE ${name}`);
    process.env.DATABASE_URL = Object.assign(new URL(url!), { pathname: '/' + name }).href;
    process.env.ISPAE_ORIGIN = origin;
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    pool.on('error', () => {});
    for (const file of ['db/schema.sql', 'db/payments.sql', 'database/emails.sql', 'database/abstracts.sql', 'database/reviewers.sql',
      'database/abstract-workflow.sql', 'database/abstract-emails.sql', 'database/delegates.sql']) await pool.query(readFileSync(file, 'utf8'));
  });
  afterAll(async () => {
    const { database } = await import('./registerHandler');
    await database().end();
    await pool.end();
    await admin(`DROP DATABASE ${name} WITH (FORCE)`);
  });
  beforeEach(async () => {
    Object.assign(gates, { delegateDashboardOpen: true, abstractPortalOpen: true });
    await pool.query('TRUNCATE registrations, ispae_2027.reviewers, ispae_2027.updates, ispae_2027.delegate_sessions RESTART IDENTITY CASCADE');
    coordinator = await person('coordinator', 'Priya');
    faculty = await person('faculty', 'Faisal');
    await pool.query(`
      INSERT INTO registrations (reference_code, name, email, contact_no, designation, institution, state_city, category, dietary, payment_status)
      VALUES ('ISPAE27-AAAAAAAAAAAAAAAAAAAAAAAA', 'Dr A', 'asha@example.org', '1', 'd', 'i', 's', 'ISPAE Member', 'Veg', 'paid')`);
    delegate = 'd'.repeat(43);
    await pool.query('INSERT INTO ispae_2027.delegate_sessions (token_hash, email) VALUES ($1, $2)', [hash(delegate), 'asha@example.org']);
  });

  async function person(role: string, label: string) {
    const [{ id }] = await rows(`INSERT INTO ispae_2027.reviewers (origin, email, name, role, credential_id, public_key)
      VALUES ($1, $2, $3, $4, $5, '\\x00') RETURNING id`, [origin, label + '@kape.test', 'Dr ' + label, role, randomUUID()]);
    const token = randomUUID();
    await pool.query('INSERT INTO ispae_2027.review_sessions (token_hash, reviewer_id) VALUES ($1, $2)', [hash(token), id]);
    return token;
  }

  async function send(path: 'abstracts' | 'delegates', body: object, cookie: string, get = '', headers: Record<string, string> = {}) {
    const { default: handler } = path === 'abstracts' ? await import('../api/abstracts') : await import('../api/delegates');
    const head: Record<string, unknown> = {};
    let raw: Buffer | string = '';
    const res = { statusCode: 200, setHeader(key: string, value: unknown) { head[key.toLowerCase()] = value; }, end(value: Buffer | string) { raw = value; } };
    const req = { method: get ? 'GET' : 'POST', url: `/api/${path}${get}`, body: get ? undefined : body,
      headers: { 'content-type': 'application/json', host: 'conference.example.org', cookie, ...(get ? {} : { origin }), ...headers } };
    await handler(req as unknown as IncomingMessage, res as unknown as ServerResponse);
    const text = String(raw);
    return { status: res.statusCode, head, raw: raw as Buffer | string, text, body: /^[{[]/.test(text) ? JSON.parse(text) : undefined };
  }
  const staff = (token: string, action: string, data: object = {}) => send('abstracts', { ...data, action }, '__Host-ispae-session=' + token);
  const mine = '__Host-ispae-delegate=';
  const read = (data: object = {}) => send('delegates', { ...data, action: 'updates' }, mine + delegate);
  const open = (id: number, cookie = mine + delegate, headers = {}) => send('delegates', {}, cookie, '?file=' + id, headers);
  /** As the page sends it: with the coordinator whose form it is. */
  const sample = (data: object = {}) => ({ coordinator: 1, request_id: randomUUID(), label: 'Update', title: 'Title', body: 'Text', ...data });
  const publish = async (data: object = {}) => {
    const answer = await staff(coordinator, 'update-publish', sample(data));
    expect([answer.status, answer.text]).toEqual([200, '{"saved":true}']);
    return (await rows('SELECT max(id) AS id FROM ispae_2027.updates'))[0].id as number;
  };
  const actions = ['updates', 'update-publish', 'update-edit', 'update-remove', 'update-file'];

  it('go from a coordinator to the delegates, newest first, and can be edited and removed', async () => {
    const first = await publish({ title: 'First' });
    await publish({ title: 'Offer', label: 'Promotion', body: ' Line 1\r\nLine 2 ' });
    expect((await read()).body.posts).toMatchObject([{ title: 'Offer', label: 'Promotion', body: 'Line 1\nLine 2', edited_at: null }, { title: 'First' }]);
    expect((await staff(coordinator, 'update-edit', { ...sample({ title: 'Better' }), id: first, version: 1 })).status).toBe(200);
    expect((await read()).body.posts[1]).toMatchObject({ title: 'Better', version: 2, edited_at: expect.any(String) });
    expect((await staff(coordinator, 'update-remove', { coordinator: 1, id: first, version: 2 })).status).toBe(200);
    expect((await read()).text).not.toContain('Better');
    const { posts } = (await staff(coordinator, 'updates')).body;
    expect(posts[1]).toMatchObject({ title: 'Better', removed_at: expect.any(String),
      history: [{ event: 'removed', actor: 'Dr Priya', title: 'Better' }, { event: 'edited', title: 'Better' }, { event: 'published', title: 'First', created_at: expect.any(String) }] });
    for (const action of ['update-edit', 'update-remove']) expect((await staff(coordinator, action, { ...sample(), id: first, version: 3 })).status).toBe(409);
  });

  it('refuse a change made from an old copy, and publish a repeated request once', async () => {
    const id = await publish();
    const edits = await Promise.all([1, 2].map(n => staff(coordinator, 'update-edit', { ...sample({ title: 'Edit ' + n }), id, version: 1 })));
    expect(edits.map(answer => answer.status).sort()).toEqual([200, 409]);
    const same = sample();
    await Promise.all([1, 2, 3].map(() => staff(coordinator, 'update-publish', same)));
    expect(await rows('SELECT 1 FROM ispae_2027.updates')).toHaveLength(2);
    expect(await rows("SELECT 1 FROM ispae_2027.update_events WHERE event='published'")).toHaveLength(2);
    // The answer was lost, the text was changed, and the same form is sent again: not to be taken as published.
    for (const change of [{ title: 'Changed' }, { body: 'Changed' }, { label: 'Promotion' }, { file: files.png.toString('base64') }]) {
      const answer = await staff(coordinator, 'update-publish', { ...same, ...change });
      expect([change, answer.status, answer.body.error]).toEqual([change, 409, expect.stringContaining('already published')]);
    }
    expect(await rows('SELECT 1 FROM ispae_2027.updates')).toHaveLength(2);
  });

  it('come ten at a time, and never with a file', async () => {
    for (let i = 1; i <= 23; i++) await publish({ title: 'Post ' + i, ...(i === 23 && { file: files.pdf.toString('base64') }) });
    for (const ask of [(data: object) => read(data), (data: object) => staff(coordinator, 'updates', data)]) {
      const pages = [(await ask({})).body];
      while (pages.at(-1).more) pages.push((await ask({ before: pages.at(-1).posts.at(-1).id })).body);
      expect(pages.map(page => page.posts.length)).toEqual([10, 10, 3]);
      expect(pages.flatMap(page => page.posts.map((post: { title: string }) => post.title))).toEqual(Array.from({ length: 23 }, (_, i) => 'Post ' + (23 - i)));
      expect(pages[0].posts[0].file).toEqual({ format: 'pdf', size: files.pdf.length });
      expect(JSON.stringify(pages)).not.toContain(files.pdf.toString('base64'));
      expect((await ask({ before: '1 OR 1=1' })).status).toBe(400);
    }
  });

  it('give each file with a fixed type, and no other guess, page or shared copy', async () => {
    const types = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
    for (const [format, file] of Object.entries(files)) {
      const id = await publish({ file: file.toString('base64'), name: 'evil.html', format: 'html', type: 'text/html' });
      const answer = await open(id);
      expect(Buffer.compare(answer.raw as Buffer, file)).toBe(0);
      expect(answer.head).toMatchObject({
        'content-type': types[format as keyof typeof types], 'x-content-type-options': 'nosniff', vary: 'Cookie',
        'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin',
        'content-disposition': `${format === 'pdf' ? 'attachment' : 'inline'}; filename="ISPAE-2027-update-${id}.${format}"`,
        'cache-control': format === 'pdf' ? 'no-store' : 'private, max-age=3600',
      });
      expect((await staff(coordinator, 'update-file', { id })).body).toEqual({ format, file: file.toString('base64') });
    }
  });

  it('refuse every other kind of file, and one that is renamed or too large', async () => {
    for (const [kind, file] of Object.entries(refusedFiles)) {
      const answer = await staff(coordinator, 'update-publish', sample({ file: file.toString('base64'), name: 'picture.png', format: 'png', type: 'image/png' }));
      expect([kind, answer.status]).toEqual([kind, 400]);
    }
    for (const file of [null, 5, {}, '']) expect((await staff(coordinator, 'update-publish', sample({ file }))).status).toBe(400);
    expect(await rows('SELECT 1 FROM ispae_2027.updates')).toEqual([]);
  });

  it('give no file to someone signed out, from another website, or of a removed post', async () => {
    const id = await publish({ file: files.png.toString('base64') });
    expect((await open(id)).status).toBe(200);
    expect((await open(id, '')).status).toBe(401);
    expect((await open(id, '__Host-ispae-session=' + coordinator)).status).toBe(401);
    expect((await open(id, mine + delegate, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect((await open(id, mine + delegate, { host: 'evil.example' })).status).toBe(403);
    await staff(coordinator, 'update-remove', { coordinator: 1, id, version: 1 });
    const gone = await open(id);
    expect([gone.status, gone.head['content-type']]).toEqual([404, 'application/json; charset=utf-8']);
    for (const wrong of [0, -1, 1.5, NaN, 99999999999]) expect((await open(wrong)).status).toBe(400);
  });

  it('keep, replace or drop the file when a post is edited, and record which', async () => {
    const id = await publish({ file: files.png.toString('base64') });
    const edit = (version: number, data: object) => staff(coordinator, 'update-edit', { ...sample(data), id, version });
    const format = async () => (await rows('SELECT format FROM ispae_2027.updates'))[0].format;
    await edit(1, {});
    expect(await format()).toBe('png');
    await edit(2, { file: files.pdf.toString('base64') });
    expect(await format()).toBe('pdf');
    await edit(3, { remove_file: true });
    expect(await format()).toBeNull();
    const hashes = (await rows('SELECT file_sha256 FROM ispae_2027.update_events ORDER BY id')).map(row => row.file_sha256);
    expect(hashes).toEqual([hash2(files.png), hash2(files.png), hash2(files.pdf), null]);
  });
  const hash2 = (file: Buffer) => createHash('sha256').update(file).digest('hex');

  it('need a label, a title and a text within their limits', async () => {
    for (const wrong of [{ label: 'News' }, { title: ' ' }, { title: 'x'.repeat(151) }, { body: '' }, { body: 'x'.repeat(5001) }, { body: 'a\0b' }, { title: 5 }, { request_id: 'x' }]) {
      expect([wrong, (await staff(coordinator, 'update-publish', sample(wrong))).status]).toEqual([wrong, 400]);
    }
    await publish({ title: 'x'.repeat(150), body: 'x'.repeat(5000) });
  });

  // ---------- Who may not ----------

  it('are closed to faculty, strangers and delegates', async () => {
    const id = await publish({ file: files.png.toString('base64') });
    for (const action of actions) {
      const data = { ...sample({ title: 'Intruder' }), id, version: 1 };
      expect([action, (await staff(faculty, action, data)).status]).toEqual([action, 403]);
      expect([action, (await staff('', action, data)).status]).toEqual([action, 401]);
      expect([action, (await staff(delegate, action, data)).status]).toEqual([action, 401]);
      expect([action, (await send('abstracts', { ...data, action }, mine + delegate)).status]).toEqual([action, 401]);
    }
    expect(await rows('SELECT title, version, removed_at FROM ispae_2027.updates')).toEqual([{ title: 'Title', version: 1, removed_at: null }]);
  });

  it('a delegate session opens no staff action at all', async () => {
    const source = readFileSync('api/abstracts.ts', 'utf8');
    const staffActions = [...source.slice(source.indexOf('function staffAction')).matchAll(/case '([\w-]+)'/g)].map(match => match[1]);
    expect(staffActions.length).toBeGreaterThan(14);
    for (const action of [...staffActions, ...actions]) {
      for (const cookie of [mine + delegate, '__Host-ispae-session=' + delegate]) {
        expect([action, (await send('abstracts', { action, id: 1, version: 1 }, cookie)).status]).toEqual([action, 401]);
      }
    }
  });

  it('are refused to a coordinator from the moment of deactivation or a change of role', async () => {
    const id = await publish();
    await pool.query("UPDATE ispae_2027.reviewers SET role='faculty' WHERE name='Dr Priya'");
    expect((await staff(coordinator, 'update-remove', { coordinator: 1, id, version: 1 })).status).toBe(403);
    await pool.query("UPDATE ispae_2027.reviewers SET role='coordinator', active=false, credential_id=NULL, public_key=NULL WHERE name='Dr Priya'");
    for (const action of actions) expect([action, (await staff(coordinator, action, { ...sample(), id, version: 1 })).status]).toEqual([action, 401]);
  });

  it('check the role again inside each change, for a deactivation after sign-in was checked', async () => {
    const { updateAction } = await import('./updates');
    const id = await publish({ file: files.png.toString('base64') });
    const [{ id: person }] = await rows("SELECT id FROM ispae_2027.reviewers WHERE name='Dr Priya'");
    await pool.query("UPDATE ispae_2027.reviewers SET active=false, credential_id=NULL, public_key=NULL WHERE id=$1", [person]);
    const me = { id: person, name: 'Dr Priya', role: 'coordinator' as const, origin };
    for (const action of ['update-publish', 'update-edit', 'update-remove', 'update-file']) {
      await expect(updateAction(pool, me, { ...sample(), action, id, version: 1 })).rejects.toMatchObject({ status: action === 'update-file' ? 404 : 403 });
    }
    expect(await updateAction(pool, me, { action: 'updates' })).toEqual({ posts: [], more: false });
  });

  it('are refused before the database is touched while the switch is off', async () => {
    gates.delegateDashboardOpen = false;
    const queries = [vi.spyOn(Pool.prototype, 'query'), vi.spyOn(Pool.prototype, 'connect')];
    for (const action of actions) expect([action, (await staff(coordinator, action, sample())).status]).toEqual([action, 503]);
    for (const query of queries) { expect(query).not.toHaveBeenCalled(); query.mockRestore(); }
    expect((await staff(coordinator, 'list')).status).toBe(200);
    expect(['update', 'updates', 'update-file', 'updated', 'list', undefined].map(isUpdateAction)).toEqual([true, true, true, false, false, false]);
  });

  it('are refused when the form belongs to another coordinator than the one signed in now', async () => {
    const id = await publish();
    const second = await person('coordinator', 'Second');
    for (const action of ['update-publish', 'update-edit', 'update-remove']) {
      for (const owner of [{}, { coordinator: undefined }]) {
        const answer = await staff(second, action, { ...sample(owner), id, version: 1 });
        expect([action, answer.status, answer.body.error]).toEqual([action, 409, expect.stringContaining('Another coordinator')]);
      }
    }
    expect(await rows('SELECT actor_name FROM ispae_2027.update_events')).toEqual([{ actor_name: 'Dr Priya' }]);
  });

  it('do not stop abstract work when their tables are missing', async () => {
    await pool.query(readFileSync('database/delegates-rollback.sql', 'utf8'));
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await staff(coordinator, 'updates')).status).toBe(503);
    for (const action of ['list', 'faculty', 'emails']) expect((await staff(coordinator, action)).status).toBe(200);
    expect(said.mock.calls.flat().join(' ')).toBe('Abstract request failed. 42P01');
    said.mockRestore();
    await pool.query(readFileSync('database/delegates.sql', 'utf8'));
  });
});
