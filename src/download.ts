const WAITS = [1000, 4000];
const sleep = (ms: number) => new Promise<void>(done => setTimeout(done, ms));

/** One try. It is given up when nothing arrives for `quietMs`; a slow download that keeps moving is left alone. */
async function once(url: string, quietMs: number) {
  const control = new AbortController();
  let timer = setTimeout(() => control.abort(), quietMs);
  const heard = () => {
    clearTimeout(timer);
    timer = setTimeout(() => control.abort(), quietMs);
  };
  try {
    const response = await fetch(url, { signal: control.signal });
    if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`);
    heard();
    const parts: BlobPart[] = [];
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      heard();
      parts.push(value);
    }
    return new Blob(parts, { type: response.headers.get('content-type') ?? '' });
  } finally {
    clearTimeout(timer);
  }
}

/** Download a whole file, asking again twice if the connection drops or goes quiet. */
export async function download(url: string, quietMs = 10_000) {
  for (let tries = 0; ; tries++) {
    try {
      return await once(url, quietMs);
    } catch (error) {
      if (tries === WAITS.length) throw error;
      await sleep(WAITS[tries]);
    }
  }
}
