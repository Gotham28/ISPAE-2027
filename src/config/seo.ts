// What search engines and link previews see: one title and description for each public page, and the files built from
// them after the build (scripts/prerender.ts). Facts come from EVENT_FACTS; add no date, fee or name here.
import { HOTEL_PAGE_PUBLISHED, HOTEL_PATH } from '../data/hotel';
import { EVENT_FACTS, EVENT_GATES } from './event';

export const SITE_ORIGIN = 'https://ispae2027.com';
const MEETING = '10th ISPAE Biennial Meeting 2027';
const SHARE_IMAGE = SITE_ORIGIN + '/images/ispae-2027-poster.jpg';
const { meetingDates, petDates, petVenue, venueShort, venueFull, hosts, meetingStartIso } = EVENT_FACTS;

interface PageText { title: string; description: string }

/** Every address that belongs in search results. Private pages are left out, so they get noindex. */
export const PAGES: Record<string, PageText> = {
  '/': {
    title: `${MEETING} | Kovalam, Keralam`,
    description: `Official portal for the ${MEETING} (${meetingDates}, ${venueShort}), hosted by ${hosts}. PET School: ${petDates}, ${petVenue}.`,
  },
  '/programme': {
    title: 'Scientific Programme | ISPAE 2027',
    description: `Scientific programme of the ${MEETING}, ${meetingDates} at ${venueShort}.`,
  },
  '/workshops': {
    title: 'Workshops | ISPAE 2027',
    description: `Workshops at the ${MEETING} in Kovalam, Keralam. Details will be announced here.`,
  },
  '/pet': {
    title: 'PET School: Pediatric Endocrinology Training | ISPAE 2027',
    description: `Three-day residential Pediatric Endocrinology Training organised by ISPAE, ${petDates} at ${petVenue}.`,
  },
  '/faculty': {
    title: 'Faculty & Committee | ISPAE 2027',
    description: `The organising committees and faculty of the ${MEETING}, hosted by ${hosts}.`,
  },
  '/venue': {
    title: 'Venue, Stay & Travel | ISPAE 2027 Kovalam',
    description: `How to reach ${venueShort}, where to stay nearby and what to see around Thiruvananthapuram during ISPAE 2027.`,
  },
  ...(HOTEL_PAGE_PUBLISHED && {
    [HOTEL_PATH]: {
      title: 'Hotel Udayasamudra, Kovalam | ISPAE 2027 venue',
      description: `Rooms, halls, dining and the beach at ${venueShort}, the venue of the ${MEETING}.`,
    },
  }),
  '/abstracts': {
    title: 'Abstract Guidelines | ISPAE 2027',
    description: `${EVENT_GATES.abstractGuidelinesPublished ? 'Abstract' : 'Draft abstract'} guidelines for the ${MEETING}: categories, format and updates from the organisers.`,
  },
  '/about': {
    title: 'About ISPAE and the Meeting | ISPAE 2027',
    description: `About the Indian Society for Pediatric and Adolescent Endocrinology and its ${MEETING} in Kovalam.`,
  },
  '/register': {
    title: 'Registration | ISPAE 2027',
    description: `Delegate registration for the ${MEETING}, ${meetingDates} at ${venueShort}.`,
  },
  '/contact': {
    title: 'Contact | ISPAE 2027',
    description: `Phone numbers and address of the Conference Secretariat of the ${MEETING}, hosted by ${hosts}.`,
  },
  '/terms': {
    title: 'Terms and Conditions | ISPAE 2027',
    description: `Terms and conditions for registering for the ${MEETING} in Kovalam, Keralam.`,
  },
};

const HIDDEN_TITLES: Record<string, string> = {
  '/payments-admin': 'Payments | ISPAE 2027',
  '/abstracts/presenter': 'Presenter Registration | ISPAE 2027',
  '/my-conference': 'My Conference | ISPAE 2027',
};

export function headFor(address: string): PageText & { canonical: string | null; index: boolean } {
  const path = address.replace(/\/+$/, '') || '/';
  if (Object.hasOwn(PAGES, path)) return { ...PAGES[path], canonical: SITE_ORIGIN + path, index: true };
  const title = Object.hasOwn(HIDDEN_TITLES, path) ? HIDDEN_TITLES[path] : 'Page not found | ISPAE 2027';
  return { title, description: PAGES['/'].description, canonical: null, index: false };
}

