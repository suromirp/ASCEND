import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo } from './database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../engine/firstPlan';
import { chooseExtraSession } from '../engine/extraRun';
import { addDays } from '../utils/dates';

// I-244 (testrapporten 1 december): bij een loopdoel zette Bergcapaciteit een Bergtocht van 90 tot 165 minuten met
// rugzak in de laatste weken voor de race en viel de lange duurloop weg. Invariant: bij een loopdoel geen bergtocht,
// geen wandeldag en geen rugzakwandeling; de lange duurloop blijft de zondagsessie, ook in de weken voor de race.
// Bij een tocht blijft de bergtocht. Nagemaakte profielen.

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

describe('I-244: een loopdoel houdt zijn lange duurloop', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i244' });
  });
  afterEach(() => vi.useRealTimers());

  for (const [race, goalDate] of [['5k', '2027-02-14'], ['10k', '2027-02-14'], ['half', '2027-02-28']] as const) {
    it(`${race}: geen bergtocht, elke zondag voor de race een lange duurloop`, async () => {
      await firstPlan({ ...defaultAnswers('race'), race, goalDate, daysPerWeek: 4 });
      const rows = await planned();
      expect(rows.filter((r) => HIKES.test(r.id))).toEqual([]);
      // Elke zondag van de eerste week tot de race: de lange duurloop staat er (de racedag zelf is de wedstrijd).
      const sundays = rows.filter((r) => r.date < goalDate && new Date(`${r.date}T12:00:00`).getDay() === 0);
      expect(sundays.length).toBeGreaterThan(8);
      expect(sundays.every((r) => r.id === 'tpl_long_run')).toBe(true);
      // De laatste drie weken voor de race: alleen lopen en kracht, niets van de berg.
      const last = rows.filter((r) => r.date >= addDays(goalDate, -21) && r.date < goalDate);
      expect(last.some((r) => r.id === 'tpl_long_run')).toBe(true);
      expect(last.filter((r) => HIKES.test(r.id))).toEqual([]);
    });
  }

  it('een meerdaagse tocht houdt de bergtocht vanaf Bergcapaciteit', async () => {
    await firstPlan({ ...defaultAnswers('trek'), goalDate: '2027-07-25' });
    expect((await planned()).some((r) => r.id === 'tpl_mountain_hike')).toBe(true);
  });

  it('de extra training is bij een loopdoel nooit een rugzakwandeling', () => {
    const gap = { dimension: 'endurance_duration' as const, goalName: '10 kilometer', score: 3 };
    const base = { phaseId: 'phase_3', wave: 1, inRaceBlock: false, afterRace: false, gaps: [gap] };
    expect(chooseExtraSession({ ...base, mountain: false }).templateId).toBe('tpl_strides_run');
    expect(chooseExtraSession({ ...base, mountain: true }).templateId).toBe('tpl_ruck_walk');
  });
});
