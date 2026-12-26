import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EVENT_2027 } from './conference';
import { BOAT_STOPS } from './landing';
import { ACTION, CANOPY, CLIPS, PARTING_LINE, SHOW, WAITING, readingTime, stopAt, type ClipName } from './unniShow';

const FOLDER = 'public/images/mascot/show';
const lines = [...SHOW.flatMap((beat) => beat.say ?? []), WAITING.say, PARTING_LINE];

describe("Unni's tour", () => {
  it('keeps every line short enough for a bubble, without prices, symbols or dates other than those of the meeting', () => {
    for (const line of lines) {
      expect(line.split(' ').length, line).toBeLessThanOrEqual(30);
      expect(line.replace(/15 to 17 October 2027|ISPAE 2027|10th meeting|19th century/, ''), line).not.toMatch(/\d|₹|✨|unleash|supercharge|revolutioni[sz]e/i);
    }
  });

  it('gives the dates the site gives', () => {
    expect(EVENT_2027.mainDates).toMatch(/^15\D17 October/);
  });

  it('asks once, as soon as he is out', () => {
    expect(SHOW[0].clip).toBe('out');
    expect(SHOW.flatMap((beat, i) => (beat.ask ? [i] : []))).toEqual([1]);
  });

  it('gets into the boat once, only sails on, then gets out', () => {
    const jump = SHOW.findIndex((beat) => beat.goes === 'boat');
    const out = SHOW.findIndex((beat) => beat.clip === 'stand');
    expect(SHOW[jump + 1].clip).toBe('sit');
    for (const beat of SHOW.slice(jump + 2, out)) expect(beat.clip).toBeUndefined();
    expect(SHOW[out + 1].goes).toBe('bank');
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
    expect(total).toBeLessThan(2_500_000);
  });

  it('opens each of the four choices once, the makers last, and closes his guide before he goes', () => {
    const press = SHOW.findIndex((beat) => beat.press);
    const opened = SHOW.flatMap((beat) => (beat.guide && beat.guide !== 'start' ? [beat.guide] : []));
    expect([...opened].sort()).toEqual(['chat', 'fit', 'makers', 'trip']);
    expect(opened.at(-1)).toBe('makers');
    expect(SHOW.findIndex((beat) => beat.guide)).toBeGreaterThan(press);
    const shut = SHOW.findIndex((beat) => beat.guide === null);
    SHOW.forEach((beat, i) => { if (beat.guide || beat.lift || beat.taps) expect(i > press && i < shut).toBe(true); });
  });

  it('never presses anything that saves a plan or sends a message', () => {
    for (const tap of SHOW.flatMap((beat) => beat.taps ?? [])) expect(tap).not.toMatch(/submit|send|voice|topics|gold-button/);
    expect(SHOW.some((beat) => beat.guide === 'chat' && beat.taps)).toBe(false);
  });

  it('ends behind the umbrella', () => {
    expect(SHOW.flatMap((beat, i) => (beat.cover ? [i] : []))).toEqual([SHOW.length - 1]);
    expect(CANOPY.r).toBeLessThan(CLIPS.umbrella.w / 2);
    expect(existsSync(`${FOLDER}/umbrella.svg`)).toBe(true);
    // The two clips are drawn at one place and size, so the open umbrella does not jump between them.
    expect({ ...CLIPS.unfurl, frames: 0 }).toEqual({ ...CLIPS.umbrella, frames: 0 });
  });

  it('never plays one clip twice running, except to talk', () => {
    SHOW.forEach(({ clip }, i) => { if (clip && clip !== 'talk') expect(clip, `beat ${i}`).not.toBe(SHOW[i - 1]?.clip); });
  });

  it('gives each of the first five cards a line of its own, in order', () => {
    expect(SHOW.flatMap(({ go, say }) => (go?.card !== undefined && say ? [go.card] : []))).toEqual([0, 1, 2, 3, 4]);
  });

  it('talks about a place only at that place, and about the feast where no card is open', () => {
    const words = [/Poovar/, /Vizhinjam/, /Padmanabhaswamy/, /Napier/, /Kanakakunnu/, /Kovalam, where/];
    words.forEach((word, stop) => expect(SHOW.find(({ go, say }) => go?.at === stopAt(stop) && say)?.say).toMatch(word));
    // As VenuesRoute sails: slow at each stop, and a card is open within 0.06 of its stop.
    const along = (at: number) => { const leg = ((at - 0.055) / 0.89) * 5; const part = leg % 1; return (Math.floor(leg) + part * part * (3 - 2 * part)) / 5; };
    const feast = SHOW.findIndex(({ say }) => say?.includes('sadya'));
    for (const { go } of SHOW.slice(feast - 1, feast + 1)) for (const stop of BOAT_STOPS) expect(Math.abs(along(go!.at!) - stop.at)).toBeGreaterThan(0.06);
  });

  it('leaves time to read', () => {
    expect(readingTime()).toBe(0);
    expect(readingTime('Ooh, my boat!')).toBeGreaterThan(1500);
  });
});
