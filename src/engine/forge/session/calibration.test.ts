import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import { calibrationBlock, calibrationDone, calibrationRemoved, calibrationSlot, calibrationWanted, syncCalibrationFor, CALIBRATION_ACCEPT_FACT, isCalibrationRow, syncAutoCalibration, withAutoCalibration, withCalibrationTarget, CALIBRATION_AUTO_FACT, CALIBRATION_RIR } from './calibration';
import { mergeDraft, resumeDraft } from './forgeInput';
import { setCountEvent, unseenCount } from './forgeLog/forgeLogEvents';
import type { ForgeEvent } from '../../../models/forgeLog';
import { canRemoveRow, isOwnRow } from './forgeRows';
import type { IllnessEpisode } from '../../../models/illness';
import type { LeavePeriod } from '../../../models/leave';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';

// Made-up trainings.
const tpl = (id: string, extra: Partial<SessionTemplate> = {}): SessionTemplate => ({ id, name: id, type: 'strength', ...extra }) as SessionTemplate;
const planned = (id: string, templateId: string, scheduledDate: string, status: PlannedSession['status'] = 'planned'): PlannedSession =>
  ({ id, templateId, scheduledDate, weekStartDate: '2026-11-09', status, order: 0 });
const templates = [tpl('kracht'), tpl('tpl_mountain_hike', { type: 'adventure' }), tpl('test', { roles: ['test'] } as Partial<SessionTemplate>)];
const base = { date: '2026-11-10', planned: [] as PlannedSession[], templates };

describe('calibrationBlock', () => {
  it('is possible if nothing is in the way', () => {
    expect(calibrationBlock(base)).toBeUndefined();
  });
  it('waits four weeks after the last Akkoord', () => {
    expect(calibrationBlock({ ...base, lastAt: '2026-10-14' })).toBe('recent');
    expect(calibrationBlock({ ...base, lastAt: '2026-10-13' })).toBeUndefined();
  });
  it('no set in a week with a trek, also if it falls later in the week', () => {
    expect(calibrationBlock({ ...base, planned: [planned('a', 'tpl_mountain_hike', '2026-11-15')] })).toBe('trip');
  });
  it('no set in a week with a test, and not just before a trek in the next week', () => {
    expect(calibrationBlock({ ...base, planned: [planned('a', 'test', '2026-11-12')] })).toBe('test');
    expect(calibrationBlock({ ...base, date: '2026-11-15', planned: [planned('a', 'tpl_mountain_hike', '2026-11-16')] })).toBe('trip');
  });
  it('never if you are sick or building up after being sick', () => {
    const ill = (endDate?: string): IllnessEpisode[] => [{ id: 'z', kind: 'above_neck', startDate: '2026-11-08', ...(endDate ? { endDate } : {}) }];
    expect(calibrationBlock({ ...base, illness: ill() })).toBe('ill');
    // Reported better on the 9th after one day ill: two days of building up, and the 10th falls in them.
    expect(calibrationBlock({ ...base, illness: ill('2026-11-09') })).toBe('ill');
    expect(calibrationBlock({ ...base, date: '2026-11-20', illness: ill('2026-11-09') })).toBeUndefined();
  });
  it('never on a day without a gym, in a vacation or on a trek', () => {
    const leave = (kind: LeavePeriod['kind'], startDate: string, endDate: string): LeavePeriod[] => [{ id: 'v', kind, startDate, endDate }];
    expect(calibrationBlock({ ...base, leave: leave('no_gym', '2026-11-10', '2026-11-12') })).toBe('nogym');
    expect(calibrationBlock({ ...base, leave: leave('no_training', '2026-11-09', '2026-11-11') })).toBe('away');
    expect(calibrationBlock({ ...base, leave: leave('trek', '2026-11-10', '2026-11-11') })).toBe('away');
    // A trek later in the week or in the three days after, as a leave period.
    expect(calibrationBlock({ ...base, leave: leave('trek', '2026-11-14', '2026-11-16') })).toBe('trip');
    expect(calibrationBlock({ ...base, date: '2026-11-15', leave: leave('trek', '2026-11-17', '2026-11-18') })).toBe('trip');
    // Free days are time you have, and a vacation in another week touches nothing.
    expect(calibrationBlock({ ...base, leave: leave('free_days', '2026-11-10', '2026-11-12') })).toBeUndefined();
    expect(calibrationBlock({ ...base, leave: leave('no_training', '2026-11-20', '2026-11-22') })).toBeUndefined();
  });
  it('no calibration set on a training that Forge makes lighter, and no second one next to a running draft with a calibration set', () => {
    expect(calibrationBlock({ ...base, eased: true })).toBe('eased');
    expect(calibrationBlock({ ...base, pending: true })).toBe('pending');
    expect(calibrationBlock({ ...base, eased: false, pending: false })).toBeUndefined();
  });
  it('a skipped trek does not count', () => {
    expect(calibrationBlock({ ...base, planned: [planned('a', 'tpl_mountain_hike', '2026-11-15', 'skipped')] })).toBeUndefined();
  });
});

