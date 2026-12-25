import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { addDays } from '../../../utils/dates';
import { blockReviewFor, focusGroupsOf, reviewCounts, type BlockReview } from './blockReview';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

// All made up.
const START = '2026-03-02';
const strategy: StrengthProgramStrategy = {
  id: 'blok', source: 'manual', startDate: START, plannedBlockWeeks: 8, plannedEndDate: addDays(START, 56), sessionsPerWeek: 1, splitType: 'full_body',
  sessionTemplateIds: ['t'], status: 'active', createdAt: '2026-02-20T08:00:00.000Z', updatedAt: '2026-02-20T08:00:00.000Z',
};
const template = { id: 't', name: 'Full A', type: 'strength', durationVariants: { full: 60, short: 45, minimum: 20 }, exercises: [{ id: 'a', exerciseName: 'Lat Pulldown', sets: 3, reps: '8-10' }] } as unknown as SessionTemplate;

const set = (weightKg: number, reps = 8, rir: number | undefined = 2): SetLog => ({ weightKg, reps, ...(rir !== undefined ? { rir } : {}) });
interface Done { id: string; name: string; sets: SetLog[] }
const log = (day: number, done: Done[], extra: Partial<SessionLog> = {}): SessionLog => {
  const date = addDays(START, day);
  return { id: `l${day}`, plannedSessionId: `p${day}`, templateId: 't', type: 'strength', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData: done.map((d) => ({ exerciseId: d.id, exerciseName: d.name, sets: d.sets })), ...extra } as unknown as SessionLog;
};
const planned = (days: number[]): PlannedSession[] => days.map((d) => ({ id: `p${d}`, templateId: 't', scheduledDate: addDays(START, d), status: 'planned' }) as unknown as PlannedSession);
const WEEKS = [0, 7, 14, 21, 28, 35, 42, 49];
const lat = (kg: number, reps = 8, rir: number | undefined = 2): Done => ({ id: 'lat-pulldown', name: 'Lat Pulldown', sets: [set(kg, reps, rir), set(kg, reps, rir)] });
const curl = (kg: number, reps = 10): Done => ({ id: 'barbell-curl', name: 'Barbell Curl', sets: [set(kg, reps)] });

const review = (logs: SessionLog[], over: { model?: StrengthSettings; today?: string; days?: number[]; strategy?: Partial<StrengthProgramStrategy>; milestones?: StrengthMilestoneRow[]; leftOut?: (id: string) => boolean; bodyKg?: number | null; eased?: string[] } = {}): BlockReview => blockReviewFor({
  strategy: { ...strategy, ...over.strategy }, model: over.model, logs, planned: planned(over.days ?? WEEKS), templates: [template], milestones: over.milestones ?? [], program: undefined,
  ...(over.bodyKg === null ? {} : { bodyKg: over.bodyKg ?? 80 }), leftOut: over.leftOut ?? (() => false), easedLogs: new Set(over.eased ?? []), today: over.today ?? addDays(START, 60),
});
const rug: StrengthSettings = { forgePlan: { blok: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: START, levels: { rug: 'meer' } } } } };
const rising = WEEKS.map((d, i) => log(d, [lat(50 + 2.5 * i)]));

describe('what was done', () => {
  it('counts trainings and sets against the plan, per week from the first day of the block', () => {
    const r = review(rising.slice(0, 6));
    expect(r.weeks).toHaveLength(8);
    expect(r.trainings).toEqual({ done: 6, planned: 8, noSets: 0 });
    expect(r.sets).toEqual({ done: 12, planned: 24 });
    expect(r.silentWeeks).toBe(2);
    expect(r.short).toBe(false);
  });

  it('what the plan took away is not planned and gives no silent week', () => {
    const r = review(rising.slice(0, 6), { leftOut: (id) => id === 'p42' || id === 'p49' });
    expect(r.trainings).toEqual({ done: 6, planned: 6, noSets: 0 });
    expect(r.silentWeeks).toBe(0);
  });

  it('a log on the end date belongs to the last week, one after it or before the start to none', () => {
    const r = review([log(-3, [lat(50)]), ...rising, log(56, [lat(70)]), log(58, [lat(70)])]);
    expect(r.trainings.done).toBe(9);
    expect(r.weeks[7].done).toBe(4);
  });

  it('a light week asks fewer sets', () => {
    const model: StrengthSettings = { forgePlan: { blok: { lightWeeks: [{ weekStart: START, setsFactor: 0.5, from: 'blokeinde', at: '2026-03-01T08:00:00.000Z' }] } } };
    expect(review(rising, { model }).weeks.map((w) => w.planned).slice(0, 2)).toEqual([2, 3]);
  });

  it('an open block is counted until today, and today is not missed yet', () => {
    const r = review(rising.slice(0, 5), { strategy: { plannedEndDate: undefined }, today: addDays(START, 35) });
    expect(r.to).toBe(addDays(START, 35));
    expect(r.trainings).toEqual({ done: 5, planned: 5, noSets: 0 });
  });

  it('a block with an end between two weeks has a last week of its own', () => {
    expect(review(rising, { strategy: { plannedEndDate: addDays(START, 59) }, today: addDays(START, 70) }).weeks).toHaveLength(9);
  });

  it('under three weeks, or without a training, only what was done', () => {
    const early = review(rising.slice(0, 3), { strategy: { plannedEndDate: addDays(START, 18) }, model: rug });
    expect(early).toMatchObject({ short: true, others: [], trainings: { done: 3 } });
    expect(early.focus).toBeUndefined();
    expect(review([]).short).toBe(true);
  });
});

