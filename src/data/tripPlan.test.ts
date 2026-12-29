import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ANSWERS, LIKES, NOT_PLANNED, PARTIES, PLACES, PURPOSES, allowed, makePlan, mapLink, placeOf, planText, rainPlan, readTrip,
  removePlace, swapOptions, swapPlace, timeOfDay, travelTo, tripDays, type Answers,
} from './tripPlan';
import { EVENT_FACTS } from '../config/event';
import { outings } from './travel';

const EXTRAS = [0, 1, 2, 3];
const LIKE_SETS = Array.from({ length: 2 ** LIKES.length }, (_, mask) => LIKES.filter((_like, i) => mask & (1 << i)).map(l => l.id));
const everyMix: Answers[] = PURPOSES.flatMap(p => PARTIES.flatMap(w => EXTRAS.flatMap(before => EXTRAS.flatMap(after =>
  LIKE_SETS.map(likes => ({ purpose: p.id, party: w.id, before, after, likes }))))));

/** Every rule a plan must keep, checked without using the planner's own allow list. */
function problems(answers: Answers, plan: string[][], generated = true) {
  const found: string[] = [];
  const days = tripDays(answers);
  if (plan.length !== days.length) found.push('wrong number of days');
  if (new Set(plan.flat()).size !== plan.flat().length) found.push('repeated place');
  days.forEach((day, i) => {
    const ids = plan[i];
    const weekday = new Date(day.date).getUTCDay();
    if (generated && day.kind !== 'pet' && !ids.length) found.push(`${day.date} empty`);
    if (ids.length > 1 && ids.some(id => placeOf(id).far)) found.push(`${day.date} long trip with another place`);
    if (generated && ids.length > 1 && ['children', 'parents'].includes(answers.party)) found.push(`${day.date} too much walking`);
    const near = { meeting: ['samudra', 'kovalam-beach', 'hotel'], pet: ['poovar-estuary', 'resort'], free: null }[day.kind];
    const away = ['pet', 'both'].includes(answers.purpose) && day.date < (answers.purpose === 'pet' ? '2027-10-31' : '2027-10-15');
    if (ids.includes(away ? 'hotel' : 'resort') || rainPlan(answers, plan, i)?.id === (away ? 'hotel' : 'resort')) found.push(`${day.date} wrong hotel`);
    if (away && ids.some(id => id !== 'resort' && !/Poovar|Kovalam|resort/.test(travelTo(id, day)))) found.push(`${day.date} travel start unclear`);
    if (near && (ids.length > 1 || ids.some(id => !near.includes(id)))) found.push(`${day.date} busy day goes too far`);
    ids.forEach((id, k) => {
      const time = timeOfDay(id, day, k);
      if (near && time !== 'If you have time') found.push(`${day.date} not marked as optional`);
      if (id === 'napier-museum' && (weekday === 1 || ['2027-10-09', '2027-10-10'].includes(day.date) || (weekday === 3 && !time.startsWith('Afternoon')))) found.push(`${day.date} museum closed`);
      if (id === 'padmanabhaswamy' && time !== 'Morning') found.push(`${day.date} temple closed`);
    });
    const rain = rainPlan(answers, plan, i);
    if (day.kind === 'free' && ids.length && !['hotel', 'resort'].includes(ids[0]) && !rain) found.push(`${day.date} no rain plan`);
    if (rain?.id === 'napier-museum' && weekday === 1) found.push(`${day.date} rain plan closed`);
  });
  return found;
}

