// I-249: a test that is not faster than your own runs waits for "Klopt dit?", and a Rustige loop is never
// slower than a brisk walk. Nagemaakte gegevens, naar de naspelingen op de testtakken.
import { describe, it, expect } from 'vitest';
import { countedTests, FAST_TEST_PACE_RATIO } from './racePrediction';
import { formatPace, racePaces } from './racePaces';
import { pacesFromLogs, testState, pendingTestLine, judgmentOptions } from './testJudgment';
import type { SessionLog } from '../models/training';

const log = (id: string, templateId: string, date: string, km: number, minutes: number): SessionLog => ({
  id, templateId, type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, rpe: 9, source: 'manual',
  cardioData: { durationMinutes: minutes, distanceKm: km, source: 'manual' },
});
const run = (id: string, date: string, km: number, minutes: number) => log(id, 'tpl_easy_run', date, km, minutes);
const kind = (templateId: string, id: string, date: string, km: number, minutes: number, gain?: number): SessionLog => ({ ...log(id, templateId, date, km, minutes), ...(gain ? { cardioData: { durationMinutes: minutes, distanceKm: km, elevationGainM: gain, source: 'manual' } } : {}) }) as SessionLog;
const testRun = (id: string, date: string, km: number, minutes: number) => log(id, 'tpl_test_run', date, km, minutes);

describe('a test that is not faster than your own runs (I-249)', () => {
  it('beginner: 40:00 on 4,6 km after easy runs at 7:27 waits for an answer instead of setting the paces', () => {
    const logs = [run('r1', '2026-12-01', 4, 29.8), run('r2', '2026-12-03', 4, 29.8), run('r3', '2026-12-06', 4.2, 31.3), testRun('t', '2026-12-10', 4.6, 40)];
    const counted = countedTests(logs, {});
    expect(counted.tests).toEqual([]);
    expect(counted.pending?.logId).toBe('t');
    expect(counted.pending?.doubt).toBe('runs');
    expect(pacesFromLogs(logs, {}).paces).toBeUndefined();
    expect(testState(logs, {}, 't')?.standing).toBe('pending');
  });

  it('45 minutes logged for the 5 km test of a runner who runs 6:00 waits too', () => {
    const logs = [run('r1', '2026-12-04', 5, 30), run('r2', '2026-12-08', 6, 36), run('r3', '2026-12-13', 8, 48), testRun('t', '2026-12-17', 7.2, 45)];
    expect(countedTests(logs, {}).pending?.doubt).toBe('runs');
  });

  it('Telt mee lets it count, and with the setting off it counts as before', () => {
    const logs = [run('r1', '2026-12-04', 5, 30), testRun('t', '2026-12-17', 5, 45)];
    expect(countedTests(logs, { judgments: [{ logId: 't', verdict: 'counts', date: '2026-12-17' }] }).tests.map((t) => t.logId)).toEqual(['t']);
    expect(countedTests(logs, { ask: false }).tests.map((t) => t.logId)).toEqual(['t']);
  });

  it('a normal test, faster than your runs, counts at once and is left as it was', () => {
    const logs = [run('r1', '2026-12-04', 5, 30), run('r2', '2026-12-08', 6, 37), testRun('t', '2026-12-17', 5, 26)];
    const counted = countedTests(logs, {});
    expect(counted.pending).toBeUndefined();
    expect(counted.tests).toEqual([{ date: '2026-12-17', km: 5, minutes: 26, logId: 't', basis: 'whole', wholeKm: 5, wholeMinutes: 26 }]);
  });

  it('a test from before the check (4 December 2026) that already counted keeps counting', () => {
    const logs = [run('r1', '2026-10-01', 5, 30), run('r2', '2026-10-03', 5, 30), run('r3', '2026-10-06', 5, 30), testRun('t', '2026-10-10', 5, 31)];
    expect(countedTests(logs, {}).tests.map((t) => t.logId)).toEqual(['t']);
    expect(countedTests(logs, {}).pending).toBeUndefined();
  });

  it('with fewer than three runs one odd run does not hold a normal test', () => {
    const logs = [run('gps', '2026-12-05', 5, 15), testRun('t', '2026-12-17', 5, 26)];
    expect(countedTests(logs, {}).pending).toBeUndefined();
  });

  it('a first test without runs before it is not held', () => {
    expect(countedTests([testRun('t', '2026-12-17', 5, 40)], {}).tests).toHaveLength(1);
  });

  it('runs older than 90 days and other tests are no yardstick', () => {
    const logs = [run('old', '2026-08-01', 5, 25), testRun('t0', '2026-12-01', 5, 24), testRun('t', '2026-12-17', 5, 24.5)];
    expect(countedTests(logs, {}).pending).toBeUndefined();
  });
});

