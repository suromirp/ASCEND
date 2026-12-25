import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { mondayOfWeek } from '../../utils/dates';
import { readMacroFactorCsv, type MacroFactorWorkout } from './macrofactorImport';
import { doubtAbout, planMacroFactor, strengthDataFor, type NameMapping } from './macrofactorLink';
import { findSameWorkoutLog, setOverlap } from './macrofactorSame';

const CSV = [
  'Date,Workout Duration,Workout,Exercise,Set Type,Weight (kg),Reps,RIR',
  ...[['Squat', 100, 6], ['Squat', 100, 6], ['Squat', 100, 5], ['Leg Press', 180, 10], ['Leg Press', 180, 10]].map(
    ([ex, w, r]) => `2026-10-14,3720,Lower A,${ex},Working,${w},${r},2`,
  ),
].join('\n');
const original = readMacroFactorCsv(CSV).workouts[0];
// The same training after a rename in MacroFactor: the id changes with the name.
const renamed: MacroFactorWorkout = { ...original, name: 'Benen zwaar', externalId: 'macrofactor:2026-10-14:benen zwaar' };

const { templates } = buildDefaultProgramData();
const lower = templates.find((t) => t.id === 'tpl_lower_a')!;
const MAPPING: NameMapping = { 'lower a': 'tpl_lower_a', 'benen zwaar': 'tpl_lower_a' };

function storedLog(extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id: 'log_mf', templateId: 'tpl_lower_a', type: 'strength', completedDate: '2026-10-14', completedAt: '2026-10-14T19:00:00.000Z',
    variant: 'custom', durationMinutes: 62, source: 'macrofactor', externalId: original.externalId,
    strengthData: strengthDataFor(original, lower), ...extra,
  };
}
const week: PlannedSession[] = [{ id: 'p_la', templateId: 'tpl_lower_a', scheduledDate: '2026-10-14', weekStartDate: mondayOfWeek('2026-10-14'), status: 'planned', order: 0 }];

describe('the same workout under another name', () => {
  it('does not make a second log if the name in MacroFactor changed', () => {
    const { proposals, alreadyDone } = planMacroFactor([renamed], MAPPING, [], week, templates, [storedLog()]);
    expect(proposals.filter((p) => p.kind === 'new')).toHaveLength(0);
    expect(alreadyDone).toBe(1);
  });

  it('does not ask to link the new name either', () => {
    const { proposals } = planMacroFactor([renamed], {}, [], week, templates, [storedLog()]);
    expect(proposals.filter((p) => p.kind === 'unmapped')).toHaveLength(0);
  });

  it('recognises it with a set more or less', () => {
    const extra: MacroFactorWorkout = { ...renamed, exercises: renamed.exercises.map((e, i) => (i === 0 ? { ...e, sets: [...e.sets, { reps: 4, weightKg: 100, rir: 0 }] } : e)) };
    expect(findSameWorkoutLog(extra, [storedLog()])).toBeDefined();
  });

  it('finds a log whose day is one day after the day of the file (day chosen yourself)', () => {
    expect(findSameWorkoutLog(renamed, [storedLog({ completedDate: '2026-10-15' })])).toBeDefined();
    expect(findSameWorkoutLog(renamed, [storedLog({ completedDate: '2026-10-13' })])).toBeDefined();
    expect(findSameWorkoutLog(renamed, [storedLog({ completedDate: '2026-10-17' })])).toBeUndefined();
  });

  it('leaves another training on the same day', () => {
    const other: MacroFactorWorkout = { ...renamed, exercises: [{ name: 'Bench Press', sets: [{ reps: 8, weightKg: 70 }, { reps: 8, weightKg: 70 }, { reps: 8, weightKg: 70 }], top: { reps: 8, weightKg: 70 } }], setCount: 3 };
    expect(findSameWorkoutLog(other, [storedLog()])).toBeUndefined();
    const { proposals } = planMacroFactor([other], { 'benen zwaar': 'tpl_lower_a' }, [], week, templates, [storedLog()]);
    expect(proposals.map((p) => p.kind)).toEqual(['new']);
  });

  it('disregards a log of another day or made by hand', () => {
    expect(findSameWorkoutLog(renamed, [storedLog({ completedDate: '2026-10-20' })])).toBeUndefined();
    expect(findSameWorkoutLog(renamed, [storedLog({ externalId: undefined, source: 'manual' })])).toBeUndefined();
  });

  it('does not use a log for two workouts', () => {
    const twin: MacroFactorWorkout = { ...renamed, name: 'Nog een', externalId: 'macrofactor:2026-10-14:nog een' };
    const { proposals } = planMacroFactor([renamed, twin], { ...MAPPING, 'nog een': 'tpl_lower_a' }, [], week, templates, [storedLog()]);
    expect(proposals.map((p) => p.kind)).toEqual(['new']);
  });

  it('does not rewrite the existing log', () => {
    const log = storedLog();
    const before = JSON.stringify(log);
    planMacroFactor([renamed], MAPPING, [], week, templates, [log]);
    expect(JSON.stringify(log)).toBe(before);
  });

  it('setOverlap counts with the biggest list', () => {
    expect(setOverlap(['a', 'b', 'c', 'd', 'e'], ['a', 'b', 'c', 'd'])).toBe(0.8);
    expect(setOverlap([], ['a'])).toBe(0);
  });
});

