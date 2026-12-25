import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SessionLog } from '../../models/training';
import { flatOutMax, measuredMaxHr, ownMaxPatch, peakOfBins, runPeak } from './ownMaxHr';
import { backAnchor, typeAnchor } from './heartAnchors';
import { evenStreams } from '../../test/fixtures/thresholdRuns';
import { heartNotices, undoHeartNotice } from './heartNotices';

// All numbers are made up (threshold 170, maximum 190, like src/test/fixtures/runLogs.ts).
const TODAY = '2026-12-13';
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 13, 12));
});
afterAll(() => {
  vi.useRealTimers();
});

// A run with a chest strap and a time per heart rate. `top`: the heart rates it reached above 150, with seconds.
function run(id: string, day: string, top: [number, number][], extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id,
    templateId: 't',
    type: 'cardio',
    completedDate: day,
    completedAt: `${day}T08:00:00.000Z`,
    detail: { quality: { chestStrapSeen: true, heartRateCoveragePct: 99, movingSec: 1800 } },
    hrTime: { version: 1, wholeKm: 5, wholeMinutes: 30, builtAt: `${day}T09:00:00.000Z`, bins: [[150, 600], ...top] },
    ...extra,
  } as unknown as SessionLog;
}
const base = { heartRate: { lthr: 170, maxHr: 190 } };

describe('Maximum from your own runs: the peak of a run', () => {
  it('counts the highest number reached for at least 10 seconds in total, not a loose spike', () => {
    expect(peakOfBins([[150, 600], [188, 4], [192, 3]])).toBe(150);
    expect(peakOfBins([[150, 600], [188, 6], [192, 5]])).toBe(188);
    expect(peakOfBins([[150, 600], [188, 6], [192, 10]])).toBe(192);
    expect(peakOfBins([[150, 5]])).toBeUndefined();
  });

  it('uses the flag of the log for the chest strap, not the strict test gate', () => {
    const hill = run('a', '2026-11-01', [[196, 12]]);
    expect(runPeak(hill, TODAY)).toEqual({ peak: 196, day: '2026-11-01' });
    const withoutStrap = run('b', '2026-11-01', [[196, 12]], { detail: { quality: { chestStrapSeen: false, heartRateCoveragePct: 99, movingSec: 1800 } } } as unknown as Partial<SessionLog>);
    expect(runPeak(withoutStrap, TODAY)).toBeUndefined();
  });

  it('selects on the sport, not on cardioData: a long endurance run as a trek with outdoorData counts', () => {
    const lowerDuration = run('c', '2026-10-01', [[190, 12]], { type: 'hiking', outdoorData: { modality: 'run' } } as unknown as Partial<SessionLog>);
    expect(runPeak(lowerDuration, TODAY)?.peak).toBe(190);
    const walk = run('d', '2026-10-01', [[190, 12]], { type: 'hiking', outdoorData: { modality: 'hike' } } as unknown as Partial<SessionLog>);
    expect(runPeak(walk, TODAY)).toBeUndefined();
  });

  it('skips a shortened run, an old run and a run without time per heart rate', () => {
    expect(runPeak(run('e', '2026-11-01', [[196, 12]], { trim: {} } as unknown as Partial<SessionLog>), TODAY)).toBeUndefined();
    expect(runPeak(run('f', '2024-11-01', [[196, 12]]), TODAY)).toBeUndefined();
    expect(runPeak(run('g', '2026-11-01', [[196, 12]], { hrTime: undefined }), TODAY)).toBeUndefined();
  });
});