describe('Rustige loop never slower than a brisk walk (I-249)', () => {
  it('VDOT 19,4 gave 10:35 to 11:55; now 9:45 to 10:15, half a minute behind the Tempoloop', () => {
    const p = racePaces([{ date: '2026-12-10', km: 4.6, minutes: 40 }])!;
    expect(p.vdot).toBe(19.4);
    expect([formatPace(p.easy.fast), formatPace(p.easy.slow)]).toEqual(['9:45', '10:15']);
    expect(p.threshold.slow).toBeLessThan(p.easy.fast);
  });

  it('an ordinary test keeps its Daniels band', () => {
    const p = racePaces([{ date: '2026-12-10', km: 5, minutes: 26 }])!;
    expect(p.easy.slow).toBeLessThan(600);
    expect(p.easy.fast).toBeLessThan(570);
  });
});

describe('pace bands keep their order for slow tests (I-249, Warden ronde 6)', () => {
  it('for 5 km tests of 30 to 70 minutes the Rustige loop is slower than Tempoloop and Intervallen, and under the walk line when it can be', () => {
    for (let min = 30; min <= 70; min += 2.5) {
      const p = racePaces([{ date: '2026-12-10', km: 5, minutes: min }])!;
      expect(p.threshold.slow).toBeLessThan(p.easy.fast);
      expect(p.interval.slow).toBeLessThan(p.easy.fast);
      expect(p.easy.fast).toBeLessThan(p.easy.slow);
      if (p.threshold.slow + 60 <= 595) expect(p.easy.slow).toBeLessThanOrEqual(595);
    }
  });
});

describe('a test unlikely fast for your own runs (I-298)', () => {
  const runs = [run('r1', '2026-12-04', 5, 35), run('r2', '2026-12-08', 6, 42), run('r3', '2026-12-13', 8, 56)];
  it('5 km in 14:00 after runs at 7:00 waits for an answer', () => {
    const counted = countedTests([...runs, testRun('t', '2026-12-17', 5, 14)], {});
    expect(counted.tests).toEqual([]);
    expect(counted.pending?.doubt).toBe('fast');
  });
  it('a real fast test (about 1.4 times as fast as easy runs) counts at once', () => {
    const counted = countedTests([...runs, testRun('t', '2026-12-17', 5, 25)], {});
    expect(counted.tests.map((t) => t.logId)).toEqual(['t']);
    expect(FAST_TEST_PACE_RATIO).toBeLessThan(0.62);
  });
  it('with fewer than three runs, tests from before the start date, Telt mee or the setting off it counts', () => {
    const fast = testRun('t', '2026-12-17', 5, 14);
    expect(countedTests([runs[0], runs[1], fast], {}).tests).toHaveLength(1);
    expect(countedTests([run('a', '2026-11-01', 5, 35), run('b', '2026-11-05', 6, 42), run('c', '2026-11-10', 8, 56), testRun('o', '2026-12-03', 5, 14)], {}).tests).toHaveLength(1);
    expect(countedTests([...runs, fast], { judgments: [{ logId: 't', verdict: 'counts', date: '2026-12-17' }] }).tests).toHaveLength(1);
    expect(countedTests([...runs, fast], { ask: false }).tests).toHaveLength(1);
  });
});

