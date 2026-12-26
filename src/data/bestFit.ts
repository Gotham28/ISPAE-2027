// "Find my best fit" in Unni's guide: fixed questions, fixed rules, no AI.
// PET School fees and all workshop details are unconfirmed, so no wording here may state them (AGENTS.md §5.5).

import type { PageView } from '../components/Header';
import { EVENT_FACTS } from '../config/event';
import { EVENT_2027 } from './conference';

export type FitId = 'programme' | 'pet' | 'abstracts' | 'faculty' | 'workshops' | 'venue' | 'stays' | 'trip';

export interface Suggestion {
  title: string;
  note: string;
  /** The page it opens. The trip planner is a window, not a page, so it has none. */
  view?: PageView;
  filter?: string;
}

export const SUGGESTIONS: Record<FitId, Suggestion> = {
  programme: {
    title: 'Scientific Programme', view: 'programme',
    note: 'Three days of scientific sessions. The full schedule will be published here soon.',
  },
  pet: {
    title: 'PET School', view: 'pet',
    note: `A three-day residential training programme by ISPAE, ${EVENT_FACTS.petDates} at ${EVENT_FACTS.petVenue}. ${EVENT_2027.petDetails}`,
  },
  workshops: { title: 'Workshops', view: 'workshops', note: 'Hands-on learning. Details will be announced shortly.' },
  abstracts: {
    title: 'Abstracts', view: 'abstracts',
    note: 'Share your research with colleagues. This page has the guidelines and the latest on submissions.',
  },
  faculty: {
    title: 'Faculty & Committee', view: 'faculty',
    note: 'Meet our Organising Committee. Invited faculty will be announced shortly.',
  },
  venue: { title: 'Venue & Travel', view: 'venue', note: `Maps and directions for ${EVENT_FACTS.venueShort}.` },
  stays: { title: 'Nearby stays', view: 'venue', filter: 'stays', note: 'Places to stay close to the meeting venue.' },
  trip: { title: 'Plan my Keralam trip', note: 'A day-by-day plan around the meeting.' },
};

export interface Question {
  ask: string;
  /** `instead` is used when an earlier answer has already suggested `fit`. */
  options: { label: string; fit: FitId; instead?: FitId }[];
}

export const QUESTIONS: Question[] = [
  {
    ask: 'What brings you to the meeting?',
    options: [
      { label: 'The latest science', fit: 'programme' },
      { label: 'In-depth training', fit: 'pet' },
      { label: 'Presenting my research', fit: 'abstracts' },
      { label: 'Meeting colleagues', fit: 'faculty' },
    ],
  },
  {
    ask: 'How do you like to learn?',
    options: [
      { label: 'Listening to talks', fit: 'programme', instead: 'faculty' },
      { label: 'Hands-on practice', fit: 'workshops' },
      { label: 'Studying in depth', fit: 'pet', instead: 'workshops' },
    ],
  },
  {
    ask: 'What would help with your visit?',
    options: [
      { label: 'Finding the venue', fit: 'venue' },
      { label: 'A place to stay', fit: 'stays' },
      { label: 'Time to see Keralam', fit: 'trip' },
    ],
  },
];

/** One suggestion for each answer, given as option positions in the order of QUESTIONS. */
export function bestFit(answers: readonly number[]): FitId[] {
  const picked: FitId[] = [];
  answers.forEach((answer, i) => {
    const { fit, instead } = QUESTIONS[i].options[answer];
    picked.push(instead && picked.includes(fit) ? instead : fit);
  });
  return picked;
}
