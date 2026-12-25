import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { chooseExtraSession } from '../../engine/history/extraRun';
import { addDays } from '../../utils/dates';

// With a running goal there is no mountain hike, no hiking day and no pack walk, and the long run stays the session
// of Sunday, also in the weeks before the race. With a trek the mountain hike stays. Made-up profiles.

const TODAY = '2026-12-01';
const HIKES = /tpl_mountain_hike|tpl_hike_day_one|tpl_ruck_walk/;

async function firstPlan(answers: StartAnswers): Promise<void> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const input: HorizonChangeInput = {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created',
    program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  };
  expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
  await syncProgramHorizon();
  await syncProgramHorizon();
}

async function planned(): Promise<{ date: string; id: string }[]> {
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.status !== 'skipped')
    .map((s) => ({ date: s.scheduledDate, id: s.templateId }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

describe('a running goal keeps its long endurance run', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i244' });
  });
  afterEach(() => vi.useRealTimers());

  for (const [race, goalDate] of [['5k', '2027-02-14'], ['10k', '2027-02-14'], ['half', '2027-02-28']] as const) {
    it(`${race}: no mountain trek, every Sunday before the race a long endurance run`, async () => {
      await firstPlan({ ...defaultAnswers('race'), race, goalDate, daysPerWeek: 4 });
      const rows = await planned();
      expect(rows.filter((r) => HIKES.test(r.id))).toEqual([]);
      // The long run stands on every Sunday up to the race; the day of the race holds the race itself.
      const sundays = rows.filter((r) => r.date < goalDate && new Date(`${r.date}T12:00:00`).getDay() === 0);
      expect(sundays.length).toBeGreaterThan(8);
      expect(sundays.every((r) => r.id === 'tpl_long_run')).toBe(true);
      // In the last three weeks before the race only running and strength, and nothing for the mountain.
      const last = rows.filter((r) => r.date >= addDays(goalDate, -21) && r.date < goalDate);
      expect(last.some((r) => r.id === 'tpl_long_run')).toBe(true);
      expect(last.filter((r) => HIKES.test(r.id))).toEqual([]);
    });
  }

  it('a multi-day trek keeps the mountain trek from Bergcapaciteit on', async () => {
    await firstPlan({ ...defaultAnswers('trek'), goalDate: '2027-07-25' });
    expect((await planned()).some((r) => r.id === 'tpl_mountain_hike')).toBe(true);
  });

  it('with a running goal the extra training is never a backpack walk', () => {
    const gap = { dimension: 'endurance_duration' as const, goalName: '10 kilometer', score: 3 };
    const base = { phaseId: 'phase_3', wave: 1, inRaceBlock: false, afterRace: false, gaps: [gap] };
    expect(chooseExtraSession({ ...base, mountain: false }).templateId).toBe('tpl_strides_run');
    expect(chooseExtraSession({ ...base, mountain: true }).templateId).toBe('tpl_ruck_walk');
  });
});