describe('stronger, level or less', () => {
  const back = (logs: SessionLog[], over = {}) => review(logs, over).others.find((g) => g.group === 'rug');

  it('compares the middle of the first three with the middle of the last three, in real sets', () => {
    const g = back(rising);
    expect(g).toMatchObject({ state: 'up', up: 1, measured: 1 });
    expect(g?.row).toMatchObject({ name: 'Underhand Grip Cable Lat Pulldown', from: { kg: 52.5, reps: 8 }, to: { kg: 65, reps: 8 }, change: { unit: 'kg', by: 12.5 }, fromAt: 1, toAt: 6 });
    expect(g?.row?.points).toHaveLength(8);
  });

  it('one strong day at the end is no progress', () => {
    const flat = WEEKS.map((d, i) => log(d, [lat(i === 7 ? 57.5 : 50)]));
    expect(back(flat)).toMatchObject({ state: 'same' });
    expect(back(flat)?.row?.change).toBeUndefined();
  });

  it('shows an ordinary training and not the peak of the last three', () => {
    const peak = WEEKS.map((d, i) => log(d, [lat([40, 40, 40, 45, 47.5, 60, 50, 52.5][i])]));
    expect(back(peak)?.row).toMatchObject({ state: 'up', to: { kg: 52.5 } });
  });

  it('less is less', () => {
    const falling = WEEKS.map((d, i) => log(d, [lat(70 - 2.5 * i)]));
    expect(back(falling)).toMatchObject({ state: 'down', down: 1 });
    expect(back(falling)?.row?.change?.by).toBeLessThan(0);
  });

  it('more reps with the same weight counts, in reps', () => {
    const more = WEEKS.map((d, i) => log(d, [lat(50, 6 + i)]));
    expect(back(more)?.row).toMatchObject({ state: 'up', change: { unit: 'reps' }, from: { kg: 50, reps: 7 } });
    expect(back(more)?.row?.points?.map((p) => p.value)).toEqual([6, 7, 8, 9, 10, 11, 12, 13].filter((n) => n >= 7));
  });

  it('a heavier set of fewer reps does not flatter', () => {
    const lower = WEEKS.map((d, i) => log(d, [i < 4 ? lat(60, 10) : lat(65, 6)]));
    expect(back(lower)?.state).not.toBe('up');
  });

  it('less reserve with the same sets is not less strength on the screen', () => {
    // The estimate falls, but the sets are the same: nothing to show, so level.
    const tired = WEEKS.map((d, i) => log(d, [lat(50, 8, i < 4 ? 4 : 0)]));
    expect(back(tired)?.state).toBe('same');
  });

  it('without reps in reserve the heaviest set stands for the training', () => {
    expect(back(WEEKS.map((d, i) => log(d, [{ ...lat(50 + 2.5 * i), sets: [{ weightKg: 50 + 2.5 * i, reps: 8 }] }])))).toMatchObject({ state: 'up' });
  });

  it('too few trainings, or too close together, gives no verdict', () => {
    expect(back(rising.slice(0, 2))).toMatchObject({ state: 'few', measured: 0, row: { sessions: 2 } });
    expect(back([0, 2, 4].map((d) => log(d, [lat(50 + d)])))).toMatchObject({ state: 'few' });
  });

  it('a light week does not count as the end', () => {
    const logs = WEEKS.map((d, i) => log(d, [i >= 6 ? lat(50, 6) : lat(50 + 2.5 * i)]));
    const weekStarts = [addDays(START, 42), addDays(START, 49)];
    const model: StrengthSettings = { forgePlan: { blok: { lightWeeks: weekStarts.map((weekStart) => ({ weekStart, setsFactor: 0.5, from: 'zelf' as const, at: '2026-03-01T08:00:00.000Z' })) } } };
    expect(back(logs, { model })).toMatchObject({ state: 'up', row: { sessions: 6 } });
  });

  it('less help on a machine is progress', () => {
    const help = WEEKS.map((d, i) => log(d, [{ id: 'assisted-pull-up', name: 'Machine-Assisted Pull-Up', sets: [set(-(40 - 2.5 * i))] }]));
    expect(back(help)?.row).toMatchObject({ state: 'up', kind: 'help', change: { unit: 'kg' }, from: { kg: 37.5 }, to: { kg: 25 } });
    expect(back(help)?.row?.change?.by).toBeGreaterThan(0);
  });
});

