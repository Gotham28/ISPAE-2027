import { EVENT_2027 } from './conference';
import { COMMITTEE_ROLES } from './landing';
import { outings, stays, venues } from './travel';

export interface PlanItem {
  id: string;
  name: string;
  detail: string;
  date?: string;
  location?: string;
  // Local clock times in India. Omit both for an all-day entry.
  start?: string;
  end?: string;
  speakers?: string[];
}

// Only add approved talks here. Dates use YYYY-MM-DD, times use HH:mm.
export const talks: PlanItem[] = [];
export const faculty: PlanItem[] = [];

export const meetingDays: PlanItem[] = [15, 16, 17].map((day, i) => ({
  id: 'meeting-' + day,
  name: 'ISPAE 2027 · Day ' + (i + 1),
  date: '2027-10-' + day,
  location: EVENT_2027.mainVenue,
  detail: 'Biennial Meeting',
}));

export const people: PlanItem[] = COMMITTEE_ROLES.map<PlanItem>(member => ({
  id: 'committee-' + member.name, name: member.name, detail: member.role,
})).concat(faculty);

export const catalogue: PlanItem[] = [
  ...meetingDays, ...talks, ...people,
  ...outings.map(item => ({ id: item.id, name: item.name, detail: item.category })),
  ...[...stays, ...venues].map(item => ({ id: item.name, name: item.name, detail: item.area })),
];

export function calendarLink(item: PlanItem) {
  if (!item.date) return '';
  const day = item.date.replaceAll('-', '');
  const next = new Date(Date.parse(item.date) + 86400000).toISOString().slice(0, 10).replaceAll('-', '');
  const stamp = (time: string) => day + 'T' + time.replace(':', '') + '00';
  const dates = item.start && item.end ? stamp(item.start) + '/' + stamp(item.end) : day + '/' + next;
  const params = new URLSearchParams({
    action: 'TEMPLATE', text: item.name, dates, ctz: 'Asia/Kolkata',
    location: item.location || EVENT_2027.mainVenue, details: item.detail,
  });
  return 'https://calendar.google.com/calendar/render?' + params.toString();
}
