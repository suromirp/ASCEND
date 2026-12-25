import { describe, expect, it } from 'vitest';
import { doubleMornings, morningsToImport } from './morningDouble';
import { isSourcelessMorning, orderBySource } from '../integrations/sourcePrecedence';
import { baselineValues, dayRecord } from './wellnessCheck';
import type { RecoveryMetric } from '../../models/metrics';

// Made-up mornings.
const m = (id: string, numbers: Partial<RecoveryMetric> = { restingHeartRate: 50 }): RecoveryMetric => ({ id, date: id.slice(id.indexOf(':') + 1), source: 'import', ...numbers });

describe('a morning without a source', () => {
  it('is only the id that the import made itself', () => {
    expect(isSourcelessMorning('import:2026-11-10')).toBe(true);
    for (const id of ['intervals.icu:2026-11-10', 'health-connect:2026-11-10', 'manual:2026-11-10', 'garmin:2026-11-10', 'important:2026-11-10', 'eigen-id']) expect(isSourcelessMorning(id)).toBe(false);
  });
});

describe('doubleMornings', () => {
  it('calls the morning without a source when a morning with a source on that day also has every number', () => {
    const list = [m('import:2026-11-10', { restingHeartRate: 58, sleepMinutes: 300 }), m('intervals.icu:2026-11-10', { restingHeartRate: 50, hrv: 60, sleepMinutes: 440 })];
    expect(doubleMornings(list).map((r) => r.id)).toEqual(['import:2026-11-10']);
  });

  it('keeps it when it has a number the other one lacks, when it is alone, or on another day', () => {
    expect(doubleMornings([m('import:2026-11-10', { hrv: 66 }), m('intervals.icu:2026-11-10')])).toEqual([]);
    expect(doubleMornings([m('import:2026-11-10')])).toEqual([]);
    expect(doubleMornings([m('import:2026-11-10'), m('intervals.icu:2026-11-11')])).toEqual([]);
  });

  it('two sources cover it together, and a morning with a source is never named', () => {
    const list = [m('import:2026-11-10', { restingHeartRate: 58, sleepMinutes: 300 }), m('intervals.icu:2026-11-10', { restingHeartRate: 50 }), m('health-connect:2026-11-10', { sleepMinutes: 420 }), m('manual:2026-11-10', { restingHeartRate: 49 })];
    expect(doubleMornings(list).map((r) => r.id)).toEqual(['import:2026-11-10']);
  });

  it('`others` helps to cover but is not judged itself', () => {
    expect(doubleMornings([m('import:2026-11-10')], [m('intervals.icu:2026-11-10'), m('import:2026-11-11'), m('intervals.icu:2026-11-11')]).map((r) => r.id)).toEqual(['import:2026-11-10']);
  });
});

describe('morningsToImport', () => {
  it('writes nothing the device already has and no morning without a source that adds nothing', () => {
    const device = [m('intervals.icu:2026-11-10'), m('import:2026-11-12')];
    const incoming = [m('intervals.icu:2026-11-10', { restingHeartRate: 44 }), m('import:2026-11-10'), m('import:2026-11-11'), m('import:2026-11-12', { restingHeartRate: 44 }), m('import:2026-11-13'), m('intervals.icu:2026-11-13')];
    expect(morningsToImport(device, incoming).map((r) => r.id)).toEqual(['import:2026-11-11', 'intervals.icu:2026-11-13']);
  });

  it('a file with only mornings without a source comes in whole on an empty device', () => {
    const incoming = [m('import:2026-11-10'), m('import:2026-11-11')];
    expect(morningsToImport([], incoming)).toEqual(incoming);
  });
});

describe('the order when reading', () => {
  // In storage "import:" comes before "intervals.icu:", because of the key order.
  const stored = [m('import:2026-11-10', { restingHeartRate: 58, hrv: 66 }), m('health-connect:2026-11-10', { restingHeartRate: 54, sleepMinutes: 400 }), m('intervals.icu:2026-11-10', { restingHeartRate: 50 })];

  it('first the source that takes precedence, then the supplementing one, the morning without a source last', () => {
    expect(orderBySource(stored).map((r) => r.id)).toEqual(['intervals.icu:2026-11-10', 'health-connect:2026-11-10', 'import:2026-11-10']);
  });

  it('the day and the average take the number of the source', () => {
    const ordered = orderBySource(stored);
    expect(dayRecord('2026-11-10', ordered)).toMatchObject({ id: 'intervals.icu:2026-11-10', restingHeartRate: 50, sleepMinutes: 400, hrv: 66 });
    expect(baselineValues('2026-11-11', ordered, (r) => r.restingHeartRate)).toEqual([50]);
  });
});
