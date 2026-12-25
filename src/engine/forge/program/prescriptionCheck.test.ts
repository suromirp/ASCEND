import { describe, expect, it } from 'vitest';
import workoutCsv from '../../../test/fixtures/macrofactor-workout-log.csv?raw';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { ExercisePrescription, SessionLog, SessionTemplate } from '../../../models/training';
import { applyStrengthTakeover } from '../../integrations/macrofactorLead';
import { readMacroFactorCsv } from '../../integrations/macrofactorImport';
import { restoreManual } from '../../integrations/watchAlign';
import { demoStrengthLogs, demoWeights } from '../../../test/fixtures/strengthLogs';
import { checkDone, checkProposal, checkRow, isNear, logOrigin, percent, summariseChecks, targetOfSlot, totalsOf } from './prescriptionCheck';
import { checkDataKey, checkSummary, comparisonRows, exerciseHistories } from './strengthHistory';
import { checkModelKey } from './strengthSettings/strengthModelKey';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';

const target = { low: 8, high: 10, rir: 2 };

describe('one check for both sides', () => {
  it('the same weight gets the same verdict, what you did or what ASCEND proposed', () => {
    for (const load of [60, 70, 80, 90, 100]) {
      const did = checkProposal(110, load, target);
      const proposed = checkProposal(110, load, target);
      expect(did).toEqual(proposed);
    }
  });
  it('the slack is for both sides 1 repetition', () => {
    expect(checkProposal(100, 100 / (1 + 11 / 30), target)?.hit).toBe(true);
    expect(checkProposal(100, 100 / (1 + 10 / 30), target)?.hit).toBe(true);
    expect(checkProposal(100, 100 / (1 + 9 / 30), target)?.hit).toBe(true);
    expect(checkProposal(100, 100 / (1 + 8 / 30), target)?.hit).toBe(false);
    expect(checkProposal(100, 100 / (1 + 15 / 30), target)?.hit).toBe(false);
  });
  it('a measured Forge set with the same slack: repetitions plus RIR minus the goal', () => {
    expect(checkDone({ reps: 9, rir: 2 }, target)?.hit).toBe(true);
    expect(checkDone({ reps: 7, rir: 2 }, target)?.hit).toBe(true);
    expect(checkDone({ reps: 6, rir: 2 }, target)?.hit).toBe(false);
    expect(checkDone({ reps: 11, rir: 2 }, target)?.hit).toBe(true);
    expect(checkDone({ reps: 12, rir: 2 }, target)?.hit).toBe(false);
    expect(checkDone({ reps: 9, rir: 4 }, target)?.hit).toBe(true);
    expect(checkDone({ reps: 9, rir: 5 }, target)?.hit).toBe(false);
  });
  it('checkDone is checkProposal with the strength of that set itself', () => {
    const load = 80;
    const strength = load * (1 + (9 + 1) / 30);
    const done = checkDone({ reps: 9, rir: 1 }, target)!;
    const proposal = checkProposal(strength, load, target)!;
    expect(done.hit).toBe(proposal.hit);
    expect(done.deviation).toBeCloseTo(proposal.deviation, 9);
  });
  it('without RIR or repetitions no verdict, and the deviation has a direction', () => {
    expect(checkDone({ reps: 9 }, target)).toBeUndefined();
    expect(checkDone({ reps: 0, rir: 2 }, target)).toBeUndefined();
    expect(checkDone({ reps: 6, rir: 2 }, target)!.deviation).toBe(-3);
    expect(checkDone({ reps: 12, rir: 2 }, target)!.deviation).toBe(3);
    expect(checkProposal(100, 90, target)!.deviation).toBeLessThan(0);
    expect(checkProposal(100, 50, target)!.deviation).toBeGreaterThan(0);
    expect(checkProposal(0, 50, target)).toBeUndefined();
    expect(checkProposal(100, 0, target)).toBeUndefined();
  });
});