describe('the fast side only holds a test against steady runs (I-298, Warden)', () => {
  it('three walk-jog runs at 10:00/km never hold a test of 27:00 or 29:30', () => {
    const wj = [kind('tpl_walk_jog', 'w1', '2026-12-04', 4, 40), kind('tpl_walk_jog', 'w2', '2026-12-08', 4, 40), kind('tpl_walk_jog_long', 'w3', '2026-12-13', 5, 50)];
    expect(countedTests([...wj, testRun('t', '2026-12-17', 5, 27)], {}).tests.map((t) => t.logId)).toEqual(['t']);
    expect(countedTests([...wj, testRun('t', '2026-12-17', 5, 29.5)], {}).tests.map((t) => t.logId)).toEqual(['t']);
  });
  it('two trail or hill runs at 8:00 plus a flat 5 km in 23:30 count at once', () => {
    const logs = [kind('tpl_easy_run', 'a', '2026-12-04', 8, 64, 400), kind('tpl_hill_intervals', 'b', '2026-12-08', 6, 48), kind('tpl_easy_run', 'c', '2026-12-13', 6, 48), testRun('t', '2026-12-17', 5, 23.5)];
    expect(countedTests(logs, {}).tests.map((t) => t.logId)).toEqual(['t']);
  });
  it('is held against the fastest of the steady runs, not the middle', () => {
    const logs = [run('r1', '2026-12-04', 5, 25), run('r2', '2026-12-08', 6, 45), run('r3', '2026-12-13', 8, 64), testRun('t', '2026-12-17', 5, 16.25)];
    // 0,65 of the fastest run (5:00) but 0,43 of the middle one (7:30): only the middle would hold it.
    expect(countedTests(logs, {}).tests.map((t) => t.logId)).toEqual(['t']);
  });
  it('a bike ride logged as the test (5 km in 9:00) is still held', () => {
    const logs = [run('r1', '2026-12-04', 5, 30), run('r2', '2026-12-08', 6, 37), run('r3', '2026-12-13', 8, 48), testRun('t', '2026-12-17', 5, 9)];
    expect(countedTests(logs, {}).pending?.doubt).toBe('fast');
  });
});

describe('own templates drop out of the steady yardstick too (I-303)', () => {
  // Three own walk-jog templates (nagemaakt) at 9:00/km; a real 5 km in 26:00 is faster than 0,6 of that.
  const own = [{ id: 'tpl_eigen_a', roles: ['start_only'] as const }, { id: 'tpl_eigen_b', roles: ['start_only'] as const }, { id: 'tpl_eigen_c', roles: ['start_only'] as const }];
  const logs = [kind('tpl_eigen_a', 'o1', '2026-12-04', 4, 36), kind('tpl_eigen_b', 'o2', '2026-12-08', 4, 36), kind('tpl_eigen_c', 'o3', '2026-12-13', 5, 45), testRun('t', '2026-12-17', 5, 26)];
  it('without the templates the unknown ids look like steady runs and hold the test', () => {
    expect(countedTests(logs, {}).pending?.doubt).toBe('fast');
  });
  it('with the templates the three own walk-jog runs no longer hold a real 5 km under 27:00', () => {
    const counted = countedTests(logs, { templates: own });
    expect(counted.pending).toBeUndefined();
    expect(counted.tests.map((t) => t.logId)).toEqual(['t']);
  });
  it('the settings route knows the templates too: judgmentOptions and the quiet line on Vandaag', () => {
    expect(pendingTestLine(logs, undefined)?.logId).toBe('t');
    expect(pendingTestLine(logs, undefined, own)).toBeUndefined();
    expect(countedTests(logs, judgmentOptions(undefined, own)).tests.map((t) => t.logId)).toEqual(['t']);
  });
});