describe('Maximum from your own runs: the outcome and the adjustment', () => {
  const two = [run('a', '2026-11-01', [[196, 12]]), run('b', '2026-11-20', [[194, 11]])];

  it('is the highest number that a second run supports within 3 beats; a lone spike does not count', () => {
    expect(measuredMaxHr(two, TODAY)).toEqual({ value: 196, day: '2026-11-01', runs: 2 });
    const lone = [run('a', '2026-11-01', [[200, 12]]), ...two];
    expect(measuredMaxHr(lone, TODAY)?.value).toBe(196);
    expect(measuredMaxHr([run('a', '2026-11-01', [[199, 12]])], TODAY)).toBeUndefined();
    expect(measuredMaxHr([run('a', '2026-11-01', [[199, 12]]), run('b', '2026-11-02', [[193, 12]])], TODAY)).toBeUndefined();
  });

  it('only adjusts your maximum upwards, with a line, origin and the day of the run', () => {
    const m = measuredMaxHr(two, TODAY)!;
    const patch = ownMaxPatch(base, m, TODAY)!;
    expect(patch.heartRate).toEqual({ lthr: 170, maxHr: 196 });
    expect(patch.heartRateHistory.at(-1)).toMatchObject({ field: 'maxHr', value: 196, source: 'eigen logs', measuredOn: '2026-11-01', auto: true });
    expect(patch.sourceMaxApplied).toEqual({ 'eigen logs': 196 });
  });

  it('ordinary runs that stay lower never lower it, and a difference below 3 beats does nothing', () => {
    const low = measuredMaxHr([run('a', '2026-11-01', [[180, 12]]), run('b', '2026-11-02', [[181, 12]])], TODAY)!;
    expect(ownMaxPatch(base, low, TODAY)).toBeUndefined();
    const near = measuredMaxHr([run('a', '2026-11-01', [[192, 12]]), run('b', '2026-11-02', [[191, 12]])], TODAY)!;
    expect(ownMaxPatch(base, near, TODAY)).toBeUndefined();
  });

  it('fills an empty field, and leaves a number you set yourself', () => {
    const m = measuredMaxHr(two, TODAY)!;
    const filled = ownMaxPatch({ heartRate: { lthr: 170 } }, m, TODAY)!;
    expect(filled.heartRate).toEqual({ lthr: 170, maxHr: 196 });
    expect(ownMaxPatch({ heartRate: {}, ownMaxHr: 'off' }, m, TODAY)).toBeUndefined();
    // "Alleen tonen" of an older back-up.
    expect(ownMaxPatch({ ...base, ownMaxHr: 'show' }, m, TODAY)).toBeUndefined();
    expect(ownMaxPatch({ ...base, ownMaxHr: 'off' }, m, TODAY)).toBeUndefined();
  });

  it('never overrides a lab value and never a number you typed yourself after that run', () => {
    const m = measuredMaxHr(two, TODAY)!;
    const lab = typeAnchor(base, 'maxHr', 188, TODAY, 'labtest', TODAY)!;
    expect(ownMaxPatch({ ...base, ...lab }, m, TODAY)).toBeUndefined();
    // Typed after that run: the choice of the user goes first.
    const typed = typeAnchor(base, 'maxHr', 188, '2026-11-15')!;
    expect(ownMaxPatch({ ...base, ...typed }, m, TODAY)).toBeUndefined();
    // Typed before that run: the run is newer and raises the number.
    const older = typeAnchor(base, 'maxHr', 188, '2026-10-01')!;
    expect(ownMaxPatch({ ...base, ...older }, m, TODAY)?.heartRate).toEqual({ lthr: 170, maxHr: 196 });
  });

  it('does not come back with the same value after Terugzetten, not even when the history has lost its line', () => {
    const m = measuredMaxHr(two, TODAY)!;
    const first = ownMaxPatch(base, m, TODAY)!;
    const applied = { ...base, ...first };
    const notice = heartNotices(applied, TODAY)[0];
    expect(notice.line).toBe('Je maximale hartslag ging van 190 naar 196, door je loop met borstband van 1 november.');
    const undone = undoHeartNotice(applied, notice, TODAY)!;
    const after = { ...applied, ...undone };
    expect(after.heartRate.maxHr).toBe(190);
    expect(ownMaxPatch(after, m, TODAY)).toBeUndefined();
    // The history was cut off at 100 entries: the field of its own still remembers it.
    expect(ownMaxPatch({ heartRate: { lthr: 170, maxHr: 190 }, heartRateHistory: [], sourceMaxApplied: { 'eigen logs': 196 } }, m, TODAY)).toBeUndefined();
    // One tap back also works apart from the notice.
    expect(backAnchor(applied, 'maxHr', TODAY)?.heartRate.maxHr).toBe(190);
  });

});

