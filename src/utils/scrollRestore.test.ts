import { describe, expect, it } from 'vitest';
import { planRestore } from './scrollRestore';

const input = { target: 1800, scrollHeight: 3000, clientHeight: 800, elapsedMs: 0, timeoutMs: 2500 };

describe('planRestore', () => {
  it('puts back at once if the page is long enough', () => {
    expect(planRestore(input)).toEqual({ set: 1800, done: true });
  });

  it('waits while the page is still too short', () => {
    expect(planRestore({ ...input, scrollHeight: 1000, elapsedMs: 300 })).toEqual({ set: null, done: false });
  });

  it('puts exactly at the lowest point if the page is just long enough', () => {
    expect(planRestore({ ...input, scrollHeight: 2600 })).toEqual({ set: 1800, done: true });
  });

  it('gives up after the time and goes as far as it can', () => {
    expect(planRestore({ ...input, scrollHeight: 1500, elapsedMs: 2500 })).toEqual({ set: 700, done: true });
  });

  it('at the top there is no need to wait', () => {
    expect(planRestore({ ...input, target: 0, scrollHeight: 100 })).toEqual({ set: 0, done: true });
  });

  it('a page shorter than the screen gives 0', () => {
    expect(planRestore({ ...input, scrollHeight: 500, elapsedMs: 3000 })).toEqual({ set: 0, done: true });
  });

  it('round and negative values come out right', () => {
    expect(planRestore({ ...input, target: 1799.6 })).toEqual({ set: 1800, done: true });
    expect(planRestore({ ...input, target: -40 })).toEqual({ set: 0, done: true });
  });
});
