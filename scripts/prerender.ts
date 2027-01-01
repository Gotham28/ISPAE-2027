// Runs after `vite build`. Writes an HTML file for every address, with that page's own title and text in it, plus
// 404.html, sitemap.xml and robots.txt. Hosts serve these as they are: an address without a file is a real 404.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { PAGES, pageHtml, robotsTxt, sitemapXml, staticText } from '../src/config/seo';

// Some modules look at the browser as they load. This stands in for one that asks for reduced motion.
Object.assign(globalThis, {
  window: Object.assign(new EventTarget(), {
    innerWidth: 1280, innerHeight: 800, scrollY: 0, location: { pathname: '/', hash: '' },
    matchMedia: (query: string) => ({ matches: query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} }),
  }),
  document: { documentElement: {}, querySelector: () => null },
});
const { StaticPage } = await import('../src/App');

const dist = 'dist';
const template = readFileSync(join(dist, 'index.html'), 'utf8');

async function pageText(path: string) {
  const { prelude } = await prerender(createElement(StaticPage, { path }), {
    onError(error) { throw error; },
  });
  const html = staticText(await new Response(prelude).text());
  if (!/<h1[ >]/.test(html)) throw new Error(`${path}: the page has no heading.`);
  if (/<script|<template|<form|"\/src\//.test(html)) throw new Error(`${path}: the page did not finish as plain HTML.`);
  return html;
}

function write(file: string, text: string) {
  const target = join(dist, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
}

const withText = Object.keys(PAGES);
for (const path of withText) {
  write(join(path, 'index.html'), pageHtml(template, path, await pageText(path)));
}
for (const path of ['/payments-admin', '/abstracts/presenter', '/my-conference']) {
  write(join(path, 'index.html'), pageHtml(template, path, ''));
}
write('404.html', pageHtml(template, '/404', await pageText('/404')));
write('sitemap.xml', sitemapXml());
write('robots.txt', robotsTxt());
console.log(`Wrote ${withText.length + 4} pages, sitemap.xml and robots.txt.`);
