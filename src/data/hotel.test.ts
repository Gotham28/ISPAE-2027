import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  EVENT_VENUES, FILM_SHOTS, HOTEL_DISTANCES, HOTEL_FILM, HOTEL_HALLS, HOTEL_PAGE_PUBLISHED, HOTEL_PLACES, HOTEL_ROOMS, HOTEL_STOPS, ROOM_RATE, hotelPageVisible, inWords,
} from './hotel';

const picture = (path: string) => existsSync(new URL(`../../public${path}`, import.meta.url));

describe('publish switch', () => {
  it('is on, so a production build shows the page', () => {
    expect(HOTEL_PAGE_PUBLISHED).toBe(true);
    expect(hotelPageVisible(HOTEL_PAGE_PUBLISHED, false)).toBe(true);
  });
  it('hides the page in production when off, and always shows it locally', () => {
    expect(hotelPageVisible(false, false)).toBe(false);
    expect(hotelPageVisible(false, true)).toBe(true);
  });
});

describe('boat tour', () => {
  it('has nine stops in order, each resting while its own words show', () => {
    expect(HOTEL_STOPS.map(stop => stop.name)).toEqual(
      ['Welcome', 'Beach', 'Rooms', 'Suites', 'Pools', 'Spa', 'Dining', 'Sunset', 'Breakfast']);
    HOTEL_STOPS.forEach((stop, i) => {
      expect(stop.rest).toBeGreaterThanOrEqual(stop.from);
      // The camera creeps up to .022 past the stop while it is held.
      expect(Math.min(1, stop.rest + .022)).toBeLessThan(stop.to);
      if (i) expect(stop.from).toBeGreaterThan(HOTEL_STOPS[i - 1].to);
    });
  });
  it('gives every number a page on the hotel site', () => {
    for (const fact of HOTEL_STOPS.flatMap(stop => stop.facts ?? [])) {
      expect(fact.source).toMatch(/^https:\/\/www\.udshotels\.com\/uday-samudra-/);
    }
  });
  it('records where every hall size and distance comes from', () => {
    for (const hall of HOTEL_HALLS) expect(hall.source).toMatch(/events-in-kovalam/);
    for (const { source } of HOTEL_DISTANCES) expect(source).toBe('src/data/venueDetails.ts');
    expect(HOTEL_PLACES.filter(({ text }) => /kilomet/.test(text)).every(place => 'source' in place)).toBe(true);
  });
  it('spells its counts from the same numbers it shows', () => {
    expect([inWords(EVENT_VENUES), inWords(HOTEL_ROOMS.length)]).toEqual(['Seven', 'Nine']);
    expect(HOTEL_STOPS.flatMap(stop => stop.facts ?? []).find(fact => fact.label === 'room types')?.value).toBe(String(HOTEL_ROOMS.length));
  });
  it('uses only the clean part of the film, each shot at one stop', () => {
    for (const [from, to, start, end] of FILM_SHOTS) {
      expect(end).toBeGreaterThan(start);
      expect(end).toBeLessThan(HOTEL_FILM.end);
      expect(HOTEL_STOPS.filter(stop => stop.rest >= from && stop.rest < to)).toHaveLength(1);
    }
  });
});

describe('rooms and pictures', () => {
  it('lists nine room types, four of them suites, with no rate', () => {
    expect(HOTEL_ROOMS).toHaveLength(9);
    expect(new Set(HOTEL_ROOMS.map(room => room.id)).size).toBe(9);
    expect(HOTEL_ROOMS.filter(room => room.name.endsWith('Suite'))).toHaveLength(4);
    expect(ROOM_RATE).toBe('Rates to be announced');
    expect(JSON.stringify(HOTEL_ROOMS)).not.toMatch(/₹|sq\. ?ft/i);
  });
  it('has every picture, and a credit and licence for every Commons photograph', () => {
    const paths = [
      '/images/hotel/front.webp', '/images/hotel/arrival.webp', '/images/hotel/places/flower-ring.svg',
      ...HOTEL_HALLS.map(hall => hall.image),
      ...HOTEL_STOPS.flatMap(stop => ['', '-m'].map(size => `/images/hotel/tour/${stop.image}${size}.webp`)),
      ...HOTEL_ROOMS.flatMap(room => ['', '-m'].map(size => `/images/hotel/rooms/${room.id}${size}.webp`)),
      ...HOTEL_PLACES.flatMap(place => ['', '-m', '-s'].map(size => `/images/hotel/places/${place.id}${size}.webp`)),
    ];
    expect(paths.filter(path => !picture(path))).toEqual([]);
    for (const place of HOTEL_PLACES) {
      expect(place.author).toBeTruthy();
      expect(place.file).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(place.licenceUrl).toMatch(/^https:\/\/creativecommons\.org\//);
    }
  });
});
