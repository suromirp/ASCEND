import { describe, expect, it } from 'vitest';
import { buildTemplates } from '../../data/defaultProgram';
import { answeredLongest, answeredRun, LONG_RUN_WAVE, ownRunFor, readOwnRun, shortStartFor } from './ownRunStart';
import type { Program } from '../../models/program';
import type { TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';

const FROM = '2026-12-21';

describe('your longest run at the start', () => {
  it('counts only for shorter and longer than the ordinary plan', () => {
    expect(ownRunFor('short', FROM)).toEqual({ from: FROM, longest: 30 });
    expect(ownRunFor('long', FROM)).toEqual({ from: FROM, longest: 90 });
    for (const answer of ['none', 'hour', undefined] as const) expect(ownRunFor(answer, FROM)).toBeUndefined();
  });

  it('stands beside the logs for thirty days, and only for the long run', () => {
    const program = { startDate: FROM, ownRun: { from: FROM, longest: 90 } };
    expect(answeredLongest(program, 'tpl_long_run', '2026-12-22')).toBe(90);
    expect(answeredLongest(program, 'tpl_long_run', '2027-01-20')).toBe(90);
    expect(answeredLongest(program, 'tpl_long_run', '2027-01-21')).toBe(0);
    expect(answeredLongest(program, 'tpl_easy_run', '2026-12-22')).toBe(0);
  });

  it('an hour counts for the limit over all running, for thirty days', () => {
    const program = { startDate: FROM, hourRunFrom: FROM };
    expect(answeredRun(program, '2026-12-22')).toBe(60);
    expect(answeredRun(program, '2027-01-21')).toBe(0);
    expect(answeredLongest(program, 'tpl_long_run', '2026-12-22')).toBe(0);
    expect(answeredRun({ startDate: FROM, ownRun: { from: FROM, longest: 90 } }, '2026-12-22')).toBe(90);
    expect(answeredRun({ startDate: FROM, hourRunFrom: 7 } as never, '2026-12-22')).toBe(0);
  });

  it('ends when the program starts again more than thirty days later', () => {
    const ownRun = { from: FROM, longest: 90 };
    expect(readOwnRun({ startDate: FROM, ownRun })).toEqual(ownRun);
    expect(readOwnRun({ startDate: '2026-12-28', ownRun })).toEqual(ownRun);
    expect(readOwnRun({ startDate: '2027-12-20', ownRun })).toBeUndefined();
  });

  it('a new race without a run in the log starts short, once, and not for a beginner', () => {
    const today = '2027-02-10';
    const race = { id: 'g', name: 'Wedstrijd', status: 'active', targetDate: '2027-06-05', createdAt: '', updatedAt: '', requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }], details: { distanceKm: 10 } } as unknown as TrainingGoal;
    const program = { startDate: '2026-11-02' } as Program;
    const facts = { program, logs: [] as SessionLog[], today, ladder: false };
    expect(shortStartFor(race, facts)).toEqual({ from: '2027-02-08', longest: 45 });
    expect(shortStartFor(race, { ...facts, ladder: true })).toBeUndefined();
    expect(shortStartFor({ ...race, targetDate: undefined } as unknown as TrainingGoal, facts)).toBeUndefined();
    expect(shortStartFor(race, { ...facts, program: { ...program, ownRun: { from: '2027-01-25', longest: 30 } } })).toBeUndefined();
    expect(shortStartFor(race, { ...facts, program: { ...program, hourRunFrom: '2027-01-25' } })).toBeUndefined();
    // A run of longer ago is the measure itself, also when that asks for less than 45 minutes.
    const old = { id: 'l', templateId: 'tpl_long_run', type: 'cardio', completedDate: '2026-12-20', durationMinutes: 40 } as SessionLog;
    expect(shortStartFor(race, { ...facts, logs: [old] })).toBeUndefined();
  });

  it('drops anything a back-up damaged', () => {
    for (const ownRun of [null, 90, 'x', {}, { from: 'gisteren', longest: 90 }, { from: '2026-13-45', longest: 90 }, { from: FROM, longest: 9000 }, { from: FROM, longest: Number.NaN }]) expect(readOwnRun({ startDate: FROM, ownRun } as never)).toBeUndefined();
  });

  it('knows the wave of the long run in the plan', () => {
    const long = buildTemplates().find((t) => t.id === 'tpl_long_run')!;
    const minutes = long.weeklyProgression!.slice(0, 4).map((s) => s.targetMinutes);
    expect({ heaviest: Math.max(...minutes), light: minutes[3] }).toEqual(LONG_RUN_WAVE);
  });
});
