import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { download } from './download';

/** A response that sends `pieces`, one every `gapMs`, and then ends, or goes quiet for good. */
function reply(pieces: number, gapMs: number, ends: boolean) {
  return (_url: string, { signal }: { signal: AbortSignal }) => Promise.resolve(new Response(new ReadableStream({
    start(stream) {
      signal.addEventListener('abort', () => stream.error(new Error('aborted')));
      for (let i = 1; i <= pieces; i++) setTimeout(() => stream.enqueue(new Uint8Array([i])), i * gapMs);
      if (ends) setTimeout(() => stream.close(), pieces * gapMs + 1);
    },
  }), { headers: { 'content-type': 'video/mp4' } }));
}

describe('download', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('leaves a slow download that keeps moving alone', async () => {
    const fetched = vi.fn(reply(5, 9000, true));
    vi.stubGlobal('fetch', fetched);
    const file = download('/film.mp4', 10_000);
    await vi.advanceTimersByTimeAsync(46_000);
    expect(await file).toMatchObject({ size: 5, type: 'video/mp4' });
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('waits its turn behind other downloads on a slow line', async () => {
    const fetched = vi.fn(async (url: string, init: { signal: AbortSignal }) => {
      await new Promise((done, stop) => {
        setTimeout(done, 45_000);
        init.signal.addEventListener('abort', () => stop(new Error('aborted')));
      });
      return reply(3, 10, true)(url, init);
    });
    vi.stubGlobal('fetch', fetched);
    const file = download('/film.mp4');
    await vi.advanceTimersByTimeAsync(46_000);
    expect((await file).size).toBe(3);
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('asks again when a download goes quiet partway', async () => {
    const fetched = vi.fn(reply(3, 10, true)).mockImplementationOnce(reply(2, 10, false));
    vi.stubGlobal('fetch', fetched);
    const file = download('/film.mp4', 10_000);
    await vi.advanceTimersByTimeAsync(12_000);
    expect((await file).size).toBe(3);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it('gives up after three tries', async () => {
    const fetched = vi.fn(() => Promise.reject(new Error('reset')));
    vi.stubGlobal('fetch', fetched);
    const failed = expect(download('/film.mp4')).rejects.toThrow('reset');
    await vi.advanceTimersByTimeAsync(5000);
    await failed;
    expect(fetched).toHaveBeenCalledTimes(3);
  });
});
