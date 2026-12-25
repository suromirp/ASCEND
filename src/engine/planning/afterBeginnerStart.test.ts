import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { layoutWaves, PHASE_WAVE, PHASE_WAVE_START } from './programLayout';
import { progressionTarget } from './programProgression';
import { recentSessionMaxima, resolveEffectiveFullDuration, setRecentSessionMaxima, setStartBuild, withDurationScope } from './substitutions';
import { durationScopeFor } from '../history/durationScope';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { BEGINNER_LADDER } from '../../data/beginnerLadder';
import type { Program } from '../../models/program';
import { addDays, resolveProgramWeek } from '../../utils/dates';

// After the beginner's start the first easy and long run may grow at most 10% above the longest walking and jogging
// that was really done. Made-up program: four easy weeks and then waves.
const { templates } = buildDefaultProgramData();
const longRun = templates.find((t) => t.id === 'tpl_long_run')!;
const easyRun = templates.find((t) => t.id === 'tpl_easy_run')!;
const START = '2026-10-26';
const program: Program = {
  id: 'p', name: 'P', startDate: START,
  phases: layoutWaves(START, START, 12, START, 4),
  direction: { id: 'improve', factors: [1.6, 1.6, 1.6, 1] },
};
const day = (week: number, weekday: number) => addDays(START, (week - 1) * 7 + weekday - 1);
const sunday = (week: number) => day(week, 7);
const thursday = (week: number) => day(week, 4);
const longs = BEGINNER_LADDER.map((w) => w.longMinutes.value);
const shorts = BEGINNER_LADDER.map((w) => w.shortMinutes.value);
// As the app does on the Monday of week 5: the logs of the last 30 days.
const asOf = day(5, 1);
const logged = (minutes: (number | null)[], templateId: string, weekday: number) =>
  minutes.flatMap((m, i) => (m === null ? [] : [{ templateId, completedDate: day(i + 1, weekday), durationMinutes: m }]));
const step = (from: number) => Math.round((from * 1.1) / 5) * 5;

// The register as the app sets it for a very light start.
beforeEach(() => setStartBuild('licht'));
afterEach(() => {
  setRecentSessionMaxima({ asOf: '', minutesByTemplate: {} });
  setStartBuild('gewoon');
});

