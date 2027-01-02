import { describe, expect, it } from 'vitest';
import { tiredReason } from './tiredReason';
import type { MorningRule } from './morningRule';

const TODAY = '2026-11-03';
const rule = (askTired: boolean, date = TODAY): MorningRule => ({ date, signals: [], offCount: askTired ? 2 : 0, askTired, line: '' });

describe('tiredReason', () => {
  it('is silent without an answer and without a watch that is off', () => {
    expect(tiredReason(TODAY, [], undefined)).toBeUndefined();
    expect(tiredReason(TODAY, [], rule(false))).toBeUndefined();
  });

  it('follows the watch only when nothing was answered, and only for today', () => {
    expect(tiredReason(TODAY, [], rule(true))).toBe('watch');
    expect(tiredReason(TODAY, [], rule(true, '2026-11-02'))).toBeUndefined();
    expect(tiredReason(TODAY, [{ date: '2026-11-02', energy: 'op' }], rule(true))).toBe('watch');
  });

  it('lets your own answer win both ways', () => {
    expect(tiredReason(TODAY, [{ date: TODAY, energy: 'moe' }], rule(false))).toBe('tired');
    expect(tiredReason(TODAY, [{ date: TODAY, energy: 'op' }], undefined)).toBe('tired');
    expect(tiredReason(TODAY, [{ date: TODAY, energy: 'gewoon' }], rule(true))).toBeUndefined();
    expect(tiredReason(TODAY, [{ date: TODAY, allNormal: true }], rule(true))).toBeUndefined();
  });

  it('counts a bad night only when you said it yourself', () => {
    expect(tiredReason(TODAY, [{ date: TODAY, sleep: 'slecht' }], undefined)).toBe('slept');
    expect(tiredReason(TODAY, [{ date: TODAY, sleep: 'slecht', sleepSuggested: true }], undefined)).toBeUndefined();
    expect(tiredReason(TODAY, [{ date: TODAY, sleep: 'slecht', sleepSuggested: true }], rule(true))).toBe('watch');
    expect(tiredReason(TODAY, [{ date: TODAY, sleep: 'slecht', energy: 'fit' }], rule(true))).toBe('slept');
  });
});
