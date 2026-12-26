import { afterEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { Program } from '../../models/program';
import { addDays } from '../../utils/dates';
import type { RunLog } from '../running/backToRunning';
import { hikeMeasure, loggedHikeLimit } from './loggedHikes';
import { layoutPhases } from './programLayout';
import { progressionTarget } from './programProgression';
import { recentSessionMaxima, resolveEffectiveFullDuration, setKindAmounts, setRecentSessionMaxima } from './substitutions';

// A made-up plan of sixteen weeks toward a trek, read in the week of its first weekend of two hiking days.
const START = '2027-01-04';
const { program: base, templates } = buildDefaultProgramData();
const template = (id: string) => templates.find((t) => t.id === id)!;
const [day1, day2] = [template('tpl_hike_day_one'), template('tpl_mountain_hike')];
const written: Program = { ...base, startDate: START, phases: layoutPhases(START, addDays(START, 110), START) };
const agreed: Program = { ...written, weekendStep: { from: START, longest: 0 } };
const sundays = Array.from({ length: 16 }, (_, w) => addDays(START, w * 7 + 6)).filter((d) => progressionTarget(day2, written, d)?.step.phaseId === 'phase_4');
const [sunday] = sundays;
const hike = (daysAgo: number, durationMinutes: number, templateId = day2.id): RunLog => ({ templateId, completedDate: addDays(sunday, -daysAgo), durationMinutes, type: 'hiking', sport: 'hiking' });
const on = (program: Program, logs: RunLog[], date = sunday, t = day2) => {
  setRecentSessionMaxima(recentSessionMaxima(logs, addDays(sunday, -2)));
  return resolveEffectiveFullDuration(t, date, program);
};
const planned = (date = sunday, t = day2) => progressionTarget(t, agreed, date)!.minutes;

afterEach(() => {
  setRecentSessionMaxima({ asOf: '1970-01-01', minutesByTemplate: {} });
  setKindAmounts(undefined);
});

describe('a weekend of two hiking days', () => {
  it('grows from the hike you really did', () => {
    expect(planned()).toBeGreaterThan(155);
    expect(on(agreed, [hike(14, 130)])).toBe(155);
    // A free walk counts too, whatever training it belongs to.
    expect(on(agreed, [hike(14, 130, 'free_hike')])).toBe(155);
  });

  it('stays as planned for whoever did the plan, and without a hike in the log', () => {
    expect(on(agreed, [hike(7, planned())])).toBe(planned());
    expect(on(agreed, [])).toBe(planned());
  });

  it('gives the Saturday its share', () => {
    const saturday = addDays(sunday, -1);
    const asked = on(agreed, [hike(14, 130)], saturday, day1);
    expect(asked).toBeLessThan(planned(saturday, day1));
    expect(asked).toBeLessThanOrEqual((155 * planned(saturday, day1)) / planned());
  });

  it('gives no step after a month without a hike, and never less than the first hike', () => {
    expect(on(agreed, [hike(40, 150)])).toBe(150);
    expect(on(agreed, [hike(90, 300)])).toBe(120);
  });

  it('does not count a stroll', () => {
    expect(on(agreed, [hike(5, 30)])).toBe(planned());
    expect(on(agreed, [hike(5, 30), hike(14, 130)])).toBe(155);
  });

  it('keeps a light week light', () => {
    const light = sundays.map((d) => [d, progressionTarget(day2, agreed, d)!] as const).find(([, t]) => t.weekend!.light)!;
    const before = addDays(light[0], -7);
    setRecentSessionMaxima(recentSessionMaxima([{ ...hike(0, 160), completedDate: before }], addDays(light[0], -2)));
    const asked = resolveEffectiveFullDuration(day2, light[0], agreed);
    expect(asked).toBeLessThan(120);
    expect(asked).toBe(Math.floor((light[1].minutes * 160) / light[1].weekend!.heavy / 5) * 5);
  });

  it('leaves your own "Meer" as far as the hikes in your log reach', () => {
    setKindAmounts({ long: 'more' });
    const more = on(agreed, []);
    expect(more).toBeGreaterThan(planned());
    expect(on(agreed, [hike(7, 250)])).toBe(more);
    expect(on(agreed, [hike(14, 130)])).toBe(155);
  });

  it('leaves a plan without the smaller weekends alone until you agree to them', () => {
    expect(on(written, [hike(14, 130)])).toBe(progressionTarget(day2, written, sunday)!.minutes);
  });
});

describe('the measure of your hikes', () => {
  it('reads hikes only, up to that day', () => {
    const run: RunLog = { templateId: 'tpl_easy_run', completedDate: sunday, durationMinutes: 300, type: 'cardio', sport: 'running' };
    expect(hikeMeasure([run, hike(-1, 200)], sunday)).toBeUndefined();
    expect(hikeMeasure([run, hike(3, 100), hike(40, 160), hike(70, 400), hike(2, 60)], sunday)).toEqual({ month: 100, longest: 160 });
    expect(loggedHikeLimit(240, { heavy: 240, light: false, saturday: false }, undefined)).toBe(Infinity);
  });
});
