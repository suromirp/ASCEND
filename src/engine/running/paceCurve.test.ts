import { describe, it, expect } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { RunDetail, RunKm } from '../../models/runDetail';
import type { TestResult } from './racePrediction';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { CURVE_MIN, paceCurve, paceCurveLine, paceCurveWaitLine, trainingEffort } from './paceCurve';

const { templates } = buildDefaultProgramData();

// Made up runs: only the km and best 5 km the details would give.
function kms(paces: number[]): RunKm[] {
  return paces.map((p, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: p, paceSecKm: p }));
}

function detail(paces: number[], bestFiveSec?: number): RunDetail {
  return {
    version: 1, wholeKm: paces.length, wholeMinutes: paces.reduce((a, b) => a + b, 0) / 60, builtAt: '2026-10-01T00:00:00.000Z',
    totalM: paces.length * 1000, movingSec: paces.reduce((a, b) => a + b, 0), pauseSec: 0, kms: kms(paces),
    line: { n: 0, distM: [], timeSec: [], paceSecKm: [], hr: [], altitudeM: [] },
    ...(bestFiveSec !== undefined ? { bestFive: { startM: 0, endM: 5000, startSec: 0, sec: bestFiveSec, kms: [] } } : {}),
  };
}

let n = 0;
function run(date: string, paces: number[], extra: { bestFiveSec?: number; templateId?: string; treadmill?: boolean; walk?: boolean } = {}): SessionLog {
  n++;
  return {
    id: `run_${n}`, templateId: extra.templateId ?? 'tpl_easy_run', type: extra.walk ? 'hiking' : 'cardio', sport: extra.walk ? 'hiking' : 'running',
    completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'garmin',
    cardioData: { durationMinutes: 40, distanceKm: paces.length, ...(extra.treadmill ? { environment: 'treadmill' } : {}) },
    runDetail: detail(paces, extra.bestFiveSec),
  } as SessionLog;
}

// A 5 km test in 25:00 (300 s per km).
const TEST: TestResult = { date: '2026-09-01', km: 5, minutes: 25, logId: 'test_1', basis: 'whole' };
const TODAY = '2026-10-15';

describe('trainingEffort: the fastest pieces of an ordinary run', () => {
  it('takes the best 5 km, and without it the fastest three kilometres in a row', () => {
    expect(trainingEffort(run('2026-09-10', [330, 320, 310, 320, 330, 340], { bestFiveSec: 1600 }))).toMatchObject({ km: 5, minutes: 1600 / 60 });
    const three = trainingEffort(run('2026-09-10', [340, 310, 300, 305, 350]));
    expect(three).toMatchObject({ km: 3, minutes: (310 + 300 + 305) / 60 });
  });

  it('leaves out the treadmill, walks, short runs and the test itself', () => {
    expect(trainingEffort(run('2026-09-10', [300, 300, 300, 300, 300], { bestFiveSec: 1500, treadmill: true }))).toBeUndefined();
    expect(trainingEffort(run('2026-09-10', [600, 600, 600, 600, 600], { walk: true, bestFiveSec: 3000 }))).toBeUndefined();
    expect(trainingEffort(run('2026-09-10', [300, 300]))).toBeUndefined();
    expect(trainingEffort(run('2026-09-10', [300, 300, 300, 300, 300], { bestFiveSec: 1500, templateId: 'tpl_test_run' }))).toBeUndefined();
  });

  it('recognises a test and a race by the role, and does not count a race as training', () => {
    const race = run('2026-09-10', [280, 280, 280, 280, 280], { bestFiveSec: 1400, templateId: 'tpl_race' });
    expect(trainingEffort(race, templates)).toBeUndefined();
    expect(trainingEffort(race)).toBeUndefined();
    // An own template with the role test under another id.
    const own = run('2026-09-10', [290, 290, 290, 290, 290], { bestFiveSec: 1450, templateId: 'tpl_eigen_test' });
    expect(trainingEffort(own, [{ id: 'tpl_eigen_test', roles: ['test'] }])).toBeUndefined();
    expect(trainingEffort(own, [{ id: 'tpl_eigen_test', roles: [] }])).toBeDefined();
  });
});

