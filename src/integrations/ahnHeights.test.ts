import { describe, expect, it, vi } from 'vitest';
import type { HeightFn } from '../models/route';
import { ahnBox, type AhnBox } from '../engine/route/ahn';
import { tiffOf } from '../engine/route/ahnPicture.testutil';
import { withTileHeights } from './elevationTiles';
import { ahnHeights, firstHeights, heightsInTurn } from './ahnHeights';

// A made-up line in Flevoland.
const line = [{ lat: 52.5, lon: 5.5 }, { lat: 52.503, lon: 5.505 }];
const boxOf = (url: string): AhnBox => {
  const n = (axis: string) => url.match(new RegExp(`SUBSET=${axis}\\((\\d+),(\\d+)\\)`))!.slice(1).map(Number);
  const cols = Number(url.match(/SCALESIZE=x\((\d+)\)/)![1]);
  const [[west, east], [south, north]] = [n('x'), n('y')];
  return { west, east, south, north, cell: (east - west) / cols };
};
const pdok = () => vi.fn(async (url: string) => new Response(tiffOf(boxOf(url), () => 7, true)));
const of = (fetchImpl: unknown, timeoutMs?: number) => ahnHeights({ fetchImpl: fetchImpl as typeof fetch, ...(timeoutMs ? { timeoutMs } : {}) });

describe('exact heights from PDOK', () => {
  it('sends a box of whole hundreds of metres, never the line, and gives the ground along it', async () => {
    const fetchImpl = pdok();
    const answer = await of(fetchImpl)(line);
    expect(answer).toMatchObject({ ok: true, height: { source: 'ahn', kind: 'lidar' } });
    expect(answer.ok && answer.points.every((p) => p.ele === 7)).toBe(true);
    const url = fetchImpl.mock.calls[0][0];
    expect(boxOf(url)).toEqual(ahnBox(line));
    expect(url).not.toMatch(/52\.5|5\.5/);
  });
  it('asks a second line in the same box not again', async () => {
    const fetchImpl = pdok();
    const heights = of(fetchImpl);
    await heights(line);
    await heights([line[1], line[0]]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
  it('never throws: an error page, no answer, too late, abroad', async () => {
    expect(await of(async () => new Response('busy'))(line)).toEqual({ ok: false, reason: 'untrusted' });
    expect(await of(async () => { throw new Error('x'); })(line)).toEqual({ ok: false, reason: 'error' });
    const slow = (_u: string, o: { signal: AbortSignal }) => new Promise((_r, no) => o.signal.addEventListener('abort', () => no(new Error('aborted'))));
    expect(await of(slow, 20)(line)).toEqual({ ok: false, reason: 'timeout' });
    const fetchImpl = pdok();
    expect(await of(fetchImpl)([{ lat: 47, lon: 10 }, { lat: 47.01, lon: 10 }])).toEqual({ ok: false, reason: 'missing' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('a PDOK that hangs costs the tiles neither their time nor a point of the route, and the next line does not wait', async () => {
    vi.useFakeTimers();
    try {
      const asked: string[] = [];
      const fetchImpl = ((url: string, o: { signal: AbortSignal }) => { asked.push(url); return new Promise((_r, no) => o.signal.addEventListener('abort', () => no(new Error('aborted')))); }) as unknown as typeof fetch;
      const heights = heightsInTurn({ fetchImpl });
      const first = heights(line);
      await vi.advanceTimersByTimeAsync(3_600);
      expect(asked.filter((u) => u.includes('pdok'))).toHaveLength(1);
      expect(asked.some((u) => u.includes('mapterhorn'))).toBe(true);
      const second = heights(line);
      await vi.advanceTimersByTimeAsync(20_000);
      await Promise.all([first, second]);
      expect(asked.filter((u) => u.includes('pdok'))).toHaveLength(1);
      expect(asked.some((u) => u.includes('wms'))).toBe(false);
      const plain = withTileHeights(async () => ({ ok: true, line: { source: 'brouter', points: line } }), firstHeights(ahnHeights({ fetchImpl }), async (points) => ({ ok: true, points: points.map((p) => ({ ...p, ele: 5 })), height: { source: 'mapterhorn', kind: 'lidar' } })));
      const made = plain(line);
      await vi.advanceTimersByTimeAsync(6_100);
      expect(await made).toMatchObject({ ok: true, line: { height: { source: 'mapterhorn' } } });
    } finally {
      vi.useRealTimers();
    }
  });
  it('goes on to the next source, and only then', async () => {
    const no: HeightFn = async () => ({ ok: false, reason: 'missing' });
    const yes: HeightFn = vi.fn(async (points) => ({ ok: true as const, points, height: { source: 'mapterhorn' as const, kind: 'lidar' as const } }));
    expect((await firstHeights(no, yes)(line)).ok).toBe(true);
    expect((await firstHeights(yes, no)(line)).ok).toBe(true);
    expect(yes).toHaveBeenCalledTimes(2);
  });
});
