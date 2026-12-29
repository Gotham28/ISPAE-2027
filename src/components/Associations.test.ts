import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ASSOCIATIONS } from '../data/landing';
import { pictures } from '../backgroundLoad';
import { Associations, HeroLogos } from './Associations';

/** The six, with the first so many confirmed. */
const confirmed = (count: number) => ASSOCIATIONS.map((item, i) => ({ ...item, confirmed: i < count }));
const displays = { hero: HeroLogos, row: Associations };
const show = (display: keyof typeof displays, count: number) =>
  renderToStaticMarkup(createElement(displays[display], { associations: confirmed(count) }));
const files = (item: typeof ASSOCIATIONS[number]) => [item.logo, ...(item.mark ? [item.mark] : [])];

describe('association logos', () => {
  it('has a record of who agreed: all six', () => {
    expect(ASSOCIATIONS.map(({ short, confirmed }) => [short, confirmed])).toEqual([
      ['KAPE', true], ['ISPAE', true], ['IAP', true], ['ESPE', true], ['ISPAD', true], ['APPES', true],
    ]);
  });

  it('shows all six on the home page today', () => {
    for (const display of [HeroLogos, Associations]) {
      const page = renderToStaticMarkup(createElement(display));
      for (const { short } of ASSOCIATIONS) expect(page).toContain(`(${short})`);
    }
  });

  it.each(['hero', 'row'] as const)('shows the %s only from four confirmed on', display => {
    for (const count of [0, 2, 3]) expect(show(display, count)).toBe('');
    for (const count of [4, 5, 6]) {
      const page = show(display, count);
      for (const [i, item] of ASSOCIATIONS.entries()) {
        expect([item.short, page.includes(`(${item.short})`)]).toEqual([item.short, i < count]);
        if (i >= count) for (const file of files(item)) expect(page).not.toContain(file);
      }
    }
  });

  it('never asks the browser for a logo that is not shown', () => {
    const unconfirmed = ASSOCIATIONS.slice(2).flatMap(files);
    for (const small of [true, false]) {
      expect(pictures(small, confirmed(2)).filter(file => unconfirmed.includes(file))).toEqual([]);
      expect(pictures(small, confirmed(3)).filter(file => unconfirmed.includes(file))).toEqual([]);
      const four = pictures(small, confirmed(4));
      expect(four).toEqual(expect.arrayContaining(ASSOCIATIONS.slice(0, 4).flatMap(files)));
      expect(four.filter(file => ASSOCIATIONS.slice(4).flatMap(files).includes(file))).toEqual([]);
      expect(new Set(pictures(small, confirmed(6))).size).toBe(pictures(small, confirmed(6)).length);
      // The About page shows these two whatever happens here.
      for (const host of ['kape', 'ispae']) expect(pictures(small, [])).toContain(`/images/logos/associations/${host}.svg`);
    }
  });

  it('gives the moving row a real button that says what it does, and the still hero none', () => {
    expect(show('hero', 6)).not.toContain('<button');
    expect(show('row', 6).match(/<button[^>]*>.*?<\/button>/g)).toEqual([expect.stringMatching(/^<button type="button" .*Pause logos<\/button>$/)]);
  });

  it('names each list once, differently, and hides every copy', () => {
    const labels = (['hero', 'row'] as const).map(display => {
      const page = show(display, 6);
      expect(page.match(/alt="[^"]+"/g)).toHaveLength(6);
      const found = page.match(/aria-label="[^"]+"/g) ?? [];
      expect(found).toHaveLength(1);
      return found[0];
    });
    expect(new Set(labels).size).toBe(2);
  });

  it('has enough tiles in each half of the row to fill a wide screen', () => {
    for (const count of [4, 5, 6]) {
      const tiles = show('row', count).match(/<li>/g)!.length;
      expect(tiles % 2).toBe(0);
      expect(tiles / 2).toBeGreaterThanOrEqual(6);
      expect(tiles / 2 % count).toBe(0);
    }
  });
});