describe('paceCurve: a check next to the test', () => {
  const easy = [
    run('2026-09-08', [330, 330, 330, 330, 330], { bestFiveSec: 1650 }),
    run('2026-09-15', [325, 325, 325, 325, 325], { bestFiveSec: 1625 }),
    run('2026-09-22', [320, 320, 320, 320, 320], { bestFiveSec: 1600 }),
  ];

  it('says nothing without a test, and waits a few weeks and a few runs after the test', () => {
    expect(paceCurve(easy, undefined, TODAY)).toBeUndefined();
    expect(paceCurve(easy, TEST, '2026-09-20')).toMatchObject({ state: 'wait' });
    expect(paceCurve(easy.slice(0, 2), TEST, TODAY)).toMatchObject({ state: 'wait', runs: 2 });
    expect(CURVE_MIN).toEqual({ runs: 3, days: 21 });
  });

  it('fits the test if your fastest piece is not far from your test pace', () => {
    const r = paceCurve(easy, TEST, TODAY);
    expect(r).toMatchObject({ state: 'ready', verdict: 'fits', runs: 3 });
    if (r?.state === 'ready') expect(r.best.date).toBe('2026-09-22');
  });

  it('points to faster if a piece in training was clearly faster than the test', () => {
    const fast = [...easy, run('2026-10-01', [285, 285, 285, 285, 285], { bestFiveSec: 1425 })];
    expect(paceCurve(fast, TEST, TODAY)).toMatchObject({ state: 'ready', verdict: 'faster' });
  });

  it('calls a much easier training normal, no decline', () => {
    const slow = [
      run('2026-09-08', [380, 380, 380, 380, 380], { bestFiveSec: 1900 }),
      run('2026-09-15', [385, 385, 385, 385, 385], { bestFiveSec: 1925 }),
      run('2026-09-22', [390, 390, 390, 390, 390], { bestFiveSec: 1950 }),
    ];
    expect(paceCurve(slow, TEST, TODAY)).toMatchObject({ state: 'ready', verdict: 'easier' });
  });

  it('a fast race after the test does not make the curve faster', () => {
    const race = run('2026-10-03', [270, 270, 270, 270, 270], { bestFiveSec: 1350, templateId: 'tpl_race' });
    expect(paceCurve([...easy, race], TEST, TODAY, templates)).toMatchObject({ state: 'ready', verdict: 'fits', runs: 3 });
  });

  it('only looks at runs after the last test that counts, up to and including today', () => {
    const before = run('2026-08-20', [280, 280, 280, 280, 280], { bestFiveSec: 1400 });
    const tomorrow = run('2026-10-16', [280, 280, 280, 280, 280], { bestFiveSec: 1400 });
    expect(paceCurve([...easy, before, tomorrow], TEST, TODAY)).toMatchObject({ verdict: 'fits' });
  });
});

describe('paceCurveLine: the sentence under your test pace', () => {
  it('says the dry fact first and then what it means', () => {
    const fits = paceCurve([
      run('2026-09-08', [330, 330, 330, 330, 330], { bestFiveSec: 1650 }),
      run('2026-09-15', [325, 325, 325, 325, 325], { bestFiveSec: 1625 }),
      run('2026-09-22', [320, 320, 320, 320, 320], { bestFiveSec: 1600 }),
    ], TEST, TODAY);
    if (fits?.state !== 'ready') throw new Error('klaar');
    expect(paceCurveLine(fits)).toBe('Je snelste 5 km in training sinds je test was 26:40, op 22 sep. Dat past bij je testtempo\'s.');
    expect(paceCurveLine({ ...fits, verdict: 'faster' })).toContain('Je trainingen wijzen op iets sneller dan je laatste test. Een nieuwe test over een paar weken zegt meer.');
    expect(paceCurveLine({ ...fits, verdict: 'easier' })).toContain('In training loop je zelden voluit');
  });

  it('while waiting says from when and how many runs are still needed', () => {
    expect(paceCurveWaitLine({ state: 'wait', test: TEST, runs: 1, readyFrom: '2026-09-22' }, '2026-09-10')).toBe('Vanaf 22 sep en na nog 2 loopjes met details staan je snelste stukken in training naast je test.');
    expect(paceCurveWaitLine({ state: 'wait', test: TEST, runs: 2, readyFrom: '2026-09-22' }, '2026-10-01')).toBe('Na nog 1 loop met details staan je snelste stukken in training naast je test.');
  });
});
