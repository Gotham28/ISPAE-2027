import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EVENT_FACTS } from './event';
import { eventData, headFor, PAGES, pageHtml, robotsTxt, sitemapXml, staticText } from './seo';

const template = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const PUBLIC = ['/', '/programme', '/workshops', '/pet', '/faculty', '/venue', '/venue/udayasamudra', '/abstracts', '/about', '/register', '/contact', '/terms'];

describe('page table', () => {
  it('lists exactly the public pages, each with its own title and description', () => {
    expect(Object.keys(PAGES).sort()).toEqual([...PUBLIC].sort());
    const pages = Object.values(PAGES);
    expect(new Set(pages.map(page => page.title)).size).toBe(PUBLIC.length);
    expect(new Set(pages.map(page => page.description)).size).toBe(PUBLIC.length);
    for (const page of pages) {
      expect(page.title).toContain('2027');
      expect(page.title.length).toBeLessThanOrEqual(65);
      expect(page.description.length).toBeGreaterThan(50);
    }
  });

  it('keeps private and unknown addresses out of search', () => {
    for (const path of ['/payments-admin', '/abstracts/presenter', '/my-conference', '/made-up', '/constructor']) {
      expect(headFor(path)).toMatchObject({ canonical: null, index: false });
    }
    expect(headFor('/contact')).toMatchObject({ canonical: 'https://ispae2027.com/contact', index: true });
    expect(headFor('/venue/').canonical).toBe('https://ispae2027.com/venue');
    expect(headFor('/').canonical).toBe('https://ispae2027.com/');
  });
});

describe('static page text', () => {
  it('leaves out forms, which would send what is typed in the address without JavaScript', () => {
    const html = staticText('<h1>A</h1><form class="x"><input name="title"/>\n<button type="submit">Save</button></form><p>B</p><form></form>');
    expect(html).not.toMatch(/<form|<input|submit/);
    expect(html.match(/needs JavaScript/g)).toHaveLength(2);
    expect(html).toContain('<h1>A</h1>');
    expect(html).toContain('<p>B</p>');
  });

  it('starts no download and holds no stopped clock', () => {
    const html = staticText('<link rel="preload" as="image" href="/a.jpg"/><video src="/b.mp4"></video><iframe src="/c"></iframe><img src="/d.jpg"/><img loading="eager" src="/e.jpg"/><dl class="countdown-clock"><dd>12</dd></dl>');
    expect(html).toBe('<img loading="lazy" src="/d.jpg"/><img loading="lazy" src="/e.jpg"/>');
  });
});

describe('generated files', () => {
  it('writes one title, description and canonical into each page', () => {
    for (const path of PUBLIC) {
      const html = pageHtml(template, path, '<h1>Text $& here</h1>');
      expect(html.match(/<title>/g)).toHaveLength(1);
      expect(html.match(/name="description"/g)).toHaveLength(1);
      expect(html.match(/rel="canonical"/g)).toHaveLength(1);
      expect(html).toContain('<h1>Text $& here</h1>');
      expect(html).not.toContain('noindex');
    }
    expect(pageHtml(template, '/', '')).toContain('PET School: 12–15 October 2027');
  });

  it('marks private and missing pages noindex, with no canonical', () => {
    for (const path of ['/payments-admin', '/abstracts/presenter', '/my-conference', '/404']) {
      const html = pageHtml(template, path, '');
      expect(html).toContain('<meta name="robots" content="noindex"');
      expect(html).not.toContain('rel="canonical"');
      expect(html).toContain('<div id="root"></div>');
    }
  });

  it('puts event details on the home page only, from the confirmed facts', () => {
    const json = pageHtml(template, '/', '').match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1];
    expect(JSON.parse(json!)).toEqual(eventData());
    expect(eventData()).toMatchObject({ startDate: '2027-10-15', endDate: '2027-10-17', organizer: { name: EVENT_FACTS.hosts } });
    expect(JSON.stringify(eventData())).not.toMatch(/offers|price|performer/);
    expect(pageHtml(template, '/venue', '')).not.toContain('ld+json');
  });

  it('lists every public page in the sitemap and no other address', () => {
    const listed = [...sitemapXml().matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
    expect(listed.sort()).toEqual(PUBLIC.map(path => 'https://ispae2027.com' + path).sort());
    expect(robotsTxt()).toBe('User-agent: *\nAllow: /\n\nSitemap: https://ispae2027.com/sitemap.xml\n');
  });
});
