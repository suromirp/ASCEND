import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Made up, in the sea.
const place = { name: 'Zee', lat: 53.5, lon: 3.5 };
const HOST = 'https://tiles.openfreemap.org';

class FakeCache {
  kept = new Map<string, Response>();
  put = async (key: string, answer: Response) => void this.kept.set(key, answer);
  match = async (key: string) => this.kept.get(key)?.clone();
}
let stores: Map<string, FakeCache>;
let asked: string[];
let net: (url: string) => Response | Promise<Response>;

const good = (url: string): Response => {
  if (url === `${HOST}/planet`) return new Response(JSON.stringify({ tiles: [`${HOST}/planet/v1/{z}/{x}/{y}.pbf`] }));
  if (url.includes('/styles/')) return new Response(JSON.stringify({ sprite: `${HOST}/sprites/s`, layers: [] }));
  return new Response(new Uint8Array(10));
};

beforeEach(() => {
  vi.resetModules();
  stores = new Map();
  asked = [];
  net = good;
  vi.stubGlobal('caches', {
    open: async (name: string) => stores.get(name) ?? stores.set(name, new FakeCache()).get(name),
    match: async (key: string) => { for (const s of stores.values()) { const hit = await s.match(key); if (hit) return hit; } return undefined; },
    delete: async (name: string) => stores.delete(name),
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => { init?.signal?.throwIfAborted(); asked.push(url); return net(url); }));
});
afterEach(() => vi.unstubAllGlobals());

const keep = async (options: { signal?: AbortSignal; anew?: boolean; onProgress?: (share: number) => void } = {}) => {
  const kept = await import('./keptMap');
  return { kept, outcome: await kept.keepMap(place, { signal: options.signal ?? new AbortController().signal, anew: options.anew, onProgress: options.onProgress ?? (() => undefined) }) };
};
type Answer = (request: { url: string; type?: string }, stop: AbortController) => Promise<{ data: ArrayBuffer }>;
async function handler(kept: typeof import('./keptMap')): Promise<Answer> {
  let answer: Answer | undefined;
  kept.withKeptMap({ Map: class {}, addProtocol: (_: string, a: unknown) => { answer = a as Answer; } });
  return answer!;
}

describe('keepMap', () => {
  it('brings everything in, with letters and signs, and remembers it for the next start', async () => {
    const shares: number[] = [];
    const { kept, outcome } = await keep({ onProgress: (s) => shares.push(s) });
    expect(outcome).toBe('ready');
    expect(shares.at(-1)).toBe(1);
    expect(kept.keptMapAt(place)).toBe(true);
    expect(asked.some((u) => u.includes('/fonts/Noto%20Sans%20Regular/0-255.pbf'))).toBe(true);
    expect(asked).toContain(`${HOST}/sprites/s@2x.png`);
    vi.resetModules();
    const again = await import('./keptMap');
    expect(again.keptMapAt(place)).toBe(false);
    await again.wakeKeptMap();
    expect(again.keptMapAt(place)).toBe(true);
  });
  it('stops when asked and goes on later without asking twice', async () => {
    const stop = new AbortController();
    const first = await keep({ signal: stop.signal, onProgress: (s) => { if (s > 0.5) stop.abort(); } });
    expect(first.outcome).toBe('stopped');
    expect(first.kept.keptMapAt(place)).toBe(false);
    expect(first.kept.keptAreas()).toMatchObject([{ whole: false }]);
    const before = new Set(asked.filter((u) => u.includes('/planet/v1/')));
    asked = [];
    expect((await keep()).outcome).toBe('ready');
    expect(asked.filter((u) => before.has(u)).length).toBeLessThanOrEqual(4);
  });
  it('says that the phone is full, and that the network failed', async () => {
    net = (url) => (url.includes('/planet/v1/') ? new Response('', { status: 500 }) : good(url));
    expect((await keep()).outcome).toBe('failed');
    net = good;
    stores = new Map();
    const full = new FakeCache();
    full.put = async () => { throw new DOMException('full', 'QuotaExceededError'); };
    stores.set('kept-map-53.500,3.500', full);
    expect((await keep()).outcome).toBe('room');
  });
  it('removes it all', async () => {
    const { kept } = await keep();
    await kept.removeKeptMap(kept.keptAreas()[0].id);
    expect(kept.keptAreas()).toEqual([]);
    expect(stores.size).toBe(0);
  });
  it('two at once stay gone', async () => {
    const { kept } = await keep();
    const other = { name: 'Elders', lat: 52.41, lon: 6.9 };
    await kept.keepMap(other, { signal: new AbortController().signal, onProgress: () => undefined });
    expect(kept.keptAreas()).toHaveLength(2);
    await Promise.all(kept.keptAreas().map((a) => kept.removeKeptMap(a.id)));
    expect(kept.keptAreas()).toEqual([]);
  });
});