describe('the hard cases', () => {
  it('a machine in another gym is not compared; a dumbbell or bar is', () => {
    const moved = (e: (kg: number) => Done) => WEEKS.slice(0, 4).map((d, i) => log(d, [e(50 + 5 * i)], { gymProfileId: i < 2 ? 'thuis' : 'stad' }));
    const cable = review(moved(lat)).others[0];
    expect(cable).toMatchObject({ state: 'gym', measured: 0, row: { gymSince: addDays(START, 14) } });
    const bar = review(moved((kg) => ({ id: 'bench-press', name: 'Bench Press', sets: [set(kg)] }))).others[0];
    expect(bar).toMatchObject({ group: 'borst', state: 'up' });
  });

  it('a machine is compared within the gym with the most trainings', () => {
    const logs = WEEKS.map((d, i) => log(d, [lat(i < 6 ? 50 + 2.5 * i : 20)], { gymProfileId: i < 6 ? 'thuis' : 'stad' }));
    expect(review(logs).others[0]).toMatchObject({ state: 'up', row: { sessions: 6 } });
  });

  it('an exercise that was swapped in is new, unless you knew it already', () => {
    const model = { exerciseSwaps: { t: { a: [{ from: 'dumbbell-preacher-curl', to: 'barbell-curl', since: START }] } } } as StrengthSettings;
    const logs = WEEKS.map((d, i) => log(d, [curl(20 + i)]));
    expect(review(logs, { model }).others[0]).toMatchObject({ group: 'armen', state: 'new', row: { insteadOf: 'Dumbbell Preacher Curl' } });
    expect(review([log(-20, [curl(18)]), ...logs], { model }).others[0]).toMatchObject({ state: 'up' });
  });

  it('one up and one down is level, without a row that says otherwise', () => {
    const logs = WEEKS.map((d, i) => log(d, [curl(20 + 2 * i), { id: 'triceps-pushdown', name: 'Triceps Pushdown', sets: [set(40 - 2 * i)] }]));
    const arms = review(logs).others.find((g) => g.group === 'armen');
    expect(arms).toMatchObject({ state: 'same', up: 1, down: 1, measured: 2 });
    expect(arms?.row).toBeUndefined();
  });

  it('the focus stands apart, and its exercises are not told twice', () => {
    const r = review(WEEKS.map((d, i) => log(d, [lat(50 + 2.5 * i), curl(20)])), { model: rug });
    expect(r.focus).toMatchObject({ groups: ['rug'], ownMuscles: false, state: 'up' });
    expect(r.others.map((g) => g.group)).toEqual(['armen']);
    expect(reviewCounts(r.others)).toEqual({ up: 0, same: 1, down: 0 });
  });

  it('reads the focus of an older block and of your own muscles', () => {
    expect(focusGroupsOf({ muscles: ['biceps', 'triceps'], from: START })).toEqual(['armen']);
    const own = review(rising, { model: { forgePlan: { blok: { focus: { muscles: ['lats', 'biceps'], from: START } } } } });
    expect(own.focus).toMatchObject({ groups: [], ownMuscles: true, state: 'up' });
  });

  it('milestones of this block only, the lift first', () => {
    const row = (milestoneId: string, day: number) => ({ id: milestoneId, milestoneId, clearedDate: addDays(START, day), sourceSessionLogId: 'l0' }) as StrengthMilestoneRow;
    const r = review(rising, { milestones: [row('volhouden:25', 10), row('lift:squat:1', 20), row('volhouden:10', -5), row('vooruitgang:lat-pulldown', 30)] });
    expect(r.milestones.map((m) => m.milestoneId)).toEqual(['lift:squat:1', 'vooruitgang:lat-pulldown', 'volhouden:25']);
  });

  it('nothing in the logs changes', () => {
    const before = JSON.stringify(rising);
    review(rising, { model: rug });
    expect(JSON.stringify(rising)).toBe(before);
  });
});

