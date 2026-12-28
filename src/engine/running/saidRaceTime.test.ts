import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import { expectedRaceTime } from '../goals/raceReadiness';
import { readSaidRaceTime, testsOrSaid } from './saidRaceTime';
import { judgmentOptions, pacesFromLogs } from './testJudgment';

// Made-up times.
const SAID = { date: '2027-01-04', km: 5, minutes: 27.5 };
const TODAY = '2027-01-12';
const test = (completedDate: string, minutes: number): SessionLog => ({
  id: `t-${completedDate}`, templateId: 'tpl_test_run', type: 'cardio', completedDate, completedAt: `${completedDate}T10:00:00.000Z`, variant: 'full', source: 'manual', rpe: 9, durationMinutes: minutes,
  cardioData: { durationMinutes: minutes, distanceKm: 5, source: 'manual' },
}) as unknown as SessionLog;

describe('reading the time you gave', () => {
  it('keeps a whole one and nothing else', () => {
    expect(readSaidRaceTime(SAID)).toEqual(SAID);
    expect(readSaidRaceTime({ ...SAID, extra: 1 })).toEqual(SAID);
    for (const bad of [undefined, null, 'x', {}, { ...SAID, km: 7 }, { ...SAID, minutes: 2 }, { ...SAID, minutes: Number.NaN }, { ...SAID, minutes: '27' }, { ...SAID, date: 'gisteren' }, { ...SAID, date: '2027-13-40' }]) {
      expect(readSaidRaceTime(bad), JSON.stringify(bad)).toBeUndefined();
    }
  });
});

describe('what reads it', () => {
  it('your paces and the expected time follow it as long as no test counts', () => {
    const options = judgmentOptions({ saidRaceTime: SAID });
    expect(options.said).toEqual(SAID);
    const { paces, counted } = pacesFromLogs([], options);
    expect(paces?.test).toMatchObject({ basis: 'said', minutes: 27.5 });
    expect(counted.tests).toEqual([]);
    const time = expectedRaceTime([], TODAY, 10, options);
    expect(time).toMatchObject({ status: 'ok' });
  });

  it('a test of your own takes over, and nothing asks for a test because of it', () => {
    const options = judgmentOptions({ saidRaceTime: SAID });
    const { paces } = pacesFromLogs([test('2027-01-10', 26)], options);
    expect(paces?.test).toMatchObject({ minutes: 26 });
    expect(paces?.test.basis).not.toBe('said');
    expect(JSON.stringify(expectedRaceTime([test('2027-01-10', 26)], TODAY, 10, options))).not.toContain('"said"');
  });

  it('a day before you gave it knows nothing of it', () => {
    expect(testsOrSaid([], SAID, '2027-01-03')).toEqual([]);
    expect(testsOrSaid([], undefined)).toEqual([]);
  });
});
