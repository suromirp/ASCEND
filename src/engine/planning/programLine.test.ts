import { describe, expect, it } from 'vitest';
import type { SetTarget } from '../../models/training';
import { programLine } from './programLine';

const set = (over: Partial<SetTarget> = {}): SetTarget => ({ repsLow: 8, repsHigh: 10, rir: 2, ...over });
const fail = set({ repsLow: 9, repsHigh: 9, rir: 0, failure: true });

describe('the prescription line above the sets', () => {
  it('merges equal sets with a range and reserve', () => {
    expect(programLine([set(), set(), set(), set()])).toBe('4 sets van 8 tot 10 met 2 over');
  });

  it('names a single number of reps without a range', () => {
    const five = set({ repsLow: 5, repsHigh: 5, rir: 1 });
    expect(programLine([five, five])).toBe('2 sets van 5 met 1 over');
    expect(programLine([five])).toBe('1 set van 5 met 1 over');
  });

  it('merges equal sets to failure', () => {
    expect(programLine([fail, fail, fail, fail])).toBe('4 sets van 9+ herhalingen tot falen');
  });

  it('puts different sets briefly one after another', () => {
    expect(programLine([set(), set(), fail])).toBe('2 sets van 8 tot 10 met 2 over, dan 1 set van 9+ tot falen');
  });

  it('says the reserve per set when only that differs', () => {
    const base = { repsLow: 4, repsHigh: 6 };
    expect(programLine([set({ ...base, rir: 1 }), set({ ...base, rir: 2 }), set({ ...base, rir: 3 })])).toBe('3 sets van 4 tot 6 met 1, 2 en 3 over');
  });

  it('names an open set without a spotter with its reserve', () => {
    expect(programLine([set({ repsLow: 7, repsHigh: 7, rir: 1, open: true }), set({ repsLow: 7, repsHigh: 9, rir: 2 })])).toBe('1 set van 7+ met 1 over, dan 1 set van 7 tot 9 met 2 over');
  });
});
