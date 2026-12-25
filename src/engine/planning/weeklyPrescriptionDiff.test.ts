import { describe, it, expect } from 'vitest';
import { diffWeeklyPrescriptionPlan, realPlanChanges, changesTheRoundKeeps, changesOnAllowedDays, settleWithRound } from './weeklyPrescriptionDiff';
import type { PlannedSession } from '../../models/training';
import type { WeeklyPrescription } from '../../models/weeklyPrescription';
import type { TrainingPrescription } from '../../models/prescription';
import type { PlanChangeItem } from '../../models/planChange';

function week(id: string, over: Partial<WeeklyPrescription> = {}): WeeklyPrescription {
  return {
    id,
    weekStartDate: '2026-11-02',
    lines: [
      {
        id: `${id}_line`, slotId: 'endurance:running', primaryKey: { dimension: 'endurance_duration', discipline: 'running' }, goalIds: ['g1'], targetSessionCount: 3,
        candidateTemplateIds: ['tpl_easy_run'], decision: 'progress', reason: 'Meer duur', ruleId: 'R', sourceProgressionState: 'progress', specificityWeight: 1,
      },
    ],
    skeletonSignature: 'a', consecutiveKeepWeeks: 0, reviewDue: false, specificityRampBand: 'base',
    goalSnapshot: [{ goalId: 'g1', daysToGoal: 100 }], generatedBy: ['x'], computedAt: '2026-10-21T08:00:00.000Z',
    ...over,
  };
}

function training(id: string, plannedSessionId: string, over: Partial<TrainingPrescription> = {}): TrainingPrescription {
  return { id, plannedSessionId, role: 'support', targetDistance: { amount: 8, unit: 'km' }, generatedBy: ['x'], reason: 'Een stapje meer', createdAt: '2026-10-21T08:00:00.000Z', ...over };
}

const replace = (plannedSessionId: string, newPrescriptionId: string): PlanChangeItem => ({ plannedSessionId, action: 'replace', newPrescriptionId, reason: 'r' });

describe('diffWeeklyPrescriptionPlan', () => {
  it('writes nothing when only id, timestamp and days-to-goal differ', () => {
    const stored = week('w_old');
    const fresh = week('w_new', {
      computedAt: '2026-10-22T08:00:00.000Z',
      goalSnapshot: [{ goalId: 'g1', daysToGoal: 99 }],
      lines: stored.lines.map((l) => ({ ...l, id: 'other_line_id' })),
    });
    const storedTraining = training('p_old', 's1');
    const freshTraining = training('p_new', 's1', { createdAt: '2026-10-22T08:00:00.000Z' });

    const delta = diffWeeklyPrescriptionPlan(
      { prescriptions: [fresh], newTrainingPrescriptions: [freshTraining], changes: [replace('s1', 'p_new')] },
      { weekly: [stored], training: [storedTraining] },
    );

    expect(delta.weeklyToWrite).toEqual([]);
    expect(delta.trainingToWrite).toEqual([]);
    expect(delta.changes).toEqual([]);
  });

  it('does see a truly different content', () => {
    const stored = week('w_old');
    const fresh = week('w_new', { lines: stored.lines.map((l) => ({ ...l, targetSessionCount: 4 })) });
    const storedTraining = training('p_old', 's1');
    const freshTraining = training('p_new', 's1', { targetDistance: { amount: 9, unit: 'km' } });

    const delta = diffWeeklyPrescriptionPlan(
      { prescriptions: [fresh], newTrainingPrescriptions: [freshTraining], changes: [replace('s1', 'p_new')] },
      { weekly: [stored], training: [storedTraining] },
    );

    expect(delta.weeklyToWrite).toEqual([fresh]);
    expect(delta.trainingToWrite).toEqual([freshTraining]);
    expect(delta.changes).toEqual([replace('s1', 'p_new')]);
  });

  it('a training without a prescription until now is a real change', () => {
    const freshTraining = training('p_new', 's1');
    const delta = diffWeeklyPrescriptionPlan(
      { prescriptions: [], newTrainingPrescriptions: [freshTraining], changes: [replace('s1', 'p_new')] },
      { weekly: [], training: [] },
    );
    expect(delta.trainingToWrite).toEqual([freshTraining]);
    expect(delta.changes).toHaveLength(1);
  });

  it('always leaves other changes (moving, adding) in place', () => {
    const move: PlanChangeItem = { plannedSessionId: 's2', action: 'move', fromDate: '2026-11-03', toDate: '2026-11-04' };
    const delta = diffWeeklyPrescriptionPlan({ prescriptions: [], newTrainingPrescriptions: [], changes: [move] }, { weekly: [], training: [] });
    expect(delta.changes).toEqual([move]);
  });
});

