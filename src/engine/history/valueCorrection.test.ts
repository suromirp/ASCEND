import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import { migrateLogValueCorrection } from '../../storage/core/migrations';
import type { ExternalActivity } from '../integrations/activityImport/externalActivity';
import { applyAlignment, restoreManual } from '../integrations/watchAlign';
import { canCorrectValues, correctValues, firstValues, undoValueCorrection } from './valueCorrection';

const AT = '2026-11-20T12:00:00.000Z';
const run = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'r1', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2026-11-19', completedAt: '2026-11-19T10:00:00.000Z', variant: 'full',
  durationMinutes: 45, rpe: 4, source: 'manual', cardioData: { durationMinutes: 45, distanceKm: 7, source: 'manual' }, ...over,
});

describe('correctValues', () => {
  it('replaces the duration on the log and in its block, keeps the first, and back is exactly as it was', () => {
    const next = correctValues(run(), { durationMinutes: 54, rpe: 6 }, AT)!;
    expect(next).toMatchObject({ durationMinutes: 54, rpe: 6, cardioData: { durationMinutes: 54, distanceKm: 7 }, completedAt: '2026-11-19T10:00:00.000Z' });
    expect(next.valueCorrection).toEqual({ at: AT, wasDurationMinutes: 45, wasRpe: 4 });
    expect(undoValueCorrection(next)).toEqual(run());
  });

  it('keeps only what was corrected', () => {
    expect(correctValues(run(), { durationMinutes: 45, rpe: 6 }, AT)!.valueCorrection).toEqual({ at: AT, wasRpe: 4 });
    expect(correctValues(run(), { durationMinutes: 50, rpe: 4 }, AT)!.valueCorrection).toEqual({ at: AT, wasDurationMinutes: 45 });
  });

  it('a second correction keeps the first numbers, and the first number again is an undo of that number', () => {
    const one = correctValues(run(), { durationMinutes: 54, rpe: 6 }, AT)!;
    const two = correctValues(one, { durationMinutes: 60, rpe: 4 }, AT)!;
    expect(two.valueCorrection).toEqual({ at: AT, wasDurationMinutes: 45 });
    expect(firstValues(two)).toEqual({ durationMinutes: 45, rpe: 4 });
    expect(correctValues(two, { durationMinutes: 45, rpe: 4 }, AT)).toEqual(run());
  });

  it('a rating that was missing or assumed comes back that way', () => {
    const { rpe: _none, ...without } = run();
    void _none;
    const rated = correctValues(without, { durationMinutes: 45, rpe: 7 }, AT)!;
    expect(rated).toMatchObject({ rpe: 7, valueCorrection: { wasRpe: null } });
    expect(firstValues(rated)).toEqual({ durationMinutes: 45 });
    expect(undoValueCorrection(rated)).toEqual(without);
    const assumed = run({ rpeAssumed: true });
    const answered = correctValues(assumed, { durationMinutes: 45, rpe: 7 }, AT)!;
    expect(answered.rpeAssumed).toBeUndefined();
    expect(undoValueCorrection(answered)).toEqual(assumed);
  });

  it('what was filled in after the correction stays when it is undone', () => {
    const next = { ...correctValues(run(), { durationMinutes: 54 }, AT)!, rpe: 8, notes: 'Wind' };
    expect(undoValueCorrection(next)).toEqual({ ...run(), rpe: 8, notes: 'Wind' });
  });

  it('puts back a block that held another duration, and part of a minute', () => {
    const odd = run({ durationMinutes: 45.4, cardioData: { durationMinutes: 44, source: 'manual' } });
    expect(correctValues(odd, { durationMinutes: 45, rpe: 4 }, AT)).toBeUndefined();
    expect(correctValues(odd, { durationMinutes: 45, rpe: 5 }, AT)).toMatchObject({ durationMinutes: 45.4, cardioData: { durationMinutes: 44 } });
    const longer = correctValues(odd, { durationMinutes: 50, rpe: 4 }, AT)!;
    expect(undoValueCorrection(longer)).toEqual(odd);
    expect(correctValues(longer, { durationMinutes: 45, rpe: 4 }, AT)).toEqual(odd);
  });

  it('works on a strength log, which has no block', () => {
    const strength = run({ type: 'strength', cardioData: undefined });
    const next = correctValues(strength, { durationMinutes: 70, rpe: 8 }, AT)!;
    expect(next.cardioData).toBeUndefined();
    expect(undoValueCorrection(next)).toEqual(strength);
  });

  it('refuses what cannot be right or changes nothing', () => {
    for (const to of [{ durationMinutes: 45, rpe: 4 }, { durationMinutes: 45 }, { durationMinutes: 0, rpe: 4 }, { durationMinutes: NaN }, { durationMinutes: 50, rpe: 11 }, { durationMinutes: 50, rpe: 6.5 }]) expect(correctValues(run(), to, AT)).toBeUndefined();
  });
});

describe('canCorrectValues', () => {
  it('only a log made by hand that stands on its own numbers, and no rest day', () => {
    expect(canCorrectValues(run())).toBe(true);
    for (const log of [run({ source: 'garmin', externalId: 'intervals:1' }), run({ source: 'macrofactor' }), run({ manualMeasured: { at: AT, values: {}, strength: { workoutId: 'w1' } } }), run({ type: 'recovery', durationMinutes: 0 })]) {
      expect(canCorrectValues(log)).toBe(false);
      expect(correctValues(log, { durationMinutes: 50, rpe: 6 }, AT)).toBeUndefined();
    }
  });

  it('the watch takes over the corrected numbers, and after putting back the first ones are still there', () => {
    const corrected = correctValues(run(), { durationMinutes: 54, rpe: 6 }, AT)!;
    const activity: ExternalActivity = { externalId: 'intervals:9', source: 'garmin', kind: 'run', start: '2026-11-19T09:00:00', durationSec: 55 * 60, distanceM: 7100, treadmill: false };
    const aligned = applyAlignment(corrected, activity, new Date(AT));
    expect(aligned).toMatchObject({ durationMinutes: 55, rpe: 6 });
    expect(undoValueCorrection(aligned)).toBeUndefined();
    const own = restoreManual(aligned);
    expect(own).toEqual(corrected);
    expect(undoValueCorrection(own)).toEqual(run());
  });
});

describe('migrateLogValueCorrection', () => {
  const good = { at: AT, wasDurationMinutes: 45, wasRpe: null };
  it('keeps a whole one, and a damaged one loses only the field', () => {
    expect(migrateLogValueCorrection(run())).toEqual(run());
    expect(migrateLogValueCorrection(run({ valueCorrection: good }))).toEqual(run({ valueCorrection: good }));
    for (const bad of [null, 'x', {}, { at: AT }, { ...good, at: 'gisteren' }, { ...good, wasDurationMinutes: '45' }, { ...good, wasDurationMinutes: -1 }, { ...good, wasRpe: 40 }, { ...good, wasBlockMinutes: 'x' }]) expect(migrateLogValueCorrection(run({ valueCorrection: bad as never }))).toEqual(run());
  });
});