describe('trip planner', () => {
  it('keeps every rule for every mix of answers', () => {
    const bad = everyMix.flatMap(answers => {
      const found = problems(answers, makePlan(answers));
      return found.length ? [{ answers, found }] : [];
    });
    expect(everyMix).toHaveLength(4 * 4 * 16 * 32);
    expect(bad.slice(0, 3)).toEqual([]);
  }, 120_000);

  it('takes its dates from the event settings', () => {
    expect(PURPOSES.map(p => p.detail)).toEqual(['15–17 Oct', '12–15 Oct', '12–17 Oct', '15–17 Oct, all free']);
    expect(EVENT_FACTS.petDates.split(' ').slice(1)).toEqual(EVENT_FACTS.meetingDates.split(' ').slice(1));
  });

  it('has the right calendar', () => {
    const days = tripDays({ ...DEFAULT_ANSWERS, purpose: 'both', before: 3, after: 3 });
    expect(days.map(d => d.date.slice(-2) + d.kind[0])).toEqual(
      ['09f', '10f', '11f', '12p', '13p', '14p', '15m', '16m', '17m', '18f', '19f', '20f']);
    expect(new Date('2027-10-15').getUTCDay()).toBe(5);
    expect(new Date('2027-10-18').getUTCDay()).toBe(1);
    expect(allowed('napier-museum', days[9])).toBe(false);
    expect(allowed('napier-museum', days[10])).toBe(true);
  });

  it('follows what people enjoy', () => {
    const one = (likes: Answers['likes']) => makePlan({ ...DEFAULT_ANSWERS, before: 1, after: 0, likes })[0];
    expect(one(['heritage'])).toEqual(['padmanabhaswamy', 'napier-museum']);
    expect(one(['backwaters'])).toEqual(['poovar-estuary']);
    expect(one(['beach'])).toEqual(['poovar-estuary']);
  });

  it('never sends PET guests on a day trip to where they are staying', () => {
    const guests = everyMix.filter(a => a.purpose === 'pet' || a.purpose === 'both');
    expect(guests).toHaveLength(2 * 4 * 16 * 32);
    for (const answers of guests) {
      const plan = makePlan(answers);
      const days = tripDays(answers);
      expect(days[plan.findIndex(ids => ids.includes('poovar-estuary'))]?.kind).toBe('pet');
      expect(plan.filter((_ids, i) => days[i].kind === 'pet')[0]).toHaveLength(1);
    }
  }, 120_000);

  it.each(['meeting', 'pet', 'both', 'kerala'] as const)('offers %s, and brings its saved trip back', purpose => {
    expect(PURPOSES.some(p => p.id === purpose)).toBe(true);
    const answers: Answers = { purpose, party: 'partner', before: 2, after: 1, likes: ['heritage'] };
    const made = makePlan(answers);
    const index = made.findIndex(ids => ids.length);
    const plan = removePlace(made, index, made[index][0]);
    expect(readTrip(JSON.stringify({ answers, plan }))).toEqual({ answers, plan });
  });

  it('tells PET guests apart from meeting guests in the written plan', () => {
    const text = (purpose: Answers['purpose']) => {
      const answers = { ...DEFAULT_ANSWERS, purpose };
      return planText(answers, makePlan(answers));
    };
    expect(text('pet')).toMatch(/Tuesday 12 October – PET programme[^]*Friday 15 October – PET programme/);
    expect(text('pet')).not.toContain('Meeting day');
    expect(text('both')).toMatch(/Thursday 14 October – PET programme[^]*Friday 15 October – PET ends · Meeting day 1[^]*Meeting day 3/);
    expect(text('meeting')).not.toContain('PET');
  });

  it('plans every outing on the site and both hotels, except the outings named as left out', () => {
    expect(NOT_PLANNED).toEqual(['kuthira-malika', 'shanghumukham', 'kanyakumari']);
    for (const id of NOT_PLANNED) expect(outings.map(o => o.id)).toContain(id);
    const expected = [...outings.map(o => o.id).filter(id => !(NOT_PLANNED as readonly string[]).includes(id)), 'hotel', 'resort'];
    expect(PLACES.map(p => p.id).sort()).toEqual(expected.sort());
    for (const { id, url, image } of PLACES) {
      expect(url).toMatch(/^https:\/\//);
      expect(image).toMatch(/^\/images\//);
      expect(mapLink(id)).toContain('Kerala');
    }
  });

  it('keeps the rules through every swap and removal', () => {
    for (const purpose of PURPOSES) for (const party of PARTIES) for (const n of EXTRAS) {
      const answers: Answers = { purpose: purpose.id, party: party.id, before: n, after: n, likes: [] };
      const plan = makePlan(answers);
      plan.forEach((ids, i) => ids.forEach(id => {
        for (const option of swapOptions(answers, plan, i, id)) {
          const next = swapPlace(plan, i, id, option.id);
          expect(next[i]).toContain(option.id);
          expect(problems(answers, next, false)).toEqual([]);
        }
        const fewer = removePlace(plan, i, id);
        expect(fewer.flat()).not.toContain(id);
        for (const option of swapOptions(answers, fewer, i)) {
          expect(problems(answers, swapPlace(fewer, i, '', option.id), false)).toEqual([]);
        }
      }));
    }
  });

  it('brings a saved trip back and survives damaged data', () => {
    const answers: Answers = { ...DEFAULT_ANSWERS, likes: ['heritage'] };
    const plan = removePlace(makePlan(answers), 0, 'napier-museum');
    expect(readTrip(JSON.stringify({ answers, plan }))).toEqual({ answers, plan });
    for (const raw of [null, '', '{', '[]', '5', '"x"', '{"answers":null}', '{"answers":{"purpose":"x"}}',
      JSON.stringify({ answers: { ...answers, before: 99 }, plan }), JSON.stringify({ answers: { ...answers, likes: 4 }, plan })]) {
      expect(readTrip(raw)).toBeNull();
    }
    for (const broken of [undefined, 'x', [], [[null], [], [], [], []], [['mars'], [], [], [], []], [['samudra'], ['samudra'], [], [], []],
      [[], [], [], [], ['napier-museum']], [['varkala-cliff', 'samudra'], [], [], [], []], [[], ['ponmudi-hills'], [], [], []]]) {
      expect(readTrip(JSON.stringify({ answers, plan: broken }))).toEqual({ answers, plan: makePlan(answers) });
    }
  });

  it('writes a plain text plan without prices', () => {
    const text = planText(DEFAULT_ANSWERS, makePlan(DEFAULT_ANSWERS));
    expect(text).toContain('Thursday 14 October');
    expect(text.match(/Check times before you go\./g)).toHaveLength(5);
    const temple = planText({ ...DEFAULT_ANSWERS, likes: ['heritage'] }, makePlan({ ...DEFAULT_ANSWERS, likes: ['heritage'] }));
    expect(temple).toContain('Only Hindus may go inside');
    expect(temple).toContain('Closed on Mondays');
    expect(text + JSON.stringify(PLACES)).not.toMatch(/₹|\bRs\b|INR|2028/);
  });
});
