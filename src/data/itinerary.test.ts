import { describe, expect, it } from 'vitest';
import { calendarLink, catalogue, meetingDays } from './itinerary';
import { excursionGroups, outings } from './travel';

describe('conference planner', () => {
  it('keeps saved IDs unique and every postcard available', () => {
    const ids = catalogue.map(item => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const place of excursionGroups.flatMap(group => group.places)) {
      expect(outings.some(item => item.id === place.id)).toBe(true);
      expect(ids).toContain(place.id);
    }
  });

  it('exports all-day meetings with exclusive end dates', () => {
    const dates = meetingDays.map(item => new URL(calendarLink(item)).searchParams.get('dates'));
    expect(dates).toEqual(['20271015/20271016', '20271016/20271017', '20271017/20271018']);
  });

  it('exports session times in India and leaves undated items out', () => {
    const url = new URL(calendarLink({ ...meetingDays[0], start: '09:00', end: '10:30' }));
    expect(url.searchParams.get('ctz')).toBe('Asia/Kolkata');
    expect(url.searchParams.get('dates')).toBe('20271015T090000/20271015T103000');
    expect(calendarLink({ id: 'test', name: 'Test', detail: '' })).toBe('');
  });
});
