import { describe, expect, it, vi } from 'vitest';
import { mapPdok, mapterhornHeights, pdokUrl, reliefOfPlaces, withTileHeights, type TileDecoder } from './elevationTiles';
import { tileRgba, hillLoop, plannerHeights, terrain } from '../test/fixtures/hillTiles';
import type { RouteFn, RoutePoint } from '../models/route';

// Made-up tiles: the server sends the key as text and the decoder makes the hill of it.
const keyOf = (url: string) => url.match(/(\d+)\/(\d+)\/(\d+)\.webp$/)?.slice(1).map(Number) as [number, number, number] | undefined;
const hillDecode: TileDecoder = async (blob) => {
  const [z, x, y] = (await blob.text()).split('/').map(Number);
  return { rgba: tileRgba({ z, x, y }, 128), width: 128, height: 128 };
};

interface Server {
  missing13?: boolean;
  broken?: boolean;
  slowMs?: number;
  pdok?: (url: string) => number | undefined;
}

function fakeFetch(s: Server = {}) {
  const calls: string[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (s.slowMs) {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, s.slowMs);
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(t);
          reject(new DOMException('aborted', 'AbortError'));
        });
      });
    }
    if (url.includes('pdok')) {
      const v = s.pdok?.(url);
      if (v === undefined) return new Response('nee', { status: 503 });
      return new Response(JSON.stringify({ features: [{ properties: { value_list: String(v) } }] }));
    }
    const k = keyOf(url);
    if (!k) return new Response('', { status: 400 });
    if (s.broken) return new Response('', { status: 500 });
    if (s.missing13 && k[0] === 13) return new Response('', { status: 404 });
    return new Response(k.join('/'));
  }) as typeof fetch;
  return { impl, calls };
}

const hill = plannerHeights(hillLoop());
// The same shape in the Netherlands (for the check at PDOK), with the hill from the tiles at that place.
const shift = (p: RoutePoint): RoutePoint => ({ ...p, lat: p.lat + 1.8, lon: p.lon - 4.6 });
const dutchLine = hill.map(shift);

describe('mapterhornHeights', () => {
  it('gives the line elevation from the tiles, Lidar in Germany', async () => {
    const { impl } = fakeFetch();
    const answer = await mapterhornHeights({ fetchImpl: impl, decode: hillDecode })(hill);
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    expect(answer.height).toEqual({ source: 'mapterhorn', kind: 'lidar' });
    expect(answer.points.length).toBeGreaterThan(hill.length * 5);
  });

  it('falls back to zoom 12 when zoom 13 is missing', async () => {
    const { impl, calls } = fakeFetch({ missing13: true });
    const answer = await mapterhornHeights({ fetchImpl: impl, decode: hillDecode })(hill);
    expect(answer.ok).toBe(true);
    expect(calls.some((u) => u.includes('/12/'))).toBe(true);
  });

  it('gives no elevation with a broken server, and does not remember that', async () => {
    const server: Server = { broken: true };
    const { impl, calls } = fakeFetch(server);
    const heights = mapterhornHeights({ fetchImpl: impl, decode: hillDecode });
    expect(await heights(hill)).toEqual({ ok: false, reason: 'untrusted' });
    server.broken = false;
    const before = calls.length;
    expect((await heights(hill)).ok).toBe(true);
    expect(calls.length).toBeGreaterThan(before);
  });

  it('rejects a tile that cannot be unpacked', async () => {
    const { impl } = fakeFetch();
    const answer = await mapterhornHeights({ fetchImpl: impl, decode: async () => undefined })(hill);
    expect(answer).toEqual({ ok: false, reason: 'untrusted' });
  });

  it('stops after the time limit', async () => {
    const { impl } = fakeFetch({ slowMs: 500 });
    const answer = await mapterhornHeights({ fetchImpl: impl, decode: hillDecode, timeoutMs: 30 })(hill);
    expect(answer).toEqual({ ok: false, reason: 'timeout' });
  });

  it('does not fetch a tile again for a second line', async () => {
    const { impl, calls } = fakeFetch();
    const heights = mapterhornHeights({ fetchImpl: impl, decode: hillDecode });
    await heights(hill);
    const first = calls.length;
    await heights(hill.slice().reverse());
    expect(calls.length).toBe(first);
  });

  it('in the Netherlands: PDOK agreeing gives checked, disagreeing gives no elevation, no answer lets the tile stand', async () => {
    const pdokAt = (offsetM: number) => (url: string) => {
      const box = new URL(url).searchParams.get('BBOX')!.split(',').map(Number);
      return terrain((box[0] + box[2]) / 2, (box[1] + box[3]) / 2) + offsetM;
    };
    const agree = fakeFetch({ pdok: pdokAt(1) });
    const checked = await mapterhornHeights({ fetchImpl: agree.impl, decode: hillDecode })(dutchLine);
    expect(checked.ok && checked.height).toEqual({ source: 'mapterhorn', kind: 'lidar', checked: 'pdok' });
    expect(agree.calls.filter((u) => u.includes('pdok')).length).toBe(2);

    const disagree = fakeFetch({ pdok: pdokAt(40) });
    expect(await mapterhornHeights({ fetchImpl: disagree.impl, decode: hillDecode })(dutchLine)).toEqual({ ok: false, reason: 'untrusted' });

    const silent = fakeFetch({ pdok: () => undefined });
    const unchecked = await mapterhornHeights({ fetchImpl: silent.impl, decode: hillDecode })(dutchLine);
    expect(unchecked.ok && unchecked.height).toEqual({ source: 'mapterhorn', kind: 'lidar' });
  });

  it('asks PDOK nothing outside the Netherlands', async () => {
    const { impl, calls } = fakeFetch();
    await mapterhornHeights({ fetchImpl: impl, decode: hillDecode })(hill);
    expect(calls.some((u) => u.includes('pdok'))).toBe(false);
  });
});

