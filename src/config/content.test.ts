import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Tba } from '../components/Tba';
import { PetPage } from '../pages/PetPage';
import { AbstractsPage } from '../pages/AbstractsPage';
import { abstractCategories, abstractPortalOpen, authorError, indianDate, indianDay, presentBy, presenterDateOver, submissionSwitchOpen } from '../data/abstracts';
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
    expect(abstractPortalOpen()).toBe(EVENT_GATES.abstractPortalOpen);
    expect(submissionSwitchOpen()).toBe(EVENT_GATES.abstractPortalOpen && EVENT_GATES.abstractSubmissionsOpen);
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

  it('publishes the submission dates while the form stays closed', () => {
    expect(ABSTRACTS_PER_AUTHOR).toBe(2);
    const faq = conference.FAQ_ITEMS.find(item => item.id === 'registration-abstracts')!.answer;
    expect(landing.ABSTRACT_GUIDELINES.draft).toBe(false);
    expect(faq).not.toMatch(/pending|only registered delegates/i);
    const page = renderToStaticMarkup(createElement(AbstractsPage, { onNavigate: () => undefined }));
    expect(page).toContain('Submissions open on 1 March 2027 and close on 15 August 2027, 11:59 PM (IST).');
    expect(page).toContain('Authors will be intimated of the decision via email by 31 August 2027.');
    expect(page).toContain('href="tel:+918281811464"');
    expect(page).not.toMatch(/Draft guidelines|has not confirmed/);
  });

  it('uses consistent non-invented GST language in tariff notes and terms', () => {
    const taxCopy = [...landing.TARIFFS.notes, ...landing.TERMS.sections.flatMap(section => section.items)];
    expect(taxCopy.filter(text => /GST applies where marked/.test(text)).length).toBeGreaterThan(0);
    expect(taxCopy.join(' ')).toContain('Tax treatment for unmarked fees has not been confirmed');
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
