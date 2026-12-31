import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { filmFor, lineIsSlow } from './MascotSwing';

const laptop = { width: 1536, height: 730, density: 1.25 };
const phone = { width: 390, height: 844, density: 3 };

it('picks the film for the screen, and the light one for a slow line', () => {
  expect(filmFor(laptop, false)).toContain('large');
  expect(filmFor(phone, false)).toContain('small');
  expect(filmFor(laptop, true)).toContain('light');
  expect(filmFor(phone, true)).toContain('light');
  for (const slow of [true, false]) {
    for (const screen of [laptop, phone]) expect(existsSync('public' + filmFor(screen, slow).split('?')[0])).toBe(true);
  }
});

it('judges the line by the files that came over it', () => {
  const file = (transferSize: number, responseStart: number, responseEnd: number) => ({ transferSize, responseStart, responseEnd });
  expect(lineIsSlow([file(176_000, 300, 1300), file(240_000, 1300, 2700)])).toBe(true); // 1.4 Mbps
  expect(lineIsSlow([file(176_000, 300, 450), file(240_000, 500, 700)])).toBe(false); // 9.5 Mbps
  // Two at once share the time: together 3.3 Mbps, though each alone looks like less than 2.
  expect(lineIsSlow([file(240_000, 1000, 2000), file(176_000, 1000, 2000)])).toBe(false);
  // Waiting for an answer is distance, not speed.
  expect(lineIsSlow([file(176_000, 5000, 5150), file(240_000, 9000, 9200)])).toBe(false);
  // Too little to tell, or all from the cache.
  expect(lineIsSlow([file(20_000, 0, 5000)])).toBe(false);
  expect(lineIsSlow([file(0, 0, 5000)])).toBe(false);
  expect(lineIsSlow([])).toBe(false);
});