describe('Maximum from your own runs: down after an effort flat out', () => {
  // A 5 km test in 25 minutes that got no higher than 184, and two easy runs below it.
  const test = (day: string, top: number) => run('test', day, [[top, 40]], { templateId: 'tpl_test_run', cardioData: { distanceKm: 5, durationMinutes: 25 } } as unknown as Partial<SessionLog>);
  const easy = [run('a', '2026-10-01', [[172, 12]]), run('b', '2026-10-08', [[171, 12]])];
  const opts = { ask: false };
  const wide = { heartRate: { lthr: 170, maxHr: 200 } };
  /** The series of the test, with the strap on for `share` of it. */
  const strap = (share = 1) => {
    const set = evenStreams(1500, 5, () => 175);
    return { streams: new Map([['test', { ...set, stanceBalanceLeftPct: set.timeSec.map((t) => (t <= share * 1500 ? 50 : null)) }]]) };
  };
  const patch = (settings: Parameters<typeof ownMaxPatch>[0], logs: SessionLog[], anew = false, ctx: Parameters<typeof flatOutMax>[3] = strap()) =>
    ownMaxPatch(settings, measuredMaxHr(logs, TODAY), TODAY, flatOutMax(logs, opts, TODAY, ctx), anew);

  it('goes down to the highest heart rate of all runs, never below one of them', () => {
    const typed = { ...base, ...typeAnchor({ heartRate: { lthr: 170, maxHr: 200 } }, 'maxHr', 195, '2026-10-02')! };
    expect(patch(typed, [...easy, test('2026-11-01', 184)])!.heartRate.maxHr).toBe(184);
    // One run that no second run supports is a reason not to go below it.
    const far = { ...base, ...typeAnchor(base, 'maxHr', 210, '2026-10-02')! };
    expect(patch(far, [...easy, run('c', '2026-09-01', [[191, 12]]), test('2026-11-01', 184)])!.heartRate.maxHr).toBe(191);
  });

  it('an older run without seconds per heart rate counts with the highest number on its log', () => {
    const older = (max?: number) => run('old', '2026-06-01', [], { hrTime: undefined, cardioData: { durationMinutes: 40, ...(max ? { maxHeartRate: max } : {}) } } as unknown as Partial<SessionLog>);
    expect(patch(wide, [...easy, older(197), test('2026-11-01', 180)])).toBeUndefined();
    expect(patch(wide, [...easy, older(178), test('2026-11-01', 180)])!.heartRate.maxHr).toBe(180);
    // Nothing known about that run: then nothing is proven.
    expect(patch(wide, [...easy, older(), test('2026-11-01', 180)])).toBeUndefined();
  });

  it('a run you cut still counts, with the highest number of the part you kept', () => {
    const cut = (max: number) => run('cut', '2026-06-01', [[205, 60]], { trim: {}, cardioData: { durationMinutes: 40, maxHeartRate: max } } as unknown as Partial<SessionLog>);
    expect(patch(wide, [...easy, cut(199), test('2026-11-01', 178)])).toBeUndefined();
    expect(patch(wide, [...easy, cut(170), test('2026-11-01', 178)])!.heartRate.maxHr).toBe(178);
  });

  it('only when the strap stayed on during that effort, or you said that you wore it', () => {
    const logs = [...easy, test('2026-11-01', 178)];
    expect(patch(wide, logs, false, strap(0.15))).toBeUndefined();
    expect(patch(wide, logs, false, {})).toBeUndefined();
    expect(patch(wide, logs, false, { strapWorn: ['test'] })!.heartRate.maxHr).toBe(178);
  });

  it('does not go down by waiting: the two years count back from the effort', () => {
    const logs = [run('x', '2025-01-10', [[195, 12]]), run('y', '2025-01-12', [[194, 12]]), test('2026-02-01', 180)];
    const settings = { heartRate: { lthr: 170, maxHr: 195 } };
    const later = '2027-01-15';
    expect(ownMaxPatch(settings, measuredMaxHr(logs, later), later, flatOutMax(logs, opts, later, strap()))).toBeUndefined();
  });

  it('a few beats below it proves nothing: flat out over 5 km often stops there', () => {
    // 95 percent of 200 is 190.
    expect(patch(wide, [...easy, test('2026-11-01', 190)])).toBeUndefined();
    expect(patch(wide, [...easy, test('2026-11-01', 189)])!.heartRate.maxHr).toBe(189);
  });

  it('without a test or race nothing lowers it, and neither does an effort of over a year ago', () => {
    expect(patch(wide, easy)).toBeUndefined();
    expect(patch(wide, [...easy, test('2025-11-01', 184)])).toBeUndefined();
  });

  it('not over a lab value, nor a number typed after the test, unless you choose Automatisch again', () => {
    const logs = [...easy, test('2026-11-01', 184)];
    expect(patch({ ...wide, ...typeAnchor(wide, 'maxHr', 198, TODAY, 'labtest', '2026-01-01')! }, logs)).toBeUndefined();
    const typed = { ...wide, ...typeAnchor(wide, 'maxHr', 198, '2026-11-05')! };
    expect(patch(typed, logs)).toBeUndefined();
    expect(patch(typed, logs, true)!.heartRate.maxHr).toBe(184);
  });

  it('put back after going down, it stays until a newer effort; after going down by itself it can come back up', () => {
    const logs = [...easy, test('2026-11-01', 184)];
    const lowered = { ...wide, ...patch(wide, logs)! };
    expect(lowered.heartRateHistory.at(-1)).toMatchObject({ value: 184, source: 'eigen logs', measuredOn: '2026-11-01', auto: true });
    expect(patch(lowered, logs)).toBeUndefined();
    const back = { ...lowered, ...backAnchor(lowered, 'maxHr', TODAY)! };
    expect(patch(back, logs)).toBeUndefined();
    const higher = [run('d', '2026-12-10', [[190, 12]]), run('e', '2026-12-12', [[189, 12]])];
    expect(patch({ ...lowered, sourceMaxApplied: { 'eigen logs': 190 } }, [...logs, ...higher])!.heartRate.maxHr).toBe(190);
  });
});