describe('what the app cannot see', () => {
  const back = (logs: SessionLog[], over = {}) => review(logs, over).others.find((g) => g.group === 'rug');
  const push = (reps: number, weightKg = 0): Done => ({ id: 'push-up', name: 'Push-Up', sets: [set(weightKg, reps)] });

  it('a training logged without sets is done, and gives no silent week', () => {
    const r = review(WEEKS.map((d) => log(d, [], { strengthData: undefined })));
    expect(r).toMatchObject({ trainings: { done: 8, planned: 8, noSets: 8 }, silentWeeks: 0, short: true, others: [] });
  });

  it('an older block with only a number of weeks ends where the block row says', () => {
    const r = review([...rising, log(100, [lat(90)])], { strategy: { plannedEndDate: undefined }, today: addDays(START, 120) });
    expect(r.to).toBe(addDays(START, 56));
    expect(r.weeks).toHaveLength(8);
    expect(r.trainings.done).toBe(8);
  });

  it('a machine of the gym you left before the block does not hide the progress in the new one', () => {
    const before = [-28, -21, -14, -7].map((d) => log(d, [lat(100)], { gymProfileId: 'oud' }));
    const now = WEEKS.map((d, i) => log(d, [lat(50 + 2.5 * i)], { gymProfileId: 'nieuw' }));
    expect(back([...before, ...now])).toEqual(back(now));
    expect(back(now)?.state).toBe('up');
  });

  it('done but not measurable says so, and never that you trained too little', () => {
    const help = WEEKS.map((d, i) => log(d, [{ id: 'assisted-pull-up', name: 'Machine-Assisted Pull-Up', sets: [set(-(40 - 2.5 * i))] }]));
    expect(back(help, { bodyKg: null })).toMatchObject({ state: 'load', row: { sessions: 8, noBodyKg: true } });
    const band = WEEKS.map((d) => log(d, [{ ...lat(20), sets: [{ reps: 10, band: 'zwaar' } as unknown as SetLog] }]));
    expect(back(band)).toMatchObject({ state: 'load', row: { sessions: 8 } });
    expect(back(band)?.row?.noBodyKg).toBeUndefined();
  });

  it('body weight compares in reps, also without your weight, and its line is in reps', () => {
    for (const bodyKg of [null, 80]) {
      const chest = review(WEEKS.map((d, i) => log(d, [push(8 + i)])), { bodyKg }).others[0];
      expect(chest).toMatchObject({ group: 'borst', state: 'up', row: { kind: 'body', change: { unit: 'reps' } } });
    }
    const level = review(WEEKS.map((d, i) => log(d, [push(10 + (i % 2))]))).others[0];
    expect(level.row?.points?.every((p) => p.value >= 10)).toBe(true);
  });

  it('lighter legs on purpose are no measure of your legs, but the training counts', () => {
    const legs = WEEKS.map((d, i) => log(d, [{ id: 'leg-press', name: 'Leg Press', sets: [set(i < 5 ? 100 : 60)] }]));
    const r = review(legs, { eased: ['l35', 'l42', 'l49'] });
    expect(r.others[0]).toMatchObject({ group: 'benen', state: 'same', row: { sessions: 5 } });
    expect(r.trainings.done).toBe(8);
    expect(review(legs).others[0].state).toBe('down');
  });

  it('kilos and reps that point different ways are level', () => {
    const pair = (a: SetLog, b: SetLog) => back(WEEKS.map((d, i) => log(d, [{ ...lat(1), sets: [i < 4 ? a : b] }])));
    expect(pair(set(60, 10, 0), set(62.5, 6, 5))?.state).toBe('same');
    expect(pair(set(60, 10), set(65, 5))?.state).toBe('same');
    expect(pair(set(60, 10), set(70, 8))).toMatchObject({ state: 'up', row: { change: { unit: 'kg', by: 10 } } });
  });
});
