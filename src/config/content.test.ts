import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tba } from '../components/Tba';
import { PetPage } from '../pages/PetPage';
import { TermsPage } from '../pages/TermsPage';
import { abstractCategories, abstractPortalOpen, authorError, indianDate, indianDay, presentBy, presenterDateOver, submissionSwitchOpen } from '../data/abstracts';
import { delegateDashboardOpen } from '../data/updates';
import * as conference from '../data/conference';
import * as landing from '../data/landing';
import { ABSTRACT_NOTIFY_BY_ISO, ABSTRACTS_PER_AUTHOR, EVENT_GATES, PRESENTER_DEADLINE_ISO, PRESENTER_REMINDER_DATES } from './event';
import { CONTENT_COLLECTIONS, CONTENT_REGISTRY } from './provenance';

vi.mock('../components/useFlyIn', () => ({ useFlyIn: () => undefined }));
vi.mock('../components/MotionToggle', () => ({ useMotionPaused: () => false }));

describe('gate driven public content', () => {
  it('shows PET School dates and venue and keeps eligibility and fees open', () => {
    const page = renderToStaticMarkup(createElement(PetPage));
    expect(page).toContain('Three-day residential programme');
    expect(page).toContain('Eligibility and fees will be announced once confirmed.');
    expect(page).toContain('12–15 October 2027');
    expect(page).toContain('Poovar Island Resort, Poovar');
    expect(page).not.toMatch(/₹|INR/);
  });

  it('takes its public state from the canonical gates', () => {
    expect(landing.REGISTER_CTA_LABEL).toBe(EVENT_GATES.registrationOpen ? 'Register Now' : 'Registration updates');
    expect(landing.TARIFFS.published).toBe(EVENT_GATES.tariffsPublished);
    expect(EVENT_GATES).toMatchObject({ tariffsPublished: true, registrationOpen: true, termsPublished: true });
    expect(abstractPortalOpen()).toBe(EVENT_GATES.abstractPortalOpen);
    expect(submissionSwitchOpen()).toBe(EVENT_GATES.abstractPortalOpen && EVENT_GATES.abstractSubmissionsOpen);
  });

  it('publishes the registration link, fee information and cancellation contact together', () => {
    expect(landing.REGISTER_CTA_LABEL).toBe('Register Now');
    expect(landing.TERMS.draft).toBe(false);
    const page = renderToStaticMarkup(createElement(TermsPage));
    expect(page).toContain('Cancellation and refunds');
    expect(page).toContain(conference.SECRETARIAT_CONTACT.phone);
    expect(page).toContain('Early bird fees include GST.');
    expect(page).not.toContain('The refund schedule will be published');
  });

  it('takes no abstracts while the portal is closed, whatever the other switch says', () => {
    const gates = EVENT_GATES as { abstractPortalOpen: boolean; abstractSubmissionsOpen: boolean };
    const before = { ...gates };
    try {
      Object.assign(gates, { abstractPortalOpen: false, abstractSubmissionsOpen: true });
      expect(submissionSwitchOpen()).toBe(false);
      gates.abstractPortalOpen = true;
      expect(submissionSwitchOpen()).toBe(true);
    } finally {
      Object.assign(gates, before);
    }
  });

  it('keeps the abstract portal and new submissions closed until the opening step', () => {
    expect(EVENT_GATES).toMatchObject({ abstractPortalOpen: false, abstractSubmissionsOpen: false });
  });

  it('keeps the delegate page and its updates off until the opening step', () => {
    expect(EVENT_GATES.delegateDashboardOpen).toBe(false);
    expect(delegateDashboardOpen()).toBe(false);
  });

  it('allows a presenter and up to five co-authors', () => {
    expect(authorError('A\nB\nC\nD\nE\nF\n')).toBe('');
    expect(authorError('A\nB\nC\nD\nE\nF\nG')).toContain('five co-authors');
  });

  it('uses the six abstract headings in order', () => {
    expect(landing.ABSTRACT_GUIDELINES.structure.map(s => s.heading)).toEqual([
      'Introduction', 'Aims', 'Methods', 'Results', 'Discussion', 'Conclusion',
    ]);
  });

  it('offers the same abstract categories as the guidelines', () => {
    expect(abstractCategories).toEqual(landing.ABSTRACT_GUIDELINES.categories.map(c => `${c.code}. ${c.title}`));
  });

  it('gives presenters the date that the server uses, wherever it is published', () => {
    const date = landing.ABSTRACT_GUIDELINES.presenterRegistration;
    expect(date).toBe('15 September 2027');
    expect(date).toBe(indianDate(presentBy(null)));
    const end = Date.parse(PRESENTER_DEADLINE_ISO);
    expect([presenterDateOver(null, end), presenterDateOver(null, end + 1)]).toEqual([false, true]);
    const published = JSON.stringify([landing.ABSTRACT_GUIDELINES, landing.TERMS]);
    expect(new Set(published.match(/\d+ September 2027/g))).toEqual(new Set([date]));
    // Reminders go out after the decisions and while there is still time.
    for (const day of PRESENTER_REMINDER_DATES) {
      expect(day > indianDay(Date.parse(ABSTRACT_NOTIFY_BY_ISO)) && day < indianDay(end)).toBe(true);
    }
  });

  describe('abstract guidelines', () => {
    afterEach(() => {
      vi.doUnmock('./event');
      vi.resetModules();
    });

    /** Everything public that follows the switch, loaded with the switch in that position. All other switches as they are. */
    async function publicText(published: boolean, portal = false) {
      vi.resetModules();
      vi.doMock('./event', async original => {
        const event = await original<typeof import('./event')>();
        return { ...event, EVENT_GATES: { ...event.EVENT_GATES, abstractGuidelinesPublished: published, abstractPortalOpen: portal } };
      });
      const [page, faq, terms] = await Promise.all([import('../pages/AbstractsPage'), import('../data/conference'), import('../data/landing')]);
      return {
        page: renderToStaticMarkup(createElement(page.AbstractsPage, { onNavigate: () => undefined })),
        faq: faq.FAQ_ITEMS.find(item => item.id === 'registration-abstracts')!.answer,
        terms: terms.TERMS.sections.find(section => section.heading === 'Abstracts and presentations')!.items.join(' '),
        draft: terms.ABSTRACT_GUIDELINES.draft,
      };
    }
    const pdfLinks = (page: string) => page.match(/href="[^"]*\.pdf"/g) ?? [];
    /** The dates as the page writes them, each with what follows it. */
    const dates = (page: string) => [...page.matchAll(/\d{1,2} (?:March|August|September) 2027(?:, 11:59 PM \(IST\))?(.{0,14})/g)];

    it('stay a draft until the Scientific Committee approves them in writing, as their record says', () => {
      expect(ABSTRACTS_PER_AUTHOR).toBe(2);
      expect(EVENT_GATES.abstractGuidelinesPublished).toBe(false);
      expect(landing.ABSTRACT_GUIDELINES.draft).toBe(true);
      expect(CONTENT_REGISTRY.ABSTRACT_GUIDELINES.approval).toBe('draft');
    });

    it('as a draft: say so on every layout, promise nothing, and label every date', async () => {
      const closed = await publicText(false);
      expect(closed.draft).toBe(true);
      expect(closed.page).toContain('Submissions are currently closed. The dates and requirements on this page are provisional until the Scientific Committee confirms them.');
      expect(closed.page).toContain('Draft guidelines for planning only.');
      expect(closed.page).toContain('Submissions are closed.');
      expect(closed.page).not.toMatch(/Late submissions will not be accepted|You can already/);
      const open = await publicText(false, true);
      expect(open.page).toContain('These guidelines are a draft and will be confirmed by the Scientific Committee.');
      for (const { page, faq, terms } of [closed, open]) {
        expect(page.match(/role="note"/g)).toHaveLength(1);
        expect(pdfLinks(page)).toHaveLength(2);
        // Kept, not removed: the milestones table still has all four.
        const table = page.slice(page.indexOf('id="important-dates"'), page.indexOf('</table>'));
        expect(dates(table)).toHaveLength(4);
        expect(dates(page).length).toBeGreaterThan(8);
        for (const [text, after] of dates(page)) expect([text, after.startsWith(' (provisional)')]).toEqual([text, true]);
        expect(faq).toContain('pending Scientific Committee confirmation');
        expect(faq).not.toMatch(/anyone can submit/i);
        expect(terms).toContain('pending Scientific Committee confirmation');
        expect(terms).not.toMatch(/\d{4}|must be registered/);
      }
    });

    it('as a draft: label the short form of the deadline too, once each', async () => {
      vi.resetModules();
      const { dated } = await import('../pages/AbstractsPage');
      expect(dated('Abstract submission closed on 15 August 2027.')).toBe('Abstract submission closed on 15 August 2027 (provisional).');
      expect(dated('From 1 March 2027 to 15 August 2027, 11:59 PM (IST).')).toBe('From 1 March 2027 (provisional) to 15 August 2027, 11:59 PM (IST) (provisional).');
      expect(dated('The meeting is on 15 October 2027.')).toBe('The meeting is on 15 October 2027.');
    });

    it('once published: give the dates plainly, without a notice or the PDF that calls itself a draft', async () => {
      const closed = await publicText(true);
      expect(closed.draft).toBe(false);
      expect(closed.page).toContain('Submissions open on 1 March 2027 and close on 15 August 2027, 11:59 PM (IST).');
      expect(closed.page).toContain('Submissions open on 1 March 2027. You can already download a draft to your device.');
      for (const { page, faq, terms } of [closed, await publicText(true, true)]) {
        expect(page).toContain('Submit online by 15 August 2027, 11:59 PM (IST). Late submissions will not be accepted.');
        expect(page).toContain('Authors will be intimated of the decision via email by 31 August 2027.');
        expect(page).toContain('href="tel:+917012540665"');
        expect(page).not.toMatch(/role="note"|has not confirmed|provisional|guidelines are a draft/i);
        expect(pdfLinks(page)).toEqual([]);
        expect(faq).toContain('Anyone can submit');
        expect(faq).not.toMatch(/pending|only registered delegates/i);
        expect(terms).toContain('registered and paid by 15 September 2027');
      }
    });
  });

  it('uses consistent non-invented GST language in tariff notes and terms', () => {
    const taxCopy = [...landing.TARIFFS.notes, ...landing.TERMS.sections.flatMap(section => section.items)];
    expect(taxCopy.filter(text => /early bird fees include GST/i.test(text)).length).toBe(2);
    // The note promises it, so every announced fee must say the same.
    expect(landing.TARIFFS.rows.map(row => row.fees.early).filter(fee => fee?.amount != null && fee.gst !== 'incl')).toEqual([]);
    expect(taxCopy.join(' ')).not.toMatch(/18%|inclusive of GST for all/i);
  });
});

describe('content provenance', () => {
  it('classifies every collection with an edition, approval and source', () => {
    expect(Object.keys(CONTENT_REGISTRY).sort()).toEqual([...CONTENT_COLLECTIONS].sort());
    for (const meta of Object.values(CONTENT_REGISTRY)) {
      expect(['approved', 'draft', 'placeholder', 'unconfirmed']).toContain(meta.approval);
      expect(meta.edition).toBe('2027');
      expect(meta.source.trim()).not.toBe('');
    }
  });

  it('announces unconfirmed names and carries nothing from the 2026 meeting', () => {
    expect(renderToStaticMarkup(createElement(Tba))).toContain('To be announced');
    expect(JSON.stringify({ ...conference, ...landing })).not.toMatch(/2026|ahmedabad|provisional/i);
  });
});
