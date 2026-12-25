import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { leftOutMinutes } from '../../history/sessionMerge';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { plannedMinutesOf, setExtraSessionMinutes, setLearnedDurations } from '../../planning/substitutions';
import { setLeftOutPain } from './leftOutPain';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { withLeftOutItem } from './leftOutExercise';
import { comesBackIn, comesBackNote, comesBackSlots, leftOutInput, leftOutOf, leftOutPairs, waitsNow, type LeftOutSituation } from './leftOutFacts';

const { templates } = buildDefaultProgramData();
const MON = '2026-11-02';
const d = (n: number) => addDays(MON, n);
const ps = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0 });
const ua = ps('ua', 'tpl_upper_a', d(1));
const ub = ps('ub', 'tpl_upper_b', d(4));
const bench = { slot: 'ex1', name: 'Barbell Bench Press' };
const log = (over: Partial<SessionLog> = {}): SessionLog => ({ id: 'l1', plannedSessionId: 'ua', templateId: 'tpl_upper_a', type: 'strength', completedDate: d(1), completedAt: `${d(1)}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', leftOut: [bench], ...over });
const now = (over: Partial<LeftOutSituation> = {}): LeftOutSituation => ({ sessions: [ua, ub], logs: [log()], injuries: [], illness: undefined, reentryWeeks: undefined, program: null, model: undefined, pause: {}, today: d(1), ...over });

const ex = (slot: string, done: number, over: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  slot, exerciseId: slot, name: slot, known: true, restSec: 90, timed: false,
  rows: [{ id: `${slot}-w`, kind: 'warmup', done: true, target: {} }, ...[0, 1].map((i) => ({ id: `${slot}-${i}`, kind: 'work', done: i < done, target: {} }))],
  ...over,
} as WorkoutExercise);

describe('leftOutOf', () => {
  it('names an exercise without one ticked work set; a warm-up alone is not doing it, one set is', () => {
    expect(leftOutOf([ex('a', 2), ex('b', 0), ex('c', 1)])).toEqual([{ slot: 'b', name: 'b' }]);
  });
  it('keeps the name of the plan after a swap, and leaves out what you added today', () => {
    expect(leftOutOf([ex('a', 1), ex('b', 0, { name: 'Machine', swappedFrom: 'Barbell' }), ex('erbij:x', 0)])).toEqual([{ slot: 'b', name: 'Barbell' }]);
  });
  it('says nothing when no work set was ticked at all', () => {
    expect(leftOutOf([ex('a', 0), ex('b', 0)])).toEqual([]);
  });
});

describe('leftOutInput', () => {
  it('gives the training, its log and the slots', () => {
    expect(leftOutInput(log(), now())).toMatchObject({ source: { id: 'ua' }, logId: 'l1', slots: ['ex1'], painSpots: [] });
  });
  it('nothing for a loose or shorter training, or without the fact', () => {
    expect(leftOutInput(log({ plannedSessionId: undefined }), now())).toBeUndefined();
    expect(leftOutInput(log({ variant: 'short' }), now())).toBeUndefined();
    expect(leftOutInput(log({ leftOut: undefined }), now())).toBeUndefined();
  });
  it('nothing on a day you were ill or were building up again', () => {
    const ill = (startDate: string, endDate?: string) => now({ illness: [{ id: 'i', kind: 'fever', startDate, ...(endDate ? { endDate } : {}) }] as unknown as LeftOutSituation['illness'] });
    expect(leftOutInput(log(), ill(d(0)))).toBeUndefined();
    expect(leftOutInput(log(), ill(d(-4), d(0)))).toBeUndefined();
    expect(leftOutInput(log(), ill(d(-60), d(-55)))).toBeDefined();
  });
  it('takes the pain of this training and every open complaint along, not a closed one', () => {
    const note = (bodyPart: string, resolvedDate?: string) => ({ id: bodyPart, date: d(-3), bodyPart, severity: 'licht' as const, ...(resolvedDate ? { resolvedDate } : {}) });
    const input = leftOutInput(log({ painReports: [{ area: 'Schouder', score: 3 }] as SessionLog['painReports'] }), now({ injuries: [note('Knie'), note('Enkel', d(-1))] }));
    expect(input?.painSpots).toEqual(['Schouder', 'Knie']);
  });
  it('an exercise left out earlier this week counts as seen, also when it was the one that came back', () => {
    const before = log({ id: 'l0', plannedSessionId: 'ub', leftOut: [{ slot: 'inhaal:ex1', name: 'Barbell Bench Press' }] });
    expect(leftOutInput(log(), now({ logs: [log(), before] }))?.earlier.has('bench-press')).toBe(true);
    const lastWeek = log({ id: 'l0', plannedSessionId: 'old', leftOut: [bench] });
    expect(leftOutInput(log(), now({ sessions: [ua, ub, ps('old', 'tpl_upper_a', d(-6))], logs: [log(), lastWeek] }))?.earlier.size).toBe(0);
  });
});

describe('what comes back in a training', () => {
  const host = withLeftOutItem(ub, { slot: 'ex1', templateId: 'tpl_upper_a', sets: 3, fromId: 'l1', minutes: 7 }, { id: 'c', at: 'now' });
  const ctx = { sessions: [ua, host], logs: [log()], templates, model: undefined };

  it('names it with its day for Week, the sheet and Forge', () => {
    expect(comesBackIn(host, ctx)).toMatchObject([{ name: 'Barbell Bench Press', sets: 3, leftOutOn: d(1) }]);
    expect(comesBackNote(host, ctx)).toBe('+ 1 oefening');
    expect([...comesBackSlots(host, ctx).keys()]).toEqual(['inhaal:ex1']);
    expect(comesBackSlots(undefined, ctx).size).toBe(0);
  });
  it('no longer once the log it came from is gone', () => {
    expect(comesBackNote(host, { ...ctx, logs: [log({ id: 'l2' })] })).toBeUndefined();
  });
  it('the training has its new length as long as the exercise comes back', () => {
    const minutes = (logs: SessionLog[], row = host) => leftOutMinutes([ua, row], logs).map((r) => r.minutes);
    expect(minutes([log()])).toEqual([7]);
    expect(minutes([])).toEqual([]);
    expect(minutes([log()], { ...host, scheduledDate: d(12) })).toEqual([]);
  });
  it('comes on top of the length Week shows, also one learned from your logs, but a fixed length stays', () => {
    const t = templates.find((x) => x.id === 'tpl_upper_b')!;
    const shown = (plannedMinutes?: number) => plannedMinutesOf({ scheduledDate: host.scheduledDate, ...(plannedMinutes ? { plannedMinutes } : {}) }, t, null);
    setLearnedDurations({ tpl_upper_b: 100 });
    setExtraSessionMinutes(leftOutMinutes([ua, host], [log()]));
    expect([shown(), shown(60)]).toEqual([107, 60]);
    setExtraSessionMinutes([]);
    expect(shown()).toBe(100);
    setLearnedDurations({});
  });
  it('the sheet says what waits because of pain', () => {
    const at = d(1);
    setLeftOutPain([{ id: 'n', date: at, bodyPart: 'Pols', severity: 'licht' }], at);
    expect(comesBackIn(host, ctx)).toEqual([]);
    expect(waitsNow(host, ctx).map((r) => r.name)).toEqual(['Barbell Bench Press']);
    setLeftOutPain([], at);
    expect(waitsNow(host, ctx)).toEqual([]);
  });
  it('two halves of a superset come back together, one half comes back alone', () => {
    const model = { supersets: { tpl_upper_a: [['ex1', 'ex4']] } } as unknown as Parameters<typeof leftOutPairs>[1];
    expect(leftOutPairs(host, model)).toEqual([]);
    const both = withLeftOutItem(host, { slot: 'ex4', templateId: 'tpl_upper_a', sets: 2, fromId: 'l1' }, { id: 'c', at: 'now' });
    expect(leftOutPairs(both, model)).toEqual([['inhaal:ex1', 'inhaal:ex4']]);
  });
});
