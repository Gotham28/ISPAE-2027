import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProvenanceBadge } from '../components/ProvenanceBadge';
import { Tba } from '../components/Tba';
import { abstractsOpen } from '../data/abstracts';
import { REGISTER_CTA_LABEL, TARIFFS } from '../data/landing';
import { EVENT_GATES } from './event';
import { CONTENT_COLLECTIONS, CONTENT_REGISTRY, contentTreatment } from './provenance';

describe('gate driven public content', () => {
  it('takes its public state from the canonical gates', () => {
    expect(REGISTER_CTA_LABEL).toBe(EVENT_GATES.registrationOpen ? 'Register now' : 'Registration updates');
    expect(TARIFFS.published).toBe(EVENT_GATES.tariffsPublished);
    expect(abstractsOpen).toBe(EVENT_GATES.abstractsOpen);
  });
});

describe('content provenance', () => {
  it('classifies every collection with an edition, approval and source', () => {
    expect(Object.keys(CONTENT_REGISTRY).sort()).toEqual([...CONTENT_COLLECTIONS].sort());
    for (const meta of Object.values(CONTENT_REGISTRY)) {
      expect(['approved', 'draft', 'placeholder', 'provisional']).toContain(meta.approval);
      expect(['2027', '2026-reference']).toContain(meta.edition);
      expect(meta.source.trim()).not.toBe('');
    }
  });

  it('renders placeholders, historical and provisional labels, and draft labels', () => {
    const render = (collection: (typeof CONTENT_COLLECTIONS)[number]) =>
      renderToStaticMarkup(createElement(ProvenanceBadge, { collection }));
    expect(renderToStaticMarkup(createElement(Tba))).toContain('To be announced');
    expect(render('COMMITTEE_ROLES')).toContain('To be announced');
    expect(render('DAY_1_PROGRAMME')).toContain('2026 reference');
    expect(render('ABOUT_CITY')).toContain('Provisional');
    expect(render('WELCOME_2027')).toContain('Draft');
    expect(render('REGISTER_CTA_LABEL')).toBe('');
  });

  it('gives approval and draft status precedence over reference edition', () => {
    expect(contentTreatment({ edition: '2026-reference', approval: 'approved', source: 'Test' })).toBeNull();
    expect(contentTreatment({ edition: '2026-reference', approval: 'draft', source: 'Test' })).toBe('Draft');
  });
});