describe('PDOK', () => {
  it('asks for one point and reads the number', () => {
    const url = new URL(pdokUrl({ lat: 52.1, lon: 5.1 }));
    expect(url.searchParams.get('REQUEST')).toBe('GetFeatureInfo');
    expect(mapPdok({ features: [{ properties: { value_list: '3.25' } }] })).toBe(3.25);
    expect(mapPdok({ features: [{ properties: { value_list: '3.4028235e+38' } }] })).toBeUndefined();
    expect(mapPdok({})).toBeUndefined();
  });
});

describe('withTileHeights', () => {
  const line = { ok: true as const, line: { source: 'brouter' as const, points: hill } };
  const route: RouteFn = async () => line;

  it('keeps the line of the route planner when the elevation fails', async () => {
    const wrapped = withTileHeights(route, async () => ({ ok: false, reason: 'timeout' }));
    expect(await wrapped([], undefined)).toBe(line);
  });

  it('keeps the line when the elevation throws an error', async () => {
    const wrapped = withTileHeights(route, async () => {
      throw new Error('stuk');
    });
    expect(await wrapped([], undefined)).toBe(line);
  });

  it('asks for no elevation when time is up', async () => {
    const heights = vi.fn();
    const wrapped = withTileHeights(route, heights, () => 0);
    expect(await wrapped([], undefined)).toBe(line);
    expect(heights).not.toHaveBeenCalled();
  });

  it('waits no longer than the budget', async () => {
    const wrapped = withTileHeights(route, () => new Promise(() => {}), () => 20);
    expect(await wrapped([], undefined)).toBe(line);
  });

  it('puts the elevation on the line when it succeeds', async () => {
    const wrapped = withTileHeights(route, async (pts) => ({ ok: true, points: pts.map((p) => ({ ...p, ele: 1 })), height: { source: 'mapterhorn', kind: 'lidar' } }));
    const answer = await wrapped([], undefined);
    expect(answer.ok && answer.line.height).toEqual({ source: 'mapterhorn', kind: 'lidar' });
    expect(answer.ok && answer.line.source).toBe('brouter');
  });

  it('lets a failed route through', async () => {
    const failing: RouteFn = async () => ({ ok: false, reason: 'unmapped' });
    const heights = vi.fn();
    expect(await withTileHeights(failing, heights)([], undefined)).toEqual({ ok: false, reason: 'unmapped' });
    expect(heights).not.toHaveBeenCalled();
  });
});

describe('reliefOfPlaces', () => {
  const top = { name: 'Top', lat: 50.2, lon: 10.4 };
  const flatFar = { name: 'Ver', lat: 50.2, lon: 11.4 };
  const near = { name: 'Naast', lat: 50.201, lon: 10.401 };
  const k = (p: { name: string }) => p.name;

  it('one tile per box: two places in the same tile share it, the hill has relief', async () => {
    const { impl, calls } = fakeFetch();
    const r = await reliefOfPlaces([top, near, flatFar], k, { fetchImpl: impl, decode: hillDecode });
    expect(calls.length).toBe(2);
    expect(calls.every((u) => /\/13\/\d+\/\d+\.webp$/.test(u))).toBe(true);
    expect(r.get('Top')!).toBeGreaterThan(30);
    expect(r.get('Ver')!).toBeLessThan(30);
  });

  it('no tile at zoom 13: the parent at zoom 12', async () => {
    const { impl, calls } = fakeFetch({ missing13: true });
    const r = await reliefOfPlaces([top], k, { fetchImpl: impl, decode: hillDecode });
    expect(calls.some((u) => /\/12\//.test(u))).toBe(true);
    expect(r.get('Top')).toBeGreaterThan(0);
  });

  it('a broken server or too late: no number, no error', async () => {
    const broken = await reliefOfPlaces([top], k, { fetchImpl: fakeFetch({ broken: true }).impl, decode: hillDecode });
    expect(broken.get('Top')).toBeUndefined();
    vi.useFakeTimers();
    try {
      const pending = reliefOfPlaces([top], k, { fetchImpl: fakeFetch({ slowMs: 60_000 }).impl, decode: hillDecode, timeoutMs: 1000 });
      await vi.advanceTimersByTimeAsync(1001);
      expect((await pending).get('Top')).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('nothing asked: no request', async () => {
    const { impl, calls } = fakeFetch();
    expect((await reliefOfPlaces([], k, { fetchImpl: impl, decode: hillDecode })).size).toBe(0);
    expect(calls.length).toBe(0);
  });
});
