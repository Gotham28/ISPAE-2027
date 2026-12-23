import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Tba } from '../components/Tba';
import { abstractsOpen } from '../data/abstracts';
import * as conference from '../data/conference';
import * as landing from '../data/landing';
import { EVENT_GATES } from './event';
import { CONTENT_COLLECTIONS, CONTENT_REGISTRY } from './provenance';

describe('gate driven public content', () => {
  it('takes its public state from the canonical gates', () => {
    expect(landing.REGISTER_CTA_LABEL).toBe(EVENT_GATES.registrationOpen ? 'Register Now' : 'Registration updates');
    expect(landing.TARIFFS.published).toBe(EVENT_GATES.tariffsPublished);
    expect(abstractsOpen).toBe(EVENT_GATES.abstractsOpen);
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
