import { expect, it } from 'vitest';
import { QUESTIONS, SUGGESTIONS, bestFit } from './bestFit';

const [first, second, third] = QUESTIONS.map(question => question.options.map((_, i) => i));
const everyAnswer = first.flatMap(a => second.flatMap(b => third.map(c => [a, b, c])));

it('gives three different suggestions for every combination of answers', () => {
  expect(everyAnswer).toHaveLength(36);
  for (const answers of everyAnswer) expect(new Set(bestFit(answers)).size, answers.join()).toBe(3);
});

it('follows each answer, and swaps the second only when it repeats the first', () => {
  expect(bestFit([2, 1, 2])).toEqual(['abstracts', 'workshops', 'trip']);
  expect(bestFit([3, 0, 0])).toEqual(['faculty', 'programme', 'venue']);
  expect(bestFit([0, 0, 1])).toEqual(['programme', 'faculty', 'stays']);
  expect(bestFit([1, 2, 1])).toEqual(['pet', 'workshops', 'stays']);
});

it('can reach every suggestion', () => {
  expect(new Set(everyAnswer.flatMap(bestFit))).toEqual(new Set(Object.keys(SUGGESTIONS)));
});

it('states the PET School dates, but no fee and no workshop date', () => {
  for (const id of ['pet', 'workshops'] as const) {
    expect(SUGGESTIONS[id].note).toContain('will be announced');
    expect(SUGGESTIONS[id].note).not.toMatch(/₹|\bRs\b|INR/);
  }
  expect(SUGGESTIONS.pet.note).toContain('12–15 October 2027 at Poovar Island Resort');
  expect(SUGGESTIONS.workshops.note).not.toMatch(/\d|October/);
});
