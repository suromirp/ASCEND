import { describe, expect, it } from 'vitest';
import type { PlannedSession } from '../../models/training';
import { fixedLengthOf, makeShort, ownLength, settleShort } from './madeShort';

const row = (over: Partial<PlannedSession> = {}): PlannedSession => ({ id: 'a', templateId: 'tpl_long_run', scheduledDate: '2027-02-07', weekStartDate: '2027-02-01', status: 'planned', order: 0, ...over });

const TODAY = '2027-01-10';
const RACE = '2027-02-06';

describe('a training made shorter', () => {
  it('gets its own length back, also a fixed one, however often it was shortened', () => {
    expect(ownLength(makeShort(row(), 45, RACE), TODAY)).toEqual(row());
    expect(ownLength(makeShort(makeShort(row({ plannedMinutes: 80 }), 45, RACE), 30, RACE), TODAY)).toEqual(row({ plannedMinutes: 80 }));
  });
  it('keeps a length that something else gave it since, and what you fixed', () => {
    expect(ownLength({ ...makeShort(row(), 45, RACE), plannedMinutes: 60 }, TODAY)).toEqual(row({ plannedMinutes: 60 }));
    const fixed = { ...makeShort(row(), 45, RACE), lock: { by: 'user' as const, at: '2027-01-01T08:00:00.000Z' } };
    expect(ownLength(fixed, TODAY)).toBe(fixed);
  });
  it('stays short once the day it was made short for is behind you, and not on that day', () => {
    const short = makeShort(row({ plannedMinutes: 80 }), 45, RACE);
    expect(ownLength(short, RACE).plannedMinutes).toBe(80);
    expect(ownLength(short, '2027-02-07')).toBe(short);
  });
  it('tells another rule its own length and never the short one', () => {
    expect(fixedLengthOf(makeShort(row(), 45, RACE))).toBeUndefined();
    expect(fixedLengthOf(makeShort(row({ plannedMinutes: 80 }), 45, RACE))).toBe(80);
    expect(fixedLengthOf(row({ plannedMinutes: 60 }))).toBe(60);
  });
  it('drops a damaged length from a backup', () => {
    for (const was of [-5, Number.NaN, 'x' as unknown as number]) expect(ownLength(row({ plannedMinutes: 45, madeShort: { minutes: 45, for: RACE, was } }), TODAY)).toEqual(row());
  });
  it('is the same row when only the order of the fields differs', () => {
    const stored = { ...makeShort(row(), 45, RACE), blockQuiet: true as const };
    const { madeShort, plannedMinutes, ...rest } = stored;
    expect(settleShort([stored], [{ ...rest, plannedMinutes, madeShort }]).sessions[0]).toBe(stored);
    const other = { ...stored, scheduledDate: '2027-02-06' };
    expect(settleShort([stored], [other]).sessions[0]).toBe(other);
  });
  it('loses the mark when it is no longer short', () => {
    expect(settleShort([], [row({ madeShort: { minutes: 45, for: RACE } })]).sessions).toEqual([row()]);
  });
});