describe('the source of a training and the goal from the template', () => {
  it('MacroFactor, Forge, and the rest does not count', () => {
    expect(logOrigin({ source: 'macrofactor' })).toBe('macrofactor');
    expect(logOrigin({ source: 'manual' })).toBe('forge');
    expect(logOrigin({ source: 'garmin' })).toBeUndefined();
  });
  it('the source follows who made the sets, also after a takeover by MacroFactor', () => {
    const base = { at: '2026-10-22T08:00:00.000Z', values: {} };
    // MacroFactor took over only the duration: the sets are still those of Forge.
    const durationOnly = { source: 'macrofactor' as const, manualMeasured: { ...base, strength: { workoutId: 'w1', tied: { source: 'manual' as const } } } };
    expect(logOrigin(durationOnly)).toBe('forge');
    // MacroFactor replaced the sets.
    const replaced = { source: 'macrofactor' as const, manualMeasured: { ...base, strength: { workoutId: 'w1', strengthData: null, tied: { source: 'manual' as const } } } };
    expect(logOrigin(replaced)).toBe('macrofactor');
    // A log of the watch in which MacroFactor replaced nothing does not count.
    expect(logOrigin({ source: 'garmin', manualMeasured: { ...base, strength: { workoutId: 'w1' } } })).toBeUndefined();
  });
  it('after a real takeover and restoreManual it is the first source again', () => {
    const { templates } = buildDefaultProgramData();
    const workout = readMacroFactorCsv(workoutCsv).workouts.find((w) => w.name === 'Lower A')!;
    const mine: SessionLog = {
      id: 'log_1', plannedSessionId: 'p_la', templateId: 'tpl_lower_a', type: 'strength', completedDate: '2026-10-14', completedAt: '2026-10-14T18:00:00.000Z',
      variant: 'full', durationMinutes: 75, source: 'manual',
      strengthData: [{ exerciseId: 'back-squat', exerciseName: 'Squat', sets: [{ reps: 5, weightKg: 90, rir: 2 }] }],
    };
    expect(logOrigin(mine)).toBe('forge');
    const taken = applyStrengthTakeover(mine, workout, templates.find((t) => t.id === 'tpl_lower_a')!, new Date('2026-10-22T08:00:00.000Z'));
    expect(taken.source).toBe('macrofactor');
    expect(logOrigin(taken)).toBe('macrofactor');
    expect(logOrigin(restoreManual(taken))).toBe('forge');
  });
  it('a range with RPE becomes a RIR', () => {
    expect(targetOfSlot({ reps: '8-10', rpe: 8 })).toEqual({ low: 8, high: 10, rir: 2 });
    expect(targetOfSlot({ reps: '6' })).toEqual({ low: 6, high: 6 });
    expect(targetOfSlot({ reps: '45 sec' })).toBeUndefined();
    expect(targetOfSlot(undefined)).toBeUndefined();
  });
  it('a program gives the goal of the first set that is not to failure', () => {
    expect(targetOfSlot({ reps: '8', setTargets: [{ repsLow: 5, repsHigh: 7, rir: 3, failure: true }, { repsLow: 9, repsHigh: 11, rir: 2 }] })).toEqual({ low: 9, high: 11, rir: 2 });
  });
});

describe('the totals', () => {
  const side = (hit: boolean, deviation = 0) => ({ hit, deviation });
  const rows = [
    { date: '2026-10-20', check: checkRow('macrofactor', target, side(true, 0), side(false, -2)) },
    { date: '2026-10-26', check: checkRow('macrofactor', target, side(true, 1), side(true, -1)) },
    { date: '2026-10-27', check: checkRow('macrofactor', target, side(false, 3), side(true, 0)) },
    { date: '2026-11-28', check: checkRow('forge', target, side(true, 0), undefined, true) },
    { date: '2026-10-29', check: checkRow('macrofactor', target, undefined, side(true)) },
  ];
  it('counts per side hits and total, with the average deviation', () => {
    const t = totalsOf(rows);
    expect(t.macrofactor.did).toEqual({ hit: 2, total: 3, meanDeviation: 1.3 });
    expect(t.macrofactor.ascend).toEqual({ hit: 2, total: 3, meanDeviation: -1 });
    expect(t.forge.ascend).toEqual({ hit: 1, total: 1, meanDeviation: 0 });
  });
  it('the start date sets the last weeks apart', () => {
    const s = summariseChecks(rows, '2026-10-24');
    expect(s.all.macrofactor.did.total).toBe(3);
    expect(s.since.macrofactor.did.total).toBe(2);
  });
  it('woorden', () => {
    expect(percent({ hit: 2, total: 3 })).toBe(67);
    expect(percent({ hit: 0, total: 0 })).toBeUndefined();
  });
});

