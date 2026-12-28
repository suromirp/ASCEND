// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFoundTurns, foundTurns, keepFoundTurns } from './foundTurns';

const route = (n: number) => [{ lat: 54, lon: 4 }, { lat: 54.001, lon: 4 + n / 100 }, { lat: 54, lon: 4 }];
const line = (n: number) => ({ points: route(n), hints: [{ at: 1, kind: 'around' as const, angle: 180 }] });

beforeEach(() => localStorage.clear());

describe('foundTurns', () => {
  it('knows the same route again, and no other one or the other way round', () => {
    keepFoundTurns(route(1), line(1));
    expect(foundTurns(route(1))).toEqual({ line: line(1), whole: true });
    expect(foundTurns(route(2))).toBeUndefined();
    const [a, b] = route(1);
    keepFoundTurns([a, b], line(1));
    expect(foundTurns([b, a])).toBeUndefined();
  });
  it('keeps the last eight', () => {
    for (let n = 1; n <= 9; n++) keepFoundTurns(route(n), line(n));
    expect(foundTurns(route(1))).toBeUndefined();
    expect(foundTurns(route(2))).toEqual({ line: line(2), whole: true });
  });
  it('forgets after a month, with another version, and with the start point', () => {
    keepFoundTurns(route(1), line(1));
    const kept = localStorage.getItem('ascend.foundTurns')!;
    vi.useFakeTimers({ now: Date.now() + 31 * 24 * 3_600_000 });
    expect(foundTurns(route(1))).toBeUndefined();
    vi.useRealTimers();
    localStorage.setItem('ascend.foundTurns', kept.replace(/"version":\d+/, '"version":0'));
    expect(foundTurns(route(1))).toBeUndefined();
    localStorage.setItem('ascend.foundTurns', kept.replace('"at":1,"kind"', '"at":9,"kind"'));
    expect(foundTurns(route(1))).toBeUndefined();
    localStorage.setItem('ascend.foundTurns', kept);
    expect(foundTurns(route(1))).toBeDefined();
    forgetFoundTurns();
    expect(foundTurns(route(1))).toBeUndefined();
  });
  it('gives nothing for a broken value, and does not fail when the phone is full', () => {
    localStorage.setItem('ascend.foundTurns', '{"a":1}');
    expect(foundTurns(route(1))).toBeUndefined();
    localStorage.setItem('ascend.foundTurns', '[null,{"route":"x"}]');
    expect(foundTurns(route(1))).toBeUndefined();
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    expect(() => keepFoundTurns(route(1), line(1))).not.toThrow();
    full.mockRestore();
  });

  it('remembers that the roundabouts did not answer', () => {
    keepFoundTurns(route(1), line(1), false);
    expect(foundTurns(route(1))).toEqual({ line: line(1), whole: false });
    keepFoundTurns(route(1), line(1));
    expect(foundTurns(route(1))?.whole).toBe(true);
  });
});