describe('a row that is not right is set apart', () => {
  it('a training in the future', () => {
    expect(doubtAbout({ ...original, date: '2027-05-01' }, '2026-10-22')).toMatch(/toekomst/);
    expect(doubtAbout(original, '2026-10-22')).toBeUndefined();
  });

  it('a duration of 1667 minutes', () => {
    expect(doubtAbout({ ...original, durationSec: 1667 * 60 }, '2026-10-22')).toMatch(/te lang/);
    expect(doubtAbout({ ...original, durationSec: 100 * 60 }, '2026-10-22')).toBeUndefined();
  });

  it('a set of 999 repeats or 9999 kg', () => {
    const odd = { ...original, exercises: [{ ...original.exercises[0], sets: [{ reps: 999, weightKg: 9999 }] }] };
    expect(doubtAbout(odd, '2026-10-22')).toMatch(/onwaarschijnlijk/);
  });

  it('planMacroFactor marks such a row with the reason', () => {
    const future = { ...original, date: '2027-05-01', start: '2027-05-01T12:00:00', externalId: 'macrofactor:2027-05-01:lower a' };
    const { proposals } = planMacroFactor([future, original], MAPPING, [], week, templates, [], true, [], '2026-10-22');
    const flagged = proposals.filter((p) => p.kind !== 'unmapped' && p.doubt);
    expect(flagged).toHaveLength(1);
    expect(flagged[0].workout.date).toBe('2027-05-01');
  });
});

describe('two workouts on one day, one already saved', () => {
  // The same sets twice on one day under two names; the first is in a log already.
  const second: MacroFactorWorkout = { ...original, name: 'Lower A herhaling', externalId: 'macrofactor:2026-10-14:lower a herhaling', start: '2026-10-14T07:00:00' };
  const mapping: NameMapping = { 'lower a': 'tpl_lower_a', 'lower a herhaling': 'tpl_lower_a' };

  it('the second does not choose the log of the first: it belongs to another workout in the same file', () => {
    const { proposals } = planMacroFactor([original, second], mapping, [], week, templates, [storedLog()]);
    const forSecond = proposals.filter((p) => p.workout.externalId === second.externalId);
    expect(forSecond.map((p) => p.kind)).toEqual(['new']);
    expect(proposals.filter((p) => p.kind !== 'unmapped' && 'log' in p && p.log?.id === 'log_mf').map((p) => p.workout.externalId)).not.toContain(second.externalId);
  });

  it('not even if the first already gave its figures to a log by hand', () => {
    const manual = storedLog({ id: 'log_hand', externalId: undefined, source: 'manual', manualMeasured: { strength: { workoutId: original.externalId } } as SessionLog['manualMeasured'] });
    const { proposals } = planMacroFactor([original, second], mapping, [], week, templates, [manual]);
    expect(proposals.filter((p) => p.workout.externalId === second.externalId).map((p) => p.kind)).toEqual(['new']);
  });

  it('without the first in the file it is the same workout (renamed)', () => {
    const { proposals, alreadyDone } = planMacroFactor([second], mapping, [], week, templates, [storedLog()]);
    expect(proposals.filter((p) => p.kind === 'new')).toHaveLength(0);
    expect(alreadyDone + proposals.filter((p) => p.kind === 'enrich').length).toBe(1);
  });
});
