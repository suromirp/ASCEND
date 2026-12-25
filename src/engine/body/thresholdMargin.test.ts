import { describe, expect, it } from 'vitest';
import type { AnchorEntry } from '../../models/heartAnchor';
import type { IllnessEpisode } from '../../models/illness';
import type { SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';
import { runFloor, runsAboveThreshold, thresholdMargin, trainingBreaks, type MarginInput } from './thresholdMargin';

// Everything here is made up.
const TODAY = '2026-12-01';
const ago = (days: number) => addDays(TODAY, -days);

interface Over { templateId?: string; strap?: boolean; feelsC?: number; tempC?: number; noWeather?: boolean; pauseAt?: number; slopeAt?: number }
/** A run of whole kilometres; `hr` per kilometre. */
function run(id: string, date: string, paceSec: number, hr: number[], o: Over = {}): SessionLog {
  const kms = hr.map((hrAvg, i) => ({
    index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: paceSec, paceSecKm: paceSec, hrAvg,
    ...(o.pauseAt === i ? { pauseSec: 40 } : {}), ...(o.slopeAt === i ? { gapSecKm: paceSec - 10 } : {}),
  }));
  const minutes = (paceSec * hr.length) / 60;
  return {
    id, templateId: o.templateId ?? 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual',
    cardioData: { durationMinutes: minutes, distanceKm: hr.length, source: 'manual' },
    detail: { version: 1, quality: { chestStrapSeen: o.strap !== false }, ...(o.noWeather ? {} : { conditions: o.tempC !== undefined ? { tempC: o.tempC } : { feelsC: o.feelsC ?? 12 } }) },
    runDetail: {
      version: 1, wholeKm: hr.length, wholeMinutes: minutes, builtAt: 'x', totalM: hr.length * 1000, movingSec: paceSec * hr.length, pauseSec: 0, kms, line: { n: 2, distM: [0, 1], timeSec: [0, 1], paceSecKm: [null, null], hr: [null, null], altitudeM: [null, null] },
      ...(hr.length === 5 ? { bestFive: { startM: 0, endM: 5000, startSec: 0, sec: paceSec * 5, kms } } : {}),
    },
  } as unknown as SessionLog;
}
// 27 minutes at 175 gives a threshold of 172 (98 percent).
const test = (id: string, date: string, hr = 175) => run(id, date, 324, [hr, hr, hr, hr, hr], { templateId: 'tpl_test_run' });
// A run every week, so that there is no stop.
const weekly = (from = 420) => Array.from({ length: Math.ceil(from / 7) }, (_, i) => run(`w${i}`, ago(i * 7), 420, [140, 141, 142, 143]));
const line = (over: Partial<AnchorEntry>): AnchorEntry => ({ field: 'lthr', value: 172, source: 'testloop', changedOn: ago(0), ...over });
const margin = (entry: Partial<AnchorEntry> | undefined, logs: SessionLog[] = weekly(), illnessEpisodes?: IllnessEpisode[]) =>
  thresholdMargin({ settings: { heartRate: { lthr: 172 }, heartRateHistory: entry ? [line(entry)] : [], illnessEpisodes } as MarginInput['settings'], logs, options: { ask: false }, today: TODAY });

describe('the margin of the threshold', () => {
  it('is not there without a threshold', () => {
    expect(thresholdMargin({ settings: {}, logs: weekly(), options: {}, today: TODAY })).toBeUndefined();
  });

  it('is five beats after one test, and wider with the months', () => {
    expect(margin({ measuredOn: ago(30) })).toEqual({ value: 172, low: 167, high: 177, margin: 5, wide: false, sound: true, testHelps: true, lab: false, since: ago(30) });
    expect(margin({ measuredOn: ago(150) })).toMatchObject({ margin: 6, wide: true, testHelps: true });
  });

  it('three tests that agree make it smaller, tests that point elsewhere do not', () => {
    const three = [test('a', ago(90)), test('b', ago(75)), test('c', ago(60))];
    expect(margin({ measuredOn: ago(60) }, [...weekly(), ...three])!.margin).toBe(4);
    expect(margin({ source: 'zelf', changedOn: ago(200) }, [...weekly(), ...three])!.margin).toBe(4);
    expect(margin({ source: 'zelf', changedOn: ago(200) }, [...weekly(), test('d', ago(60), 185)])!.margin).toBe(9);
  });

  it('a counted test never makes it wider, for a lab value either', () => {
    for (const source of ['labtest', 'zelf', 'testloop', 'horloge'] as const) {
      for (const days of [10, 60, 200]) {
        const without = margin({ source, measuredOn: ago(250), changedOn: ago(250) })!.margin;
        expect(margin({ source, measuredOn: ago(250), changedOn: ago(250) }, [...weekly(), test('a', ago(days))])!.margin).toBeLessThanOrEqual(without);
      }
    }
  });

  it('a later test never makes it wider, also when it points elsewhere or was at the wrist', () => {
    const typed = { source: 'zelf', changedOn: ago(200) } as const;
    const three = [test('a', ago(90)), test('b', ago(75)), test('c', ago(60))];
    const wrist = run('w', ago(20), 324, [175, 175, 175, 175, 175], { templateId: 'tpl_test_run', strap: false });
    const at = (logs: SessionLog[]) => thresholdMargin({ settings: { heartRate: { lthr: 172 }, heartRateHistory: [line(typed)], noStrapTest: 'margin' }, logs: [...weekly(), ...logs], options: { ask: false }, today: TODAY })!.margin;
    expect(at(three)).toBe(4);
    expect(at([...three, wrist])).toBe(4);
    expect(at([...three, test('d', ago(10), 185), test('e', ago(5), 185)])).toBe(4);
    expect(at([three[0]])).toBe(5);
    expect(at([three[0], test('d', ago(10), 181)])).toBe(5);
    // Two at the wrist agree with each other: wide, but no worse than what was typed.
    expect(at([{ ...wrist, id: 'w2', completedDate: ago(30) }, wrist])).toBe(9);
  });

  it('says that a test helps only when the last one was any use for the threshold', () => {
    const typed = { source: 'zelf', changedOn: ago(200) } as const;
    const last = (t: SessionLog) => margin(typed, [...weekly(), t])!.testHelps;
    expect(margin(typed)!.testHelps).toBe(true);
    expect(last(test('a', ago(100)))).toBe(true);
    // It pointed elsewhere and you kept your number.
    expect(last(test('a', ago(100), 185))).toBe(false);
    expect(last(run('a', ago(100), 276, [175, 175, 175, 175, 175], { templateId: 'tpl_test_run' }))).toBe(false);
    expect(last(run('a', ago(100), 324, [175, 175, 175, 175, 175], { templateId: 'tpl_test_run', strap: false }))).toBe(false);
  });

  it('a number accepted from a test at the wrist stays wide when those no longer count', () => {
    expect(margin({ measuredOn: ago(30) }, [...weekly(), run('a', ago(30), 324, [175, 175, 175, 175, 175], { templateId: 'tpl_test_run', strap: false })])!.margin).toBe(11);
  });

  it('a lab value is as sure as one test', () => {
    expect(margin({ source: 'labtest', measuredOn: ago(30) })!.margin).toBe(5);
  });

  it('a typed number and one of a watch start wide; without a known day it stays at that', () => {
    expect(margin({ source: 'zelf' })!.margin).toBe(8);
    expect(margin({ source: 'horloge' })!.margin).toBe(11);
    expect(margin({ source: 'zelf', baseline: true, changedOn: ago(400) })!.margin).toBe(8);
    expect(margin(undefined)!.margin).toBe(8);
  });

  it('a stop of more than four weeks and an illness of more than a week make it wider', () => {
    const measuredOn = ago(60);
    const gap = (days: number) => [run('x', ago(20 + days), 420, [140, 140]), run('y', ago(20), 420, [140, 140]), run('z', ago(5), 420, [140, 140]), ...weekly().filter((l) => l.completedDate < ago(20 + days))];
    expect(margin({ measuredOn }, gap(28))!.margin).toBe(5);
    expect(margin({ measuredOn }, gap(29))!.margin).toBe(8);
    const ill = (days: number) => [{ id: 'z', kind: 'below_neck', startDate: ago(30), endDate: ago(30 - days), createdAt: 'x' }] as unknown as IllnessEpisode[];
    expect(margin({ measuredOn }, weekly(), ill(7))!.margin).toBe(5);
    expect(margin({ measuredOn }, weekly(), ill(8))!.margin).toBe(7);
    // Before the measurement it says nothing.
    expect(margin({ measuredOn: ago(15) }, gap(29))!.margin).toBe(5);
  });

  it('does not depend on the order of the logs', () => {
    const logs = [...weekly(), test('a', ago(90)), test('b', ago(75)), test('c', ago(60), 176)];
    expect(margin({ measuredOn: ago(60) }, [...logs].reverse())).toEqual(margin({ measuredOn: ago(60) }, logs));
  });
});

describe('long stops and illnesses', () => {
  it('names a stop that is over and one that lasts, and takes an illness inside it as the same break', () => {
    const logs = [run('a', ago(80), 420, [140]), run('b', ago(40), 420, [140])];
    const ill = [{ id: 'z', kind: 'stomach', startDate: ago(75), endDate: ago(60), createdAt: 'x' }] as unknown as IllnessEpisode[];
    expect(trainingBreaks(logs, ill, TODAY)).toEqual([{ kind: 'stop', from: ago(80), end: ago(40) }, { kind: 'stop', from: ago(40) }]);
    expect(trainingBreaks([], undefined, TODAY)).toEqual([]);
    // What lies ahead does not count, and a stop that ended on the day itself hides no illness that went on.
    expect(trainingBreaks([run('a', ago(2), 420, [140]), run('b', addDays(TODAY, 40), 420, [140])], undefined, TODAY)).toEqual([]);
    const on = [{ id: 'z', kind: 'stomach', startDate: ago(45), endDate: ago(28), createdAt: 'x' }] as unknown as IllnessEpisode[];
    const steady = [run('a', ago(80), 420, [140]), run('b', ago(40), 420, [140]), run('c', ago(20), 420, [140])];
    expect(trainingBreaks(steady, on, TODAY, ago(40)).map((b) => b.kind)).toEqual(['illness']);
  });
});

describe('a solid stretch of an ordinary run', () => {
  const hard = [150, 178, 180, 181, 181];
  it('gives the lowest threshold that fits: 98 percent of the best 20 minutes', () => {
    expect(runFloor(run('a', TODAY, 300, hard))).toBe(176);
    expect(runFloor(run('a', TODAY, 300, hard), 'friel')).toBe(180);
  });

  it('says nothing without a strap, in the heat, with a pause, on a slope, or after minute 45', () => {
    expect(runFloor(run('a', TODAY, 300, hard, { strap: false }))).toBeUndefined();
    expect(runFloor(run('a', TODAY, 300, hard, { feelsC: 25 }))).toBeUndefined();
    expect(runFloor(run('a', TODAY, 300, hard, { feelsC: 24 }))).toBe(176);
    expect(runFloor(run('a', TODAY, 300, hard, { tempC: 26 }))).toBeUndefined();
    expect(runFloor(run('a', TODAY, 300, hard, { noWeather: true }))).toBeUndefined();
    expect(runFloor({ ...run('a', TODAY, 300, hard), durationMinutes: 40, cardioData: { durationMinutes: 40, distanceKm: 7, source: 'manual' } } as SessionLog)).toBeUndefined();
    expect(runFloor({ ...run('a', TODAY, 300, hard), trim: {} } as unknown as SessionLog)).toBeUndefined();
    expect(runFloor(run('a', TODAY, 300, hard, { pauseAt: 2 }))).toBeUndefined();
    expect(runFloor(run('a', TODAY, 300, hard, { slopeAt: 2 }))).toBeUndefined();
    expect(runFloor(run('a', TODAY, 300, [180, 180, 180]))).toBeUndefined();
    expect(runFloor(run('a', TODAY, 300, [140, 140, 140, 140, 140, 140, 182, 182, 182, 182]))).toBe(Math.round(0.98 * ((140 + 3 * 182) / 4)));
  });

  it('counts days since the last test, and no test itself', () => {
    const settings = { heartRate: { lthr: 172 } };
    const logs = [run('a', ago(20), 300, hard), run('b', ago(6), 300, hard), run('c', ago(40), 300, hard), { ...run('d', ago(3), 300, hard), templateId: 'tpl_test_run' }];
    const input = { settings, logs, options: {}, today: TODAY };
    expect(runsAboveThreshold(input)).toEqual([ago(20), ago(6)]);
    expect(runsAboveThreshold(input, ago(20))).toEqual([ago(6)]);
    expect(runsAboveThreshold({ ...input, settings: { heartRate: { lthr: 174 } } })).toEqual([]);
  });
});