describe('realPlanChanges: what counts as a change of the planning', () => {
  const session = (id: string, over: Partial<PlannedSession> = {}): PlannedSession =>
    ({ id, templateId: 'tpl_easy_run', scheduledDate: '2026-11-03', weekStartDate: '2026-11-02', status: 'planned', ...over }) as PlannedSession;
  const reduce: PlanChangeItem = { plannedSessionId: 's1', action: 'reduce', newPrescriptionId: 'p1', reason: 'r' };

  it('a replace or reduce does not count when the row stays the same', () => {
    const before = [session('s1')];
    expect(realPlanChanges([replace('s1', 'p1'), reduce], { before, after: [session('s1')] })).toEqual([]);
  });

  it('a replace or reduce does count when the row becomes different', () => {
    const before = [session('s1')];
    const after = [session('s1', { plannedMinutes: 30 })];
    expect(realPlanChanges([reduce], { before, after })).toEqual([reduce]);
  });

  it('a replace for a row that disappears or did not exist does count', () => {
    expect(realPlanChanges([reduce], { before: [session('s1')], after: [] })).toEqual([reduce]);
    expect(realPlanChanges([reduce], { before: [], after: [] })).toEqual([reduce]);
  });

  it('outside the first build too a replace or reduce with an equal row does not count, and keep never', () => {
    const before = [session('s1')];
    const keep: PlanChangeItem = { plannedSessionId: 's1', action: 'keep', reason: 'r' };
    expect(realPlanChanges([keep, reduce, replace('s1', 'p2')], { before, after: before })).toEqual([]);
    const move: PlanChangeItem = { plannedSessionId: 's1', action: 'move', fromDate: '2026-11-03', toDate: '2026-11-04', reason: 'r' };
    expect(realPlanChanges([move, reduce], { before, after: [session('s1', { scheduledDate: '2026-11-04' })] })).toEqual([move, reduce]);
  });
});