const row = (id: string, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id, kind: 'work', target: { repsLow: 6, repsHigh: 8, rir: 2, failure: true }, weightKg: 60, reps: 7, done: false, ...over });
const ex = (slot: string, exerciseId: string, rows: WorkoutRow[]): WorkoutExercise => ({ slot, exerciseId, name: exerciseId, known: true, timed: false, trainings: 5, rows, restSec: 120 });

describe('calibrationSlot', () => {
  it('picks the first compound exercise with an external weight', () => {
    const w = [ex('a', 'push-up', [row('a1')]), ex('b', 'bench-press', [row('b1')]), ex('c', 'barbell-row', [row('c1')])];
    expect(calibrationSlot(w)).toBe('b');
  });
  it('waits until you have done the exercise a few times', () => {
    expect(calibrationSlot([{ ...ex('b', 'bench-press', [row('b1')]), trainings: 2 }])).toBeUndefined();
    expect(calibrationSlot([{ ...ex('b', 'bench-press', [row('b1')]), trainings: undefined }])).toBeUndefined();
  });
  it('skips an exercise where a set has already been ticked', () => {
    expect(calibrationSlot([ex('b', 'bench-press', [row('b1', { done: true })])])).toBeUndefined();
  });
});

describe('withCalibrationTarget', () => {
  it('gives the last working set the reserve of the calibration set and leaves the rest as it was', () => {
    const before = ex('b', 'bench-press', [row('b1'), row('b2')]);
    const after = withCalibrationTarget(before);
    expect(after.rows[0]).toEqual(before.rows[0]);
    expect(after.rows[1]).toMatchObject({ weightKg: 60, done: false, target: { rir: CALIBRATION_RIR, failure: false } });
  });
});

describe('withAutoCalibration', () => {
  it('puts an added working set with one more in reserve on the main exercise, can be tapped away like any set', () => {
    const w = [ex('a', 'push-up', [row('a1')]), ex('b', 'bench-press', [row('b1'), row('b2')])];
    const r = withAutoCalibration(w)!;
    expect(r.slot).toBe('b');
    const b = r.workout[1];
    expect(b.rows).toHaveLength(3);
    const added = b.rows[2];
    expect(added.id).toBe(r.rowId);
    expect(isCalibrationRow(added)).toBe(true);
    expect(isOwnRow(added)).toBe(true);
    expect(canRemoveRow(b, added.id)).toBe(true);
    expect(added).toMatchObject({ kind: 'work', weightKg: 60, done: false, target: { rir: CALIBRATION_RIR, failure: false } });
    expect(b.rows.slice(0, 2)).toEqual(w[1].rows);
    expect(r.workout[0]).toBe(w[0]);
  });
  it('nothing without a main exercise', () => {
    expect(withAutoCalibration([ex('a', 'push-up', [row('a1')])])).toBeUndefined();
  });
  it('the day only counts with the calibration set ticked', () => {
    const r = withAutoCalibration([ex('b', 'bench-press', [row('b1')])])!;
    expect(calibrationDone(r.workout)).toBe(false);
    const done = r.workout.map((e) => ({ ...e, rows: e.rows.map((x) => ({ ...x, done: true })) }));
    expect(calibrationDone(done)).toBe(true);
    // Taken out: no calibration set, also when the rest is ticked.
    const gone = done.map((e) => ({ ...e, rows: e.rows.filter((x) => !isCalibrationRow(x)) }));
    expect(calibrationDone(gone)).toBe(false);
  });
});