describe('a map that asks', () => {
  it('goes out as always while nothing is kept', async () => {
    const kept = await import('./keptMap');
    expect(kept.keptAddress(`${HOST}/planet`)).toBeUndefined();
  });
  it('gets the kept piece, whatever version it asks, and nothing of other hosts comes by', async () => {
    const { kept } = await keep();
    expect(kept.keptAddress('https://elsewhere.example/x')).toBeUndefined();
    expect(kept.keptAddress(`${HOST}/planet`)).toEqual({ url: 'kept://tiles.openfreemap.org/planet' });
    asked = [];
    const answer = await handler(kept);
    const { data } = await answer({ url: 'kept://tiles.openfreemap.org/planet/v9/0/0/0.pbf', type: 'arrayBuffer' }, new AbortController());
    expect(data.byteLength).toBe(10);
    expect(asked).toEqual([]);
  });
  it('on weak reception, where nothing answers, the kept map is there within the time a map waits', async () => {
    const { kept } = await keep();
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_: string, init: RequestInit) => new Promise((_resolve, reject) => { init.signal!.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError'))); })));
    const answer = await handler(kept);
    const at = (path: string) => answer({ url: `kept://tiles.openfreemap.org/${path}`, type: 'arrayBuffer' }, new AbortController());
    let there = false;
    void kept.styleJson(`${HOST}/styles/dark`, new AbortController().signal).then(() => at('planet')).then(() => at('planet/v1/0/0/0.pbf')).then(() => { there = true; });
    await vi.advanceTimersByTimeAsync(2_000);
    vi.useRealTimers();
    expect(there).toBe(true);
  });
  it('a source that refuses a piece leaves no hole', async () => {
    const { kept } = await keep();
    net = () => new Response('', { status: 503 });
    const answer = await handler(kept);
    await expect(answer({ url: 'kept://tiles.openfreemap.org/planet/v1/10/523/330.pbf', type: 'arrayBuffer' }, new AbortController())).rejects.toThrow();
  });
  it('a renewal that breaks off leaves the style of the first map with its signs', async () => {
    const { kept } = await keep();
    net = (url) => (url.includes('/styles/') ? new Response(JSON.stringify({ sprite: `${HOST}/sprites/new`, layers: [] })) : url.includes('/sprites/') ? new Response('', { status: 500 }) : good(url));
    expect(await kept.keepMap(place, { signal: new AbortController().signal, anew: true, onProgress: () => undefined })).toBe('failed');
    net = () => { throw new TypeError('net'); };
    expect(await kept.styleJson(`${HOST}/styles/dark`, new AbortController().signal)).toMatchObject({ sprite: `${HOST}/sprites/s` });
  });
  it('without internet: empty beside the square, an error far away, the kept style', async () => {
    const { kept } = await keep();
    net = () => { throw new TypeError('net'); };
    const answer = await handler(kept);
    const at = (path: string) => answer({ url: `kept://tiles.openfreemap.org/${path}`, type: 'arrayBuffer' }, new AbortController());
    expect((await at('planet/v1/10/523/330.pbf')).data.byteLength).toBe(0);
    await expect(at('planet/v1/14/100/100.pbf')).rejects.toThrow();
    expect((await at('fonts/Noto%20Sans%20Regular/9984-10239.pbf')).data.byteLength).toBe(0);
    expect(await kept.styleJson(`${HOST}/styles/dark`, new AbortController().signal)).toMatchObject({ layers: [] });
    await expect(kept.styleJson(`${HOST}/styles/dark`, new AbortController().signal, true)).rejects.toThrow();
  });
});