// What the planning run does not leave in place, the prescription may not keep. Otherwise the same session comes
// back at every opening.
describe('changesTheRoundKeeps', () => {
  const row = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession =>
    ({ id, templateId, scheduledDate, weekStartDate: '2027-03-01', status: 'planned', order: 0, ...over });
  const add = (templateId: string, scheduledDate: string): PlanChangeItem =>
    ({ action: 'add', newSessionDraft: { templateId, scheduledDate, weekStartDate: '2027-03-01' }, reason: 'r' });
  const before = [row('sat', 'tpl_hill_intervals', '2027-03-06'), row('sun', 'tpl_long_run', '2027-03-07')];

  it('drops an addition that the run turns into another training', () => {
    const after = [...before, row('new', 'tpl_hill_intervals', '2027-03-06')];
    expect(changesTheRoundKeeps([add('tpl_hike_day_one', '2027-03-06')], before, after)).toEqual([]);
  });

  it('drops an addition that the run removes or skips', () => {
    expect(changesTheRoundKeeps([add('tpl_hike_day_one', '2027-03-06')], before, before)).toEqual([]);
    const skipped = [...before, row('new', 'tpl_hike_day_one', '2027-03-06', { status: 'skipped' })];
    expect(changesTheRoundKeeps([add('tpl_hike_day_one', '2027-03-06')], before, skipped)).toEqual([]);
  });

  it('keeps an addition that stays, and two of the same only when two remain', () => {
    const one = add('tpl_recovery_run', '2027-03-04');
    const after = [...before, row('n1', 'tpl_recovery_run', '2027-03-04')];
    expect(changesTheRoundKeeps([one], before, after)).toEqual([one]);
    expect(changesTheRoundKeeps([one, { ...one }], before, after)).toEqual([one]);
  });

  it('drops a move that the run puts back, and keeps one that stays', () => {
    const move: PlanChangeItem = { plannedSessionId: 'sun', action: 'move', fromDate: '2027-03-07', toDate: '2027-03-05', reason: 'r' };
    expect(changesTheRoundKeeps([move], before, before)).toEqual([]);
    expect(changesTheRoundKeeps([move], before, [before[0], { ...before[1], scheduledDate: '2027-03-05' }])).toEqual([move]);
  });

  it('drops a swap entirely when the run puts one half back', () => {
    const a: PlanChangeItem = { plannedSessionId: 'sat', action: 'swap', fromDate: '2027-03-06', toDate: '2027-03-07', pairedWithSessionId: 'sun', reason: 'r' };
    const b: PlanChangeItem = { plannedSessionId: 'sun', action: 'swap', fromDate: '2027-03-07', toDate: '2027-03-06', pairedWithSessionId: 'sat', reason: 'r' };
    const halfBack = [{ ...before[0], scheduledDate: '2027-03-07' }, before[1]];
    expect(changesTheRoundKeeps([a, b], before, halfBack)).toEqual([]);
    const both = [{ ...before[0], scheduledDate: '2027-03-07' }, { ...before[1], scheduledDate: '2027-03-06' }];
    expect(changesTheRoundKeeps([a, b], before, both)).toEqual([a, b]);
  });

  it('does not touch a new prescription or a removal', () => {
    const r = replace('sat', 'tp1');
    const remove: PlanChangeItem = { plannedSessionId: 'sun', action: 'remove', fromDate: '2027-03-07', toDate: '2027-03-07', reason: 'r' };
    expect(changesTheRoundKeeps([r, remove], before, [before[0]])).toEqual([r, remove]);
  });
});