describe('syncAutoCalibration: Lichter on or off and a reopened draft', () => {
  let n = 0;
  const id = () => `fe${++n}`;
  const plan = () => [ex('b', 'bench-press', [row('b1'), row('b2')])];
  const auto = (e: ForgeEvent) => e.kind === 'toegevoegd' && isCalibrationRow({ id: e.rowId });

  it('adds the set with a line in the history, and not twice', () => {
    const once = syncAutoCalibration(plan(), [], true, 1, id);
    expect(once.workout[0].rows.filter(isCalibrationRow)).toHaveLength(1);
    expect(once.log.filter(auto)).toHaveLength(1);
    expect(once.log[0].fact).toBe(CALIBRATION_AUTO_FACT);
    const twice = syncAutoCalibration(once.workout, once.log, true, 2, id);
    expect(twice.workout[0].rows).toHaveLength(3);
    expect(twice.log.filter(auto)).toHaveLength(1);
  });
  it('Lichter on removes it with its line; Terugzetten puts it back', () => {
    const open = syncAutoCalibration(plan(), [], true, 1, id);
    const eased = syncAutoCalibration(plan(), open.log, false, 2, id);
    expect(eased.workout[0].rows.some(isCalibrationRow)).toBe(false);
    expect(eased.log.filter(auto)).toHaveLength(0);
    const back = syncAutoCalibration(plan(), eased.log, true, 3, id);
    expect(back.workout[0].rows.some(isCalibrationRow)).toBe(true);
    expect(back.log.filter(auto)).toHaveLength(1);
  });
  it('a set you removed yourself does not come back, not after Lichter off either', () => {
    const open = syncAutoCalibration(plan(), [], true, 1, id);
    const r = open.workout[0].rows.find(isCalibrationRow)!;
    const log = [...open.log, setCountEvent('weggehaald', open.workout[0], r, '3', 2, 'fx')];
    expect(calibrationRemoved(log)).toBe(true);
    expect(syncAutoCalibration(plan(), log, true, 3, id).workout[0].rows.some(isCalibrationRow)).toBe(false);
  });
  it('a ticked calibration set always stays', () => {
    const open = syncAutoCalibration(plan(), [], true, 1, id);
    const done = open.workout.map((e) => ({ ...e, rows: e.rows.map((x) => ({ ...x, done: true })) }));
    const kept = syncAutoCalibration(done, open.log, false, 2, id);
    expect(kept.workout[0].rows.some(isCalibrationRow)).toBe(true);
    expect(kept.log.filter(auto)).toHaveLength(1);
  });
  it('a reopened draft that is planned again (Lichter changed) follows the same rule', () => {
    const open = syncAutoCalibration(plan(), [], true, 1, id);
    // A draft without a ticked set, made without "Lichter". Now "Lichter" is on, so `resumeDraft` plans again.
    const resumed = resumeDraft(open.workout, false, true, plan());
    expect(resumed[0].rows.some(isCalibrationRow)).toBe(false);
    const synced = syncAutoCalibration(resumed, open.log, false, 2, id);
    expect(synced.log.filter(auto)).toHaveLength(0);
  });
  it('the row of Forge does not count as touched: an untouched draft gets the plan of now, with the same calibration set', () => {
    const open = syncAutoCalibration(plan(), [], true, 1, id).workout;
    const now = withAutoCalibration(plan().map((e) => ({ ...e, rows: e.rows.map((x) => ({ ...x, weightKg: 62.5 })) })))!.workout;
    const merged = mergeDraft(open, now);
    expect(merged[0]).toBe(now[0]);
    expect(merged[0].rows.filter(isCalibrationRow)).toHaveLength(1);
  });
  it('the line added does not count in the sign of the history', () => {
    const open = syncAutoCalibration(plan(), [], true, 1, id);
    expect(unseenCount(open.log, 0, open.workout)).toBe(0);
  });
});