describe('on made-up trainings', () => {
  const { templates, program } = buildDefaultProgramData();
  const settings = resolveStrengthSettings(undefined);
  const logs = demoStrengthLogs();
  const bodyKg = demoWeights[0].kg;
  const deps = { logs, templates, program, bodyKg };
  const histories = exerciseHistories(logs.filter((l) => l.type === 'strength'), templates, deps);

  it('every row with a verdict has the source of the training', () => {
    const rows = comparisonRows(histories, settings, bodyKg, templates);
    const checked = rows.filter((r) => r.check);
    expect(checked.length).toBeGreaterThan(0);
    expect(checked.every((r) => r.check!.origin === 'macrofactor')).toBe(true);
    const summary = checkSummary(rows, '2026-10-01');
    expect(summary.all.macrofactor.did.total).toBe(checked.length);
    expect(summary.since.macrofactor.did.total).toBeLessThan(summary.all.macrofactor.did.total);
  });

  it('a training logged in Forge counts apart from MacroFactor', () => {
    const forgeLogs = logs.map((l) => (l.type === 'strength' && l.completedDate >= '2026-10-12' ? { ...l, source: 'manual' as const, externalId: undefined } : l));
    const h = exerciseHistories(forgeLogs.filter((l) => l.type === 'strength'), templates, { ...deps, logs: forgeLogs });
    const summary = checkSummary(comparisonRows(h, settings, bodyKg, templates), '2026-10-12');
    expect(summary.since.forge.ascend.total + summary.since.forge.other.did.total).toBeGreaterThan(0);
    expect(summary.since.macrofactor.did.total).toBe(0);
    expect(summary.all.macrofactor.did.total).toBeGreaterThan(0);
  });
});