// In a week without a free day the prescription takes a training out and puts the new one there. When the new one
// drops, the removal must drop too, or the week loses a training. Made-up rows only.
describe('a removal goes along with its addition', () => {
  const WEEK = '2027-03-01';
  const days = ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05', '2027-03-06', '2027-03-07'];
  const row = (id: string, templateId: string, scheduledDate: string, weekStartDate = WEEK): PlannedSession =>
    ({ id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0 });
  // A full week, with a training on every day.
  const fullWeek = days.map((d, i) => row(`d${i}`, i === 2 ? 'tpl_bergconditie' : 'tpl_easy_run', d));
  const remove = (id: string, day: string): PlanChangeItem => ({ plannedSessionId: id, action: 'remove', fromDate: day, toDate: day, reason: 'r' });
  const addFor = (templateId: string, day: string, replaces: string | undefined, weekStartDate = WEEK): PlanChangeItem =>
    ({ action: 'add', newSessionDraft: { templateId, scheduledDate: day, weekStartDate }, reason: 'r', ...(replaces ? { replacesSessionId: replaces } : {}) });
  // The run as it ends after the changes: the removed row is skipped, and the new rows that stay are added.
  const roundAfter = (before: PlannedSession[], skipped: string[], fresh: PlannedSession[]) =>
    [...before.map((s) => (skipped.includes(s.id) ? { ...s, status: 'skipped' as const } : s)), ...fresh];

  it('full week: the run does not leave the new training standing, so the removed one stays too', () => {
    const changes = [remove('d2', '2027-03-03'), addFor('tpl_hike_day_one', '2027-03-03', 'd2')];
    expect(changesTheRoundKeeps(changes, fullWeek, roundAfter(fullWeek, ['d2'], []))).toEqual([]);
    // Also when the run turns the new row into another training.
    const turned = roundAfter(fullWeek, ['d2'], [row('n1', 'tpl_hill_intervals', '2027-03-03')]);
    expect(changesTheRoundKeeps(changes, fullWeek, turned)).toEqual([]);
  });

  it('an addition that stays keeps its removal', () => {
    const changes = [remove('d2', '2027-03-03'), addFor('tpl_hike_day_one', '2027-03-03', 'd2')];
    const after = roundAfter(fullWeek, ['d2'], [row('n1', 'tpl_hike_day_one', '2027-03-03')]);
    expect(changesTheRoundKeeps(changes, fullWeek, after)).toEqual(changes);
  });

  it('two removals on one day: only that of the dropped addition goes along', () => {
    const before = [...fullWeek, row('d2b', 'tpl_easy_run', '2027-03-03')];
    const changes = [
      remove('d2', '2027-03-03'), addFor('tpl_hike_day_one', '2027-03-03', 'd2'),
      remove('d2b', '2027-03-03'), addFor('tpl_tempo_run', '2027-03-03', 'd2b'),
    ];
    const after = roundAfter(before, ['d2', 'd2b'], [row('n2', 'tpl_tempo_run', '2027-03-03')]);
    expect(changesTheRoundKeeps(changes, before, after)).toEqual([changes[2], changes[3]]);
  });

  it('a removal without a link stays, even when an addition drops on that day', () => {
    const before = [...fullWeek, row('d2b', 'tpl_easy_run', '2027-03-03')];
    const offTarget = remove('d2b', '2027-03-03');
    const changes = [offTarget, remove('d2', '2027-03-03'), addFor('tpl_hike_day_one', '2027-03-03', 'd2')];
    expect(changesTheRoundKeeps(changes, before, roundAfter(before, ['d2', 'd2b'], []))).toEqual([offTarget]);
  });

  it('across the week and month boundary and the night of summer time: each pair follows only its own addition', () => {
    // On this Sunday the clock in Europe/Amsterdam goes one hour forward at 02:00, and the Thursday lies in
    // the next week and the next month.
    const before = [row('zo', 'tpl_easy_run', '2027-03-28', '2027-03-22'), row('do', 'tpl_easy_run', '2027-04-01', '2027-03-29')];
    const changes = [
      remove('zo', '2027-03-28'), addFor('tpl_tempo_run', '2027-03-28', 'zo', '2027-03-22'),
      remove('do', '2027-04-01'), addFor('tpl_tempo_run', '2027-04-01', 'do', '2027-03-29'),
    ];
    const after = roundAfter(before, ['zo', 'do'], [row('n', 'tpl_tempo_run', '2027-03-28', '2027-03-22')]);
    expect(changesTheRoundKeeps(changes, before, after)).toEqual([changes[0], changes[1]]);
  });
});

describe('changesOnAllowedDays', () => {
  const remove = (id: string, day: string): PlanChangeItem => ({ plannedSessionId: id, action: 'remove', fromDate: day, toDate: day, reason: 'r' });
  const addFor = (templateId: string, day: string, replaces?: string): PlanChangeItem =>
    ({ action: 'add', newSessionDraft: { templateId, scheduledDate: day, weekStartDate: '2027-05-03' }, reason: 'r', ...(replaces ? { replacesSessionId: replaces } : {}) });

  it('a vacation or trek in the week: the addition on that day goes out and its removal too', () => {
    const holiday = new Set(['2027-05-05', '2027-05-06']);
    const changes = [
      remove('wo', '2027-05-05'), addFor('tpl_tempo_run', '2027-05-05', 'wo'),
      remove('vr', '2027-05-07'), addFor('tpl_tempo_run', '2027-05-07', 'vr'),
      remove('do', '2027-05-06'),
    ];
    // A removal without an addition stays, also on a holiday.
    expect(changesOnAllowedDays(changes, (d) => holiday.has(d))).toEqual([changes[2], changes[3], changes[4]]);
  });

  it('a race day or the day of the main goal: the same', () => {
    const changes = [remove('za', '2027-05-08'), addFor('tpl_tempo_run', '2027-05-08', 'za')];
    expect(changesOnAllowedDays(changes, (d) => d === '2027-05-08')).toEqual([]);
    expect(changesOnAllowedDays(changes, (d) => d >= '2027-05-09')).toEqual(changes);
  });
});