describe('calibrationWanted: the mode decides, also for a draft', () => {
  it('Uit never wants a calibration set, not even if the draft still had it', () => {
    expect(calibrationWanted('uit', false, true)).toBe(false);
  });
  it('Automatisch wants it if nothing holds it back', () => {
    expect(calibrationWanted('automatisch', false, false)).toBe(true);
    expect(calibrationWanted('automatisch', true, false)).toBe(false);
  });
  it('Vragen keeps only a set you accepted', () => {
    expect(calibrationWanted('vragen', false, false)).toBe(false);
    expect(calibrationWanted('vragen', false, true)).toBe(true);
    expect(calibrationWanted('vragen', true, true)).toBe(false);
  });
});

describe('Akkoord on the calibration set and then Lichter', () => {
  let n = 0;
  const id = () => `fe${++n}`;
  const plan = () => [ex('b', 'bench-press', [row('b1'), row('b2')])];
  it('the accepted set goes away with Lichter and comes back with Terugzetten, with its own line', () => {
    const accepted = syncAutoCalibration(plan(), [], true, 1, id, CALIBRATION_ACCEPT_FACT);
    expect(accepted.log[0].fact).toBe(CALIBRATION_ACCEPT_FACT);
    const eased = syncAutoCalibration(plan(), accepted.log, calibrationWanted('vragen', true, true), 2, id);
    expect(eased.workout[0].rows.some(isCalibrationRow)).toBe(false);
    const back = syncAutoCalibration(plan(), eased.log, calibrationWanted('vragen', false, true), 3, id);
    expect(back.workout[0].rows.some(isCalibrationRow)).toBe(true);
  });
  it('the day only counts with the set ticked, not after Akkoord', () => {
    const accepted = syncAutoCalibration(plan(), [], true, 1, id, CALIBRATION_ACCEPT_FACT);
    expect(calibrationDone(accepted.workout)).toBe(false);
  });
  it('a draft with an open calibration set loses it if the mode is Uit', () => {
    const open = syncAutoCalibration(plan(), [], true, 1, id);
    const off = syncAutoCalibration(open.workout, open.log, calibrationWanted('uit', false, true), 2, id);
    expect(off.workout[0].rows.some(isCalibrationRow)).toBe(false);
    expect(off.log.some((e) => e.kind === 'toegevoegd')).toBe(false);
  });
});

describe('Akkoord, Lichter on, Terugzetten as one path (like the screen)', () => {
  it('the accepted set comes back, with the Akkoord sentence in the history', () => {
    let n = 0;
    const id = () => `fe${++n}`;
    const plan = () => [ex('b', 'bench-press', [row('b1'), row('b2')])];
    const free = { mode: 'vragen' as const, blocked: false, accepted: true };
    const accepted = syncAutoCalibration(plan(), [], true, 1, id, CALIBRATION_ACCEPT_FACT);
    const eased = syncCalibrationFor(plan(), accepted.log, { ...free, blocked: true }, 2, id);
    expect(eased.workout[0].rows.some(isCalibrationRow)).toBe(false);
    const back = syncCalibrationFor(plan(), eased.log, free, 3, id);
    expect(back.workout[0].rows.filter(isCalibrationRow)).toHaveLength(1);
    expect(back.workout[0].rows).toHaveLength(3);
    expect(back.log.find((e) => e.kind === 'toegevoegd')?.fact).toBe(CALIBRATION_ACCEPT_FACT);
  });
  it('without Akkoord nothing is added with Vragen', () => {
    const none = syncCalibrationFor([ex('b', 'bench-press', [row('b1')])], [], { mode: 'vragen', blocked: false, accepted: false }, 1, () => 'x');
    expect(none.workout[0].rows.some(isCalibrationRow)).toBe(false);
  });
  it('Automatisch keeps its own sentence', () => {
    const auto = syncCalibrationFor([ex('b', 'bench-press', [row('b1')])], [], { mode: 'automatisch', blocked: false, accepted: false }, 1, () => 'x');
    expect(auto.log[0].fact).toBe(CALIBRATION_AUTO_FACT);
  });
});
