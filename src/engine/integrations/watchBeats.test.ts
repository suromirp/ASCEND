import { describe, expect, it } from 'vitest';
import { beatsSummary, checkBeats, type Beats } from './watchBeats';

const EASY: Beats = [145, 159];
const HARD: Beats = [170, 180];

describe('the beats intervals.icu made', () => {
  it('are right up to two beats off, repeated or not', () => {
    expect(checkBeats([EASY], [[145, 159]])).toEqual({ status: 'ok' });
    expect(checkBeats([EASY, HARD], [[143, 160], HARD, EASY, HARD])).toEqual({ status: 'ok' });
  });

  it('are off when one step differs more, whichever side it is on', () => {
    expect(checkBeats([EASY], [[142, 159]])).toEqual({ status: 'off', want: EASY, got: [142, 159] });
    expect(checkBeats([EASY, HARD], [EASY])).toEqual({ status: 'off', want: HARD, got: EASY });
    expect(checkBeats([EASY], [EASY, HARD])).toEqual({ status: 'off', want: EASY, got: HARD });
  });

  it('are unknown without beats in the file, never right', () => {
    expect(checkBeats([EASY], [])).toEqual({ status: 'unknown' });
    expect(checkBeats([EASY], [EASY, null])).toEqual({ status: 'unknown' });
    expect(checkBeats([], [EASY])).toEqual({ status: 'unknown' });
  });

  it('count as checked only when every workout with beats was', () => {
    const ok = { beats: [EASY], check: { status: 'ok' } as const };
    expect(beatsSummary([ok, {}])).toBe('ok');
    expect(beatsSummary([ok, { beats: [EASY] }])).toBeUndefined();
    expect(beatsSummary([ok, { beats: [EASY], check: { status: 'unknown' } }])).toBeUndefined();
    expect(beatsSummary([ok, { beats: [EASY], check: { status: 'off', want: EASY, got: HARD } }])).toBe('off');
    expect(beatsSummary([{}])).toBeUndefined();
  });
});