// An addition only counts once the run itself confirmed it. Otherwise the same proposal is accepted again and again
// for a training that never lands. Made-up data only.
describe('settleWithRound: only what the run itself confirmed', () => {
  const addOn = (date: string): PlanChangeItem => ({ action: 'add', newSessionDraft: { templateId: 'tpl_hike_day_one', scheduledDate: date, weekStartDate: '2027-03-01' }, reason: 'nagemaakt' });
  const content: PlanChangeItem = { action: 'replace', plannedSessionId: 's1', newPrescriptionId: 'p1', reason: 'nagemaakt' };
  // A run that takes the first addition away every time, so each training only stays thanks to the one before.
  const peel = async (current: PlanChangeItem[]) => { const first = current.find((c) => c.action === 'add'); return current.filter((c) => c !== first); };

  it('keeps counting until the run removes nothing more, even after more than three times', async () => {
    const adds = ['2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05', '2027-03-06'].map(addOn);
    let rounds = 0;
    const out = await settleWithRound([...adds, content], async (c) => { rounds++; return peel(c); }, 8);
    expect(out).toEqual([content]);
    expect(rounds).toBe(5);
  });

  it('if the run still removes something after the last recount, no row is added and nothing drops silently: only what touches no row stays, with its ordinary notice', async () => {
    const adds = ['2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05', '2027-03-06'].map(addOn);
    // After three rounds the hiking day of Saturday is still in there, but nobody checked it.
    expect(await settleWithRound([...adds, content], peel, 3)).toEqual([content]);
  });

  it('an outcome the run leaves standing comes back unchanged, and without a row to recount the run does not calculate', async () => {
    const add = addOn('2027-03-06');
    expect(await settleWithRound([add, content], async (c) => c, 8)).toEqual([add, content]);
    let rounds = 0;
    expect(await settleWithRound([content], async (c) => { rounds++; return c; }, 8)).toEqual([content]);
    expect(rounds).toBe(0);
  });
});

describe('changesTheRoundKeeps: a removal that the run reverses', () => {
  const row = (id: string, status: PlannedSession['status']): PlannedSession => ({ id, templateId: 'tpl_test_run', scheduledDate: '2027-03-06', weekStartDate: '2027-03-01', status, order: 1 });
  const remove: PlanChangeItem = { action: 'remove', plannedSessionId: 't1', fromDate: '2027-03-06', toDate: '2027-03-06', reason: 'nagemaakt' };
  it('drops out when the row is planned again after the run, and stays when it remains skipped', () => {
    expect(changesTheRoundKeeps([remove], [row('t1', 'planned')], [row('t1', 'planned')])).toEqual([]);
    expect(changesTheRoundKeeps([remove], [row('t1', 'planned')], [row('t1', 'skipped')])).toEqual([remove]);
  });
  it('the addition that would replace the returned row goes along', () => {
    const swapIn: PlanChangeItem = { action: 'add', newSessionDraft: { templateId: 'tpl_hike_day_one', scheduledDate: '2027-03-06', weekStartDate: '2027-03-01' }, reason: 'nagemaakt', replacesSessionId: 't1' };
    const fresh: PlannedSession = { id: 'new', templateId: 'tpl_hike_day_one', scheduledDate: '2027-03-06', weekStartDate: '2027-03-01', status: 'planned', order: 2 };
    expect(changesTheRoundKeeps([remove, swapIn], [row('t1', 'planned')], [row('t1', 'planned'), fresh])).toEqual([]);
  });
});
