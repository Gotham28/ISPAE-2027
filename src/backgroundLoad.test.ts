import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pictures, queue, spareData, stallWatch } from './backgroundLoad';
import { ASSOCIATIONS } from './data/landing';
import { HOTEL_PLACES, HOTEL_ROOMS, HOTEL_STOPS } from './data/hotel';

describe('background pictures', () => {
  it('lists only files that exist, once each', () => {
    for (const small of [true, false]) {
      const list = pictures(small);
      expect(new Set(list).size).toBe(list.length);
      expect(list.filter(file => !existsSync('public' + file))).toEqual([]);
    }
  });

  it('includes every picture named in the code, except association logos that are not shown', () => {
    const all = new Set([...pictures(true), ...pictures(false)]);
    const named = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter(file => /\.(tsx?|css)$/.test(file) && !/\.test\.ts$|backgroundLoad/.test(file))
      .flatMap(file => readFileSync(join('src', file), 'utf8').match(/\/(?:images|video)\/[\w/.-]+\.(?:webp|png|jpe?g|svg)/g) ?? []);
    expect(named.length).toBeGreaterThan(50);
    const hidden = ASSOCIATIONS.filter(item => !item.confirmed).flatMap(item => [item.logo, ...(item.mark ? [item.mark] : [])]);
    expect(named.filter(file => !all.has(file)).sort()).toEqual(hidden.sort());
  });

  it('includes every hotel picture, whose names the page builds', () => {
    const hotel = (size: string) => [
      ...HOTEL_STOPS.flatMap(stop => [`/images/hotel/tour/${stop.image}-m.webp`, `/images/hotel/tour/${stop.image}${size}.webp`]),
      ...HOTEL_ROOMS.map(room => `/images/hotel/rooms/${room.id}${size}.webp`),
      ...HOTEL_PLACES.flatMap(place => [`/images/hotel/places/${place.id}-s.webp`, `/images/hotel/places/${place.id}${size}.webp`]),
    ];
    expect(pictures(true)).toEqual(expect.arrayContaining(hotel('-m')));
    expect(pictures(false)).toEqual(expect.arrayContaining(hotel('')));
  });

  it('gives each screen its own size', () => {
    expect(pictures(true)).not.toContain('/images/hotel/rooms/standard.webp');
    expect(pictures(false)).not.toContain('/images/hotel/rooms/standard-m.webp');
  });
});

describe('queue', () => {
  type Load = (file: string) => Promise<void>;
  const fail = () => Promise.reject(new Error());
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('runs two at a time, in order', async () => {
    const finish: (() => void)[] = [];
    const load = vi.fn<Load>(() => new Promise(done => finish.push(done)));
    const run = queue(['a', 'b', 'c'], load, () => true);
    expect(run()).toBe(true);
    expect(load.mock.calls.flat()).toEqual(['a', 'b']);
    finish[0]();
    await vi.advanceTimersByTimeAsync(0);
    expect(load.mock.calls.flat()).toEqual(['a', 'b', 'c']);
    finish[1]();
    finish[2]();
    await vi.advanceTimersByTimeAsync(0);
    expect(run()).toBe(false);
  });

  it('asks again after 2 and 8 seconds, then leaves the file and goes on', async () => {
    const load = vi.fn<Load>(file => (file === 'bad' ? fail() : Promise.resolve()));
    const bad = () => load.mock.calls.flat().filter(file => file === 'bad').length;
    const run = queue(['bad', 'b', 'c'], load, () => true);
    run();
    await vi.advanceTimersByTimeAsync(1999);
    expect(bad()).toBe(1);
    expect(load.mock.calls.flat()).toContain('c');
    await vi.advanceTimersByTimeAsync(1);
    expect(bad()).toBe(2);
    await vi.advanceTimersByTimeAsync(7999);
    expect(bad()).toBe(2);
    await vi.advanceTimersByTimeAsync(60_001);
    expect(bad()).toBe(3);
    expect(run()).toBe(false);
  });

  it('gets every file after a short outage the browser does not notice', async () => {
    let up = false;
    const done: string[] = [];
    const files = Array.from({ length: 20 }, (_, i) => String(i));
    queue(files, file => (up ? Promise.resolve(done.push(file)) : fail()), () => true)();
    await vi.advanceTimersByTimeAsync(9000);
    up = true;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(done.sort()).toEqual(files.sort());
  });

  it('waits while it may not run, and does not count that against a file', async () => {
    let online = false;
    let up = false;
    const load = vi.fn<Load>(() => (up ? Promise.resolve() : fail()));
    const run = queue(['a'], load, () => online);
    run();
    expect(load).not.toHaveBeenCalled();
    // The connection goes during each of more tries than one file is allowed.
    for (let i = 1; i <= 5; i++) {
      online = true;
      run();
      online = false;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(load).toHaveBeenCalledTimes(i);
      expect(run()).toBe(true);
    }
    online = up = true;
    run();
    await vi.advanceTimersByTimeAsync(0);
    expect(run()).toBe(false);
  });
});

describe('stalled pictures', () => {
  const picture = (src: string, complete = false) => ({ complete, getAttribute: () => src });

  it('asks again after 15 seconds, then after 30 more, then stops', () => {
    const restart = vi.fn();
    const watch = stallWatch(restart);
    const counts = [0, 14_999, 15_000, 44_999, 45_000, 500_000].map(now => {
      const again = restart.mock.calls.length; // each new try has its own address
      const image = picture(again ? `/a.jpg?again=${again}` : '/a.jpg');
      watch([image, image], now); // shown twice, but one download
      return restart.mock.calls.length;
    });
    expect(counts).toEqual([0, 0, 1, 1, 2, 2]);
    expect(restart.mock.calls).toEqual([['/a.jpg'], ['/a.jpg']]);
  });

  it('leaves finished pictures and pictures from elsewhere alone', () => {
    const restart = vi.fn();
    const watch = stallWatch(restart);
    const images = [picture('/a.jpg', true), picture('data:image/png;base64,'), picture('https://example.com/a.jpg')];
    for (const now of [0, 60_000, 120_000]) watch(images, now);
    expect(restart).not.toHaveBeenCalled();
  });

  it('counts only the time a picture is in view', () => {
    const restart = vi.fn();
    const watch = stallWatch(restart);
    watch([picture('/a.jpg')], 0);
    watch([], 10_000);
    watch([picture('/a.jpg')], 20_000);
    watch([picture('/a.jpg')], 30_000);
    expect(restart).not.toHaveBeenCalled();
  });
});

it('leaves people on Data Saver or a slow connection alone', () => {
  expect(spareData({ saveData: true, effectiveType: '4g' })).toBe(true);
  expect(spareData({ effectiveType: '3g' })).toBe(true);
  expect(spareData({ effectiveType: '4g' })).toBe(false);
  expect(spareData(undefined)).toBe(false);
});
