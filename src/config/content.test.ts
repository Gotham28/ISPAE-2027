import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Tba } from '../components/Tba';
import { abstractCategories, abstractPortalOpen, indianDate, indianDay, presentBy, presenterDateOver, submissionSwitchOpen } from '../data/abstracts';
import * as conference from '../data/conference';
import * as landing from '../data/landing';
import { ABSTRACT_NOTIFY_BY_ISO, ABSTRACTS_PER_AUTHOR, EVENT_GATES, PRESENTER_DEADLINE_ISO, PRESENTER_REMINDER_DATES } from './event';
import { CONTENT_COLLECTIONS, CONTENT_REGISTRY } from './provenance';

describe('gate driven public content', () => {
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

  it('says everywhere that anyone may submit, and that the presenter must be paid', () => {
    expect(ABSTRACTS_PER_AUTHOR).toBe(2); // Written as "two" below.
    const faq = conference.FAQ_ITEMS.find(item => item.id === 'registration-abstracts')!.answer;
    for (const text of [landing.ABSTRACT_GUIDELINES.deadlineAndRegistration.join(' '), faq]) {
      expect(text).toMatch(/do not need to register/);
      expect(text).toMatch(/up to two abstracts/);
      expect(text).toMatch(/presenter must be registered and paid/);
    }
    expect(JSON.stringify([landing.ABSTRACT_GUIDELINES, landing.TERMS, faq])).not.toMatch(/only (registered|paid)/i);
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