describe('the same set on both sides', () => {
  const base = buildDefaultProgramData();
  const settings = resolveStrengthSettings(undefined);
  const bodyKg = 80;
  const source = base.templates[0];
  const slot = (extra: Partial<ExercisePrescription> = {}) => ({ id: 'bench-press', exerciseName: 'Bench Press (Barbell)', sets: 3, reps: '8-10', rpe: 8, priority: 'core' as const, ...extra });
  const template = (exercise: ReturnType<typeof slot>): SessionTemplate => ({ ...source, id: 'tpl_test', name: 'Proef', exercises: [exercise] });
  const sets = (rows: [number, number, number][]) => rows.map(([reps, weightKg, rir]) => ({ reps, weightKg, rir }));
  const earlier: SessionLog[] = [0, 1, 2].map((i) => ({
    id: `e${i}`, templateId: 'tpl_test', type: 'strength', completedDate: `2026-09-0${1 + i * 2}`, completedAt: `2026-09-0${1 + i * 2}T18:00:00.000Z`,
    variant: 'custom', durationMinutes: 50, source: 'macrofactor', externalId: `e${i}`,
    strengthData: [{ exerciseId: 'bench-press', exerciseName: 'Bench Press (Barbell)', sets: sets([[8, 60, 2], [8, 60, 2], [8, 60, 2]]) }],
  }));
  const last = (source_: 'macrofactor' | 'manual', rows: [number, number, number][], tpl: SessionTemplate, withSettings = settings) => {
    const log: SessionLog = {
      id: 'last', templateId: 'tpl_test', type: 'strength', completedDate: '2026-09-20', completedAt: '2026-09-20T18:00:00.000Z',
      variant: 'custom', durationMinutes: 50, source: source_, ...(source_ === 'macrofactor' ? { externalId: 'last' } : {}),
      strengthData: [{ exerciseId: 'bench-press', exerciseName: 'Bench Press (Barbell)', sets: sets(rows) }],
    };
    const logs = [...earlier, log];
    const h = exerciseHistories(logs, [tpl], { logs, templates: [tpl], program: base.program, bodyKg });
    return comparisonRows(h, withSettings, bodyKg, [tpl]).filter((r) => r.logId === 'last');
  };
  const tpl = template(slot());

  it('another exercise for this block is judged by the reps of its place, only on the days it stood there', () => {
    const own = last('manual', [[18, 45, 2]], template(slot({ id: 'place', reps: '15-20' })));
    const swapped = template(slot({ id: 'place', exerciseName: 'Dumbbell Bench Press', reps: '15-20' }));
    const swap = (since: string) => resolveStrengthSettings({ exerciseSwaps: { tpl_test: { place: [{ from: 'dumbbell-bench-press', to: 'bench-press', since }] } } });
    expect(last('manual', [[18, 45, 2]], swapped, swap('2026-09-20'))[0].check).toEqual(own[0].check);
    expect(last('manual', [[18, 45, 2]], swapped, swap('2026-09-21'))[0].check).not.toEqual(own[0].check);
  });

  // The proposal for the first set, to lift exactly that.
  const proposedKg = last('macrofactor', [[9, 60, 2]], tpl)[0].prescribedKg;

  it('the same weight on both sides gives the same verdict', () => {
    const [row] = last('macrofactor', [[9, proposedKg, 2], [9, proposedKg, 2]], tpl);
    expect(row.actualKg).toBe(row.prescribedKg);
    expect(row.check!.did).toEqual({ hit: row.check!.ascend.hit, deviation: row.check!.ascend.deviation });
    expect(row.check!.ascend.measured).toBe(false);
  });

  it('a heavier weight than proposed gives your side a lower deviation (heavier) than ASCEND', () => {
    const [row] = last('macrofactor', [[9, proposedKg + 20, 2]], tpl);
    expect(row.check!.did.deviation).toBeLessThan(row.check!.ascend.deviation);
  });

  it('a Forge training with the proposed weight is measured', () => {
    const [row] = last('manual', [[9, proposedKg, 2]], tpl);
    expect(row.check!.origin).toBe('forge');
    expect(row.check!.ascend.measured).toBe(true);
    expect(row.check!.ascend.hit).toBe(row.check!.did.hit);
    const sum = checkSummary([row], '2026-01-01');
    expect(sum.all.forge.ascend.total).toBe(1);
    expect(sum.all.forge.other.did.total).toBe(0);
  });

  it('a handmade log with a very different weight is an estimate, not a measurement', () => {
    const [row] = last('manual', [[9, proposedKg + 30, 2]], tpl);
    expect(row.check!.origin).toBe('forge');
    expect(row.check!.ascend.measured).toBe(false);
    const sum = checkSummary([row], '2026-01-01');
    expect(sum.all.forge.ascend.total).toBe(0);
    expect(sum.all.forge.other.did.total).toBe(1);
    expect(sum.all.forge.other.ascend.total).toBe(1);
  });

  it('a pyramid: the first working set, not the heaviest, against the proposal for set 1', () => {
    const [row] = last('macrofactor', [[8, 30, 5], [10, 60, 2], [8, 70, 2], [6, 80, 2]], tpl);
    // The light first set has no kind, so it counts as a work set and is the first one.
    expect(row.actualKg).toBe(30);
    const pyramid = last('macrofactor', [[10, 50, 2], [8, 60, 2], [6, 70, 2]], tpl)[0];
    expect(pyramid.actualKg).toBe(50);
    expect(pyramid.prescribedKg).toBeGreaterThan(0);
    // The strength of the day is the best work set: 70 x (6 + 2).
    const strength = 70 * (1 + 8 / 30);
    const expected = checkProposal(strength, 50, { low: 8, high: 10, rir: 2 })!;
    expect(pyramid.check!.did).toEqual(expected);
  });

  it('warm-up sets do not count as first set', () => {
    const rows = [
      { reps: 8, weightKg: 20, kind: 'warmup' as const },
      { reps: 9, weightKg: 60, rir: 2 },
    ];
    const log: SessionLog = { ...earlier[0], id: 'last', completedDate: '2026-09-20', completedAt: '2026-09-20T18:00:00.000Z', strengthData: [{ exerciseId: 'bench-press', exerciseName: 'Bench Press (Barbell)', sets: rows }] };
    const logs = [...earlier, log];
    const h = exerciseHistories(logs, [tpl], { logs, templates: [tpl], program: base.program, bodyKg });
    const row = comparisonRows(h, settings, bodyKg, [tpl]).find((r) => r.logId === 'last')!;
    expect(row.actualKg).toBe(60);
  });

  it('a top set with back-offs: the top set against the goal of the top set, the back-offs not', () => {
    const topTemplate = template(slot({ setTargets: [{ repsLow: 4, repsHigh: 6, rir: 1 }, { repsLow: 8, repsHigh: 10, rir: 2 }, { repsLow: 8, repsHigh: 10, rir: 2 }] }));
    const [row] = last('macrofactor', [[5, 80, 1], [9, 65, 2], [9, 65, 2]], topTemplate);
    expect(row.actualKg).toBe(80);
    const strength = 80 * (1 + 6 / 30);
    expect(row.check!.did).toEqual(checkProposal(strength, 80, { low: 4, high: 6, rir: 1 }));
    expect(row.check!.target).toEqual({ low: 4, high: 6, rir: 1 });
  });

  it('a set to failure at the start is skipped: the goal belongs to the first other set', () => {
    const failFirst = template(slot({ setTargets: [{ repsLow: 9, repsHigh: 9, rir: 0, failure: true }, { repsLow: 8, repsHigh: 10, rir: 2 }, { repsLow: 8, repsHigh: 10, rir: 2 }] }));
    const [row] = last('macrofactor', [[10, 55, 0], [9, 62.5, 2], [9, 62.5, 2]], failFirst);
    expect(row.actualKg).toBe(62.5);
    expect(row.check!.target).toEqual({ low: 8, high: 10, rir: 2 });
  });
});

