import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const code = html.match(/<script id="start-guard">([\s\S]*?)<\/script>/)![1];

const SCRIPT = { tagName: 'SCRIPT', type: 'module' };
const STYLES = { tagName: 'LINK', rel: 'stylesheet' };

/** Runs the inline script in a stand-in page. `stored` carries over between loads, as the tab's storage does. */
function openPage(stored: Map<string, string>, connection = {}, blocked = false) {
  const window = new EventTarget();
  const failures: ((event: { target: object }) => void)[] = [];
  const classes = new Set(['js']);
  const reload = vi.fn();
  const navigator = { onLine: true, connection };
  const document = {
    documentElement: { classList: { remove: (name: string) => classes.delete(name) } },
    addEventListener: (_type: string, listener: (event: { target: object }) => void) => failures.push(listener),
  };
  const refuse = () => { throw new Error('blocked'); };
  const sessionStorage = {
    getItem: blocked ? refuse : (key: string) => stored.get(key) ?? null,
    setItem: blocked ? refuse : (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  };
  new Function('window', 'document', 'navigator', 'sessionStorage', 'location', code)(window, document, navigator, sessionStorage, { reload });
  return {
    reload, navigator, window,
    plain: () => !classes.has('js'),
    fail: (target: object) => failures.forEach(listener => listener({ target })),
    start: () => window.dispatchEvent(new Event('ispae-started')),
  };
}

describe('start guard', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('comes before everything the page downloads', () => {
    expect(html.indexOf('start-guard')).toBeLessThan(html.indexOf('<link'));
    expect(html.indexOf('start-guard')).toBeLessThan(html.indexOf('type="module"'));
  });

  it.each([SCRIPT, STYLES])('shows the plain page at once and loads again, twice at most: %o', (target) => {
    const stored = new Map<string, string>();
    for (const wait of [1000, 5000]) {
      const page = openPage(stored);
      page.fail(target);
      page.fail(target);
      expect(page.plain()).toBe(true);
      vi.advanceTimersByTime(wait - 1);
      expect(page.reload).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(page.reload).toHaveBeenCalledTimes(1);
      vi.clearAllTimers();
    }
    const last = openPage(stored);
    last.fail(target);
    vi.advanceTimersByTime(120_000);
    expect(last.plain()).toBe(true);
    expect(last.reload).not.toHaveBeenCalled();
  });

  it('ignores a picture that fails', () => {
    const page = openPage(new Map());
    page.fail({ tagName: 'IMG' });
    vi.advanceTimersByTime(7999);
    expect(page.plain()).toBe(false);
    expect(page.reload).not.toHaveBeenCalled();
  });

  it('shows the plain page after 8 seconds and loads again after 21 when nothing arrives', () => {
    const page = openPage(new Map());
    vi.advanceTimersByTime(8000);
    expect(page.plain()).toBe(true);
    vi.advanceTimersByTime(12_999);
    expect(page.reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it('gives a slow connection all the time it needs', () => {
    for (const connection of [{ effectiveType: '2g' }, { effectiveType: 'slow-2g' }, { saveData: true }]) {
      const page = openPage(new Map(), connection);
      vi.advanceTimersByTime(120_000);
      expect(page.plain()).toBe(true);
      expect(page.reload).not.toHaveBeenCalled();
    }
  });

  it('does nothing once the site has started, and later forgets the earlier tries', () => {
    const stored = new Map([['ispae-load-tries', '1']]);
    const page = openPage(stored);
    page.start();
    vi.advanceTimersByTime(59_999);
    expect(stored.size).toBe(1);
    vi.advanceTimersByTime(1);
    expect(stored.size).toBe(0);
    expect(page.plain()).toBe(false);
    expect(page.reload).not.toHaveBeenCalled();
  });

  it('loads again when a page of its own fails later', () => {
    const page = openPage(new Map());
    page.start();
    page.window.dispatchEvent(new Event('vite:preloadError'));
    vi.advanceTimersByTime(1000);
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it('waits for the connection to return', () => {
    const page = openPage(new Map());
    page.navigator.onLine = false;
    page.fail(SCRIPT);
    vi.advanceTimersByTime(60_000);
    expect(page.reload).not.toHaveBeenCalled();
    page.window.dispatchEvent(new Event('online'));
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it('never reloads when it cannot count the tries', () => {
    const page = openPage(new Map(), {}, true);
    page.fail(SCRIPT);
    vi.advanceTimersByTime(120_000);
    expect(page.plain()).toBe(true);
    expect(page.reload).not.toHaveBeenCalled();
  });
});
