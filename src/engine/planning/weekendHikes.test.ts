import { describe, expect, it } from 'vitest';
import type { Program } from '../../models/program';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { addDays, mondayOfWeek, formatDateNL } from '../../utils/dates';
import { layoutPhases } from './programLayout';
import { progressionTarget } from './programProgression';
import { readWeekendStep } from './weekendHikes';
import { weekendStepLines, withWeekendStep } from './weekendStepOffer';
import type { TrainingGoal } from '../../models/goals';

const START = '2027-01-04';
const { program: base, templates } = buildDefaultProgramData();
const template = (id: string) => templates.find((t) => t.id === id)!;

function plan(weeks: number, longest?: number): Program {
  const trek = addDays(START, 7 * weeks - 2);
  return { ...base, startDate: START, phases: layoutPhases(START, trek, START), ...(longest === undefined ? {} : { weekendStep: { from: START, longest } }) };
}
const weekends = (p: Program, weeks: number) => Array.from({ length: weeks }, (_, w) => {
  const monday = addDays(mondayOfWeek(START), 7 * w);
  return [progressionTarget(template('tpl_hike_day_one'), p, addDays(monday, 5)), progressionTarget(template('tpl_mountain_hike'), p, addDays(monday, 6))];
}).filter(([saturday]) => saturday?.step.phaseId === 'phase_4');

describe('the weekends of two hiking days', () => {
  for (const weeks of [4, 9, 12, 16, 20, 25, 30]) {
    it(`grow in small steps with a trek in ${weeks} weeks`, () => {
      const small = weekends(plan(weeks, 0), weeks);
      const written = weekends(plan(weeks), weeks);
      expect(small.length).toBe(written.length);
      expect(small.length).toBeGreaterThan(0);
      let longest = 0;
      small.forEach(([saturday, sunday], i) => {
        expect(sunday!.minutes).toBeLessThanOrEqual(written[i][1]!.minutes);
        expect(saturday!.minutes).toBeLessThanOrEqual(written[i][0]!.minutes);
        expect(saturday!.minutes).toBeLessThanOrEqual(sunday!.minutes / 2);
        expect(sunday!.step.elevationGainM!).toBeLessThanOrEqual((sunday!.minutes * 10) / 3);
        if (longest > 0) expect(sunday!.minutes).toBeLessThanOrEqual(longest * 1.2 + 3);
        longest = Math.max(longest, sunday!.minutes);
      });
      // The first Sunday of the written plan is four hours.
      expect(small[0][1]!.minutes).toBeLessThan(240);
    });
  }

  it('start from a long hike in your log', () => {
    expect(weekends(plan(4, 210), 4)[0][1]!.minutes).toBe(240);
    // A short walk in the log never asks less than no log at all.
    for (const walk of [0, 20, 30, 90]) expect(weekends(plan(4, walk), 4)[0].map((t) => t!.minutes)).toEqual([60, 120]);
  });

  it('leave a plan without the mark as it was, and a damaged mark counts as none', () => {
    expect(weekends(plan(12), 12)[0].map((t) => t!.minutes)).toEqual([150, 240]);
    for (const weekendStep of ['x', { from: 1, longest: 2 }, { from: START, longest: -1 }, null]) expect(readWeekendStep({ weekendStep } as never)).toBeUndefined();
  });

  it('come as an offer that names the first weekend, once', () => {
    const goal = { id: 'g', name: 'Tocht', kind: 'trek_tent', status: 'active', targetDate: addDays(START, 82), requirements: [], createdAt: START, updatedAt: START } as unknown as TrainingGoal;
    const rows = (templateId: string, day: number, from = 0) => Array.from({ length: 12 - from }, (_, w) => ({ id: `${templateId}-${w}`, templateId, scheduledDate: addDays(START, (from + w) * 7 + day), status: 'planned' }) as unknown as PlannedSession);
    const facts = { settings: {}, goals: [goal], logs: [], templates, program: plan(12), today: START, withNow: true, planned: [...rows('tpl_hike_day_one', 5, 5), ...rows('tpl_mountain_hike', 6)] };
    const next = withWeekendStep(facts);
    expect(weekendStepLines(facts, next)).toEqual([`Het weekend van ${formatDateNL(addDays(START, 6 * 7 + 5))}: eerst 85 en dan 175 minuten wandelen. In dat weekend staat nu 150 en 240 minuten. Daarna worden je lange tochten stap voor stap langer.`]);
    // Without room for a Saturday it names the long hike alone.
    expect(weekendStepLines({ ...facts, planned: rows('tpl_mountain_hike', 6) }, next)).toEqual([`Je lange tocht van ${formatDateNL(addDays(START, 6 * 7 + 6))}: 175 minuten. Voor die tocht staat nu 240 minuten. Daarna worden je lange tochten stap voor stap langer.`]);
    expect(weekendStepLines({ ...facts, planned: [] }, next)).toEqual([]);
    expect(weekendStepLines({ ...facts, withNow: false }, next)[0]).not.toContain('staat nu');
    // At the end nothing grows any more.
    expect(weekendStepLines({ ...facts, today: addDays(START, 10 * 7) }, next)).toEqual([]);
    expect(withWeekendStep({ ...facts, program: next })).toBeUndefined();
    expect(withWeekendStep({ ...facts, goals: [] })).toBeUndefined();
    expect(withWeekendStep({ ...facts, declined: (id) => id === 'weekend-step:g' })).toBeUndefined();
    expect(weekendStepLines({ ...facts, settings: { longSundaySession: 'run' } }, next)).toEqual([]);
  });
});