/** Keeps the head right while visitors move between pages without a reload. */
export function applyHead(address: string) {
  const { title, description, canonical, index } = headFor(address);
  const set = (selector: string, tag: 'meta' | 'link', attribute: string, value: string | null) => {
    let element = document.head.querySelector(selector);
    if (value === null) return element?.remove();
    if (!element) {
      element = document.createElement(tag);
      const [, name, content] = selector.match(/\[(\w+)="([^"]+)"\]/)!;
      element.setAttribute(name, content);
      document.head.append(element);
    }
    element.setAttribute(attribute, value);
  };
  document.title = title;
  set('meta[name="description"]', 'meta', 'content', description);
  set('meta[name="robots"]', 'meta', 'content', index ? null : 'noindex');
  set('link[rel="canonical"]', 'link', 'href', canonical);
  set('meta[property="og:title"]', 'meta', 'content', title);
  set('meta[property="og:description"]', 'meta', 'content', description);
  set('meta[property="og:url"]', 'meta', 'content', canonical);
}

/** The meeting as schema.org describes an event. Confirmed facts only: no fees, speakers or abstract dates. */
export function eventData() {
  const [venue, ...place] = venueFull.split(', ');
  const lastDay = meetingDates.match(/–(\d+) /)![1].padStart(2, '0');
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: MEETING,
    startDate: meetingStartIso.slice(0, 10),
    endDate: meetingStartIso.slice(0, 8) + lastDay,
    location: { '@type': 'Place', name: venue, address: place.join(', ') },
    organizer: { '@type': 'Organization', name: hosts, url: SITE_ORIGIN + '/about' },
    image: [SHARE_IMAGE],
    description: PAGES['/'].description,
    url: SITE_ORIGIN + '/',
  };
}

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** A rendered page as text for readers without JavaScript. Hidden from everyone else, so nothing in it may start a download. */
export const staticText = (html: string) => html
  .replace(/<link rel="preload"[^>]*>/g, '')
  .replace(/<(video|iframe)\b[^>]*>.*?<\/\1>/gs, '')
  .replace(/<img ([^>]*)>/g, (_, attributes: string) => `<img loading="lazy" ${attributes.replace(/\bloading="\w+" ?/, '')}>`)
  // A countdown that stands still would be wrong from the next second.
  .replace(/<dl class="countdown-clock".*?<\/dl>/s, '')
  // Without the app a form would put what is typed into the address, and so into server logs.
  .replace(/<form\b.*?<\/form>/gs, '<p>This form needs JavaScript. Please turn it on in your browser to continue.</p>');

/**
 * One finished HTML file. `body` is the page's own text, for readers without JavaScript. Everyone else gets the app:
 * the text stays hidden from the first paint, and the app replaces it.
 */
export function pageHtml(template: string, path: string, body: string) {
  const { title, description, canonical, index } = headFor(path);
  const head = [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}" />`,
    index ? '' : '<meta name="robots" content="noindex" />',
    canonical && `<link rel="canonical" href="${canonical}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="ISPAE 2027" />',
    `<meta property="og:title" content="${escape(title)}" />`,
    `<meta property="og:description" content="${escape(description)}" />`,
    canonical && `<meta property="og:url" content="${canonical}" />`,
    `<meta property="og:image" content="${SHARE_IMAGE}" />`,
    '<meta name="twitter:card" content="summary" />',
    path === '/' && `<script type="application/ld+json">${JSON.stringify(eventData()).replaceAll('<', '\\u003c')}</script>`,
    body && "<script>document.documentElement.classList.add('js')</script><style>.js .static-page{display:none}</style>",
  ].filter(Boolean).join('\n    ');
  const root = '<div id="root"></div>';
  if (!template.includes(root)) throw new Error('index.html has no empty root element.');
  return template
    .replace(/\s*<meta\s+name="description"[^>]*>/, '')
    .replace(/<title>[^<]*<\/title>/, () => head)
    .replace(root, () => (body ? `<div id="root"><div class="static-page">${body}</div></div>` : root));
}

export const sitemapXml = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Object.keys(PAGES).map(path => `  <url><loc>${SITE_ORIGIN}${path}</loc></url>`).join('\n')}
</urlset>
`;

export const robotsTxt = () => `User-agent: *\nAllow: /\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