describe('the fingerprint of what determines hits', () => {
  const { templates, program } = buildDefaultProgramData();
  const logs = demoStrengthLogs();
  it('new lists with the same content give the same key, other content another', () => {
    const same = checkDataKey(logs, templates, program, 80);
    expect(checkDataKey(structuredClone(logs), structuredClone(templates), structuredClone(program), 80)).toBe(same);
    const changed = structuredClone(logs);
    changed[0].strengthData![0].sets.push({ reps: 5, weightKg: 50, rir: 2 });
    expect(checkDataKey(changed, templates, program, 80)).not.toBe(same);
    expect(checkDataKey(logs, templates, program, 81)).not.toBe(same);
  });
  it('a switch of the screen does not change the key of the model, a weight choice does', () => {
    const base = checkModelKey({ enabled: true });
    expect(checkModelKey({ enabled: true, showTrendLines: false, showComparison: true, restAuto: false })).toBe(base);
    expect(checkModelKey({ enabled: true, learnStacks: false })).not.toBe(base);
    expect(checkModelKey({ enabled: true, stackWeights: 'used_only' })).not.toBe(base);
    expect(checkModelKey({ enabled: true, lighterAfterBreak: false })).not.toBe(base);
    expect(checkModelKey({ enabled: true, dumbbellLog: 'total' })).not.toBe(base);
    expect(checkModelKey({ enabled: true, checkFrom: '2026-11-01' })).not.toBe(base);
  });
});

describe('hit close to what you did', () => {
  const side = (hit: boolean, deviation = 0) => ({ hit, deviation });
  it('close is within 5% of the load you used', () => {
    expect(isNear(100, 100)).toBe(true);
    expect(isNear(105, 100)).toBe(true);
    expect(isNear(94, 100)).toBe(false);
    expect(isNear(60, 0)).toBe(false);
  });
  const rows = [
    { date: '2026-10-20', check: checkRow('macrofactor', target, side(true), side(true), false, true) },
    { date: '2026-10-21', check: checkRow('macrofactor', target, side(true), side(false), false, true) },
    { date: '2026-10-22', check: checkRow('macrofactor', target, side(false), side(false), false, true) },
    { date: '2026-10-23', check: checkRow('macrofactor', target, side(true), side(false), false, false) },
    { date: '2026-10-24', check: checkRow('forge', target, side(true), undefined, true, true) },
  ];
  it('counts both sides only over the close rows and not over measured Forge rows', () => {
    const t = totalsOf(rows);
    expect(t.near.did).toMatchObject({ hit: 2, total: 3 });
    expect(t.near.ascend).toMatchObject({ hit: 1, total: 3 });
  });
});