describe('the brake after the beginner start', () => {
  it('the programme: four weeks of start, week 5 is the first wave, and the plan itself asks much more there', () => {
    expect(resolveProgramWeek(program, sunday(4))?.phase.id).toBe(PHASE_WAVE_START);
    expect(resolveProgramWeek(program, sunday(5))?.phase.id).toBe(PHASE_WAVE);
    expect(progressionTarget(longRun, program, sunday(5))!.minutes).toBeGreaterThan(step(longs[3]));
  });

  // Whoever did not log the start or skipped it does not jump to the full plan.
  it('without logs: the plan of the last start week is the measure, and after that a step every week', () => {
    // With the very light build the start plans 20 and 30 minutes.
    const sundays = [5, 6, 7, 8].map((w) => resolveEffectiveFullDuration(longRun, sunday(w), program));
    expect(sundays).toEqual([35, 40, 45, 50]);
    expect([5, 6, 7].map((w) => resolveEffectiveFullDuration(easyRun, thursday(w), program))).toEqual([25, 30, 35]);
    // Never more than the plan itself, and in the end exactly the plan.
    for (let w = 5; w <= 16; w++) expect(resolveEffectiveFullDuration(longRun, sunday(w), program)).toBeLessThanOrEqual(progressionTarget(longRun, program, sunday(w))!.minutes);
    expect(resolveEffectiveFullDuration(longRun, sunday(16), program)).toBe(progressionTarget(longRun, program, sunday(16))!.minutes);
    // Nothing changes in the start itself or before it.
    expect(resolveEffectiveFullDuration(longRun, sunday(4), program)).toBe(progressionTarget(longRun, program, sunday(4))!.minutes);
  });

  it('without logs on Gewoon: the own long endurance run of the last start week is the measure', () => {
    const last = progressionTarget(longRun, program, sunday(4))!.minutes;
    expect(withDurationScope({ startBuild: 'gewoon' }, () => resolveEffectiveFullDuration(longRun, sunday(5), program))).toBe(step(last));
  });

  it('a plan without a beginner start does not touch the measure without logs', () => {
    const plain: Program = { ...program, phases: layoutWaves(START, START, 12, START, 0) };
    expect(resolveEffectiveFullDuration(longRun, sunday(5), plain)).toBe(progressionTarget(longRun, plain, sunday(5))!.minutes);
  });

  it('who was at 45 minutes in week 4 runs at most 50 in week 5', () => {
    setRecentSessionMaxima(recentSessionMaxima(logged(longs, 'tpl_walk_jog_long', 7), asOf));
    expect(resolveEffectiveFullDuration(longRun, sunday(5), program)).toBe(step(45));
    expect(step(45)).toBe(50);
  });

  it('a week skipped: grow from what you really did', () => {
    setRecentSessionMaxima(recentSessionMaxima(logged([30, 35, 40, null], 'tpl_walk_jog_long', 7), asOf));
    expect(resolveEffectiveFullDuration(longRun, sunday(5), program)).toBe(step(40));
  });

  it('a shorter last week: the longest counts, not the last', () => {
    setRecentSessionMaxima(recentSessionMaxima(logged([30, 35, 40, 30], 'tpl_walk_jog_long', 7), asOf));
    expect(resolveEffectiveFullDuration(longRun, sunday(5), program)).toBe(step(40));
  });

  it('the easy run measures against the short walking and jogging', () => {
    setRecentSessionMaxima(recentSessionMaxima(logged(shorts, 'tpl_walk_jog', 4), asOf));
    expect(resolveEffectiveFullDuration(easyRun, thursday(5), program)).toBe(step(shorts[3]));
  });

  it('an own longer long endurance run is the measure, also next to the start', () => {
    const logs = [...logged(longs, 'tpl_walk_jog_long', 7), { templateId: 'tpl_long_run', completedDate: day(3, 3), durationMinutes: 80 }];
    setRecentSessionMaxima(recentSessionMaxima(logs, asOf));
    expect(resolveEffectiveFullDuration(longRun, sunday(5), program)).toBe(step(80));
  });

  // A case where the floor of the first step makes the difference: with that floor it would be 50.
  it('next to the start the floor of Wennen does not count: an own run of 35 becomes at most 40, not 50', () => {
    const floor = progressionTarget(longRun, program, sunday(5))!.phaseSteps.find((s) => s.weekInPhase === 1)!.targetMinutes;
    expect(floor).toBe(50);
    setRecentSessionMaxima(recentSessionMaxima([...logged([30, 30, 30, 30], 'tpl_walk_jog_long', 7), { templateId: 'tpl_long_run', completedDate: day(4, 3), durationMinutes: 35 }], asOf));
    expect(resolveEffectiveFullDuration(longRun, sunday(5), program)).toBe(40);
    // In a plan without a start the same run of 35 does keep the floor of its first step.
    const plain: Program = { ...program, phases: layoutWaves(START, START, 12, START, 0) };
    setRecentSessionMaxima(recentSessionMaxima([{ templateId: 'tpl_long_run', completedDate: day(4, 3), durationMinutes: 35 }], asOf));
    expect(resolveEffectiveFullDuration(longRun, sunday(5), plain)).toBe(floor);
  });

  // The start was not logged, and week 5 was done as asked.
  it('start without logs, first own run in week 5: the week after one step, not the floor', () => {
    const week5 = [{ templateId: 'tpl_long_run', completedDate: sunday(5), durationMinutes: 35 }, { templateId: 'tpl_easy_run', completedDate: thursday(5), durationMinutes: 25 }];
    setRecentSessionMaxima(recentSessionMaxima(week5, day(6, 1)));
    expect(resolveEffectiveFullDuration(longRun, sunday(6), program)).toBe(40);
    expect(resolveEffectiveFullDuration(easyRun, thursday(6), program)).toBe(30);
    // The week after, with the run of week 6 added: one step again.
    setRecentSessionMaxima(recentSessionMaxima([...week5, { templateId: 'tpl_long_run', completedDate: sunday(6), durationMinutes: 40 }], day(7, 1)));
    expect(resolveEffectiveFullDuration(longRun, sunday(7), program)).toBe(45);
  });

  it('the build comes from the setting: without a field Gewoon, Heel licht only if chosen', () => {
    expect(durationScopeFor({}, [], [], program, START).startBuild).toBe('gewoon');
    expect(durationScopeFor({ beginnerBuild: 'licht' }, [], [], program, START).startBuild).toBe('licht');
    expect(durationScopeFor({ beginnerBuild: 'zwaar' }, [], [], program, START).startBuild).toBe('gewoon');
  });

  it('the measure of the plan applies only to the two runs, also on Gewoon', () => {
    // In week 5 the hill run asks more than one step above its own length in the last week of the start, so a
    // measure would touch it.
    const hills = templates.find((t) => t.id === 'tpl_hill_intervals')!;
    expect(progressionTarget(hills, program, day(5, 6))!.minutes).toBeGreaterThan(step(progressionTarget(hills, program, day(4, 6))!.minutes));
    for (const build of ['licht', 'gewoon'] as const) {
      expect(withDurationScope({ startBuild: build }, () => resolveEffectiveFullDuration(hills, day(5, 6), program))).toBe(progressionTarget(hills, program, day(5, 6))!.minutes);
    }
  });

  it('a proposal puts the build back afterwards', () => {
    setStartBuild('licht');
    withDurationScope({ startBuild: 'gewoon' }, () => undefined);
    expect(resolveEffectiveFullDuration(longRun, sunday(5), program)).toBe(35);
  });

  // The 5 extra minutes only count after the start, and the 30 days count per day.
  it('outside the start the brake stays 110%, also for a short run', () => {
    const low = { ...easyRun, id: 'tpl_kort_test', weeklyProgression: [1, 2, 3, 4].map((w) => ({ weekInPhase: w, targetMinutes: 10 * w + 30 })) };
    low.weeklyProgression[0] = { weekInPhase: 1, targetMinutes: 10 };
    setRecentSessionMaxima(recentSessionMaxima([{ templateId: low.id, completedDate: day(4, 3), durationMinutes: 15 }], asOf));
    expect(resolveEffectiveFullDuration(low, thursday(5), { ...program, phases: layoutWaves(START, START, 12, START, 0) })).toBe(15);
  });

  it('walking and jogging counts for 30 days, not a day longer', () => {
    expect(recentSessionMaxima([{ templateId: 'tpl_walk_jog_long', completedDate: addDays(asOf, -30), durationMinutes: 45 }], asOf).fromStart).toEqual({ tpl_long_run: 45 });
    expect(recentSessionMaxima([{ templateId: 'tpl_walk_jog_long', completedDate: addDays(asOf, -31), durationMinutes: 45 }], asOf).fromStart).toBeUndefined();
  });

  it('after the start a short session always grows, even of 20 minutes (110% of 20 rounded is 20 again)', () => {
    setRecentSessionMaxima(recentSessionMaxima(logged([20, 20, 20, 20], 'tpl_walk_jog', 4), asOf));
    expect(resolveEffectiveFullDuration(easyRun, thursday(5), program)).toBe(25);
    // From 25 minutes on this is the same step as 110% rounded to 5.
    for (const m of [25, 30, 35, 40, 45]) expect(Math.max(step(m), m + 5), `${m}`).toBe(step(m));
  });

  it('the week after: grow from your first own run, not back to the floor of Wennen', () => {
    const logs = [...logged(longs, 'tpl_walk_jog_long', 7), { templateId: 'tpl_long_run', completedDate: sunday(5), durationMinutes: 50 }];
    setRecentSessionMaxima(recentSessionMaxima(logs, day(6, 1)));
    expect(resolveEffectiveFullDuration(longRun, sunday(6), program)).toBe(step(50));
    // The same with a short start: from 35 to 40 and not to 50.
    setRecentSessionMaxima(recentSessionMaxima([...logged([30, 30, 30, 30], 'tpl_walk_jog_long', 7), { templateId: 'tpl_long_run', completedDate: sunday(5), durationMinutes: 35 }], day(6, 1)));
    expect(resolveEffectiveFullDuration(longRun, sunday(6), program)).toBe(40);
  });

  it('walking and jogging does not count for another training', () => {
    const max = recentSessionMaxima(logged(longs, 'tpl_walk_jog_long', 7), asOf);
    expect(max.fromStart).toEqual({ tpl_long_run: 45 });
    expect(max.minutesByTemplate.tpl_long_run).toBeUndefined();
    expect(recentSessionMaxima([{ templateId: 'tpl_long_run', completedDate: day(4, 7), durationMinutes: 60 }], asOf).fromStart).toBeUndefined();
  });
});
