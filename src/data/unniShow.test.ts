import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EVENT_2027 } from './conference';
import { BOAT_STOPS } from './landing';
import { ACTION, BOARDING, CLIPS, LANDING, SHOW, WAITING_LINE, readingTime, resumeAt, stopAt, type ClipName } from './unniShow';

const FOLDER = 'public/images/mascot/show';
const lines = [...SHOW.flatMap((beat) => beat.say ?? []), WAITING_LINE];

describe("Unni's tour", () => {
  it('keeps every bubble to twelve words, without prices, symbols or dates other than those of the meeting', () => {
    for (const line of lines) {
      expect(line.split(' ').length, line).toBeLessThanOrEqual(12);
      expect(line.replace('15 to 17 October', ''), line).not.toMatch(/\d|₹|✨|unleash|supercharge|revolutioni[sz]e/i);
    }
  });

  it('gives the dates the site gives', () => {
    expect(EVENT_2027.mainDates).toMatch(/^15\D17 October/);
  });

  it('asks once, right after he hops out', () => {
    expect(SHOW[0].clip).toBe('out');
    expect(SHOW.flatMap((beat, i) => (beat.ask ? [i] : []))).toEqual([1]);
  });

  it('gets into the boat once, only sails on, then gets out', () => {
    const jump = SHOW.findIndex((beat) => beat.goes === 'boat');
    expect(jump).toBeGreaterThan(BOARDING);
    expect(SHOW[jump + 1].clip).toBe('sit');
    for (const beat of SHOW.slice(jump + 2, LANDING)) expect(beat.clip).toBeUndefined();
    expect(SHOW[LANDING + 1].goes).toBe('bank');
  });

  it('only moves the page forward inside each scene, and stops where the boat stops', () => {
    const last: Record<string, number> = {};
    for (const { go } of SHOW) {
      if (go?.at === undefined) continue;
      expect(go.at).toBeGreaterThan(last[go.section] ?? -1);
      last[go.section] = go.at;
    }
    expect(BOAT_STOPS).toHaveLength(6);
    expect(stopAt(BOAT_STOPS.length - 1)).toBeCloseTo(0.945);
  });

  it('has every clip, with its movement inside it, in under 2.5 MB together', () => {
    for (const name of Object.keys(CLIPS) as ClipName[]) {
      expect(existsSync(`${FOLDER}/${name}.m4v`), name).toBe(true);
      const action = ACTION[name];
      if (action) expect(action[1]).toBeLessThan(CLIPS[name].frames);
    }
    const total = readdirSync(FOLDER).reduce((sum, file) => sum + statSync(`${FOLDER}/${file}`).size, 0);
    expect(total).toBeLessThan(2.5 * 1024 * 1024);
  });

  it('leaves time to read', () => {
    expect(readingTime()).toBe(0);
    expect(readingTime('Ooh, my boat!')).toBeGreaterThan(1500);
  });

  it('never resumes at a place behind the visitor', () => {
    const tops = [undefined, 100, undefined, 500, undefined, 900];
    expect(resumeAt(2, 100, tops, 20)).toBe(1); // still there: play that place again
    expect(resumeAt(2, 40, tops, 20)).toBe(1); // scrolled up a little: forward again
    expect(resumeAt(2, 300, tops, 20)).toBe(3);
    expect(resumeAt(4, 505, tops, 20)).toBe(3);
    expect(resumeAt(4, 2000, tops, 20)).toBe(-1);
  });
});
