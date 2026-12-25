import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, SessionTemplatesRepo, TrainingGoalsRepo, syncProgramHorizon, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonPlan } from './horizonPlan';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays } from '../../utils/dates';

// Archiving a trek beside a race leaves a plan that rolls, while its rows run on to the race. The proposal must show
// what those weeks become: a hike in them may not turn into a run weeks later on its own. Made-up profiles.

const TODAY = '2026-12-22';
const TREK = '2027-06-12';

async function open(day: string, times = 2): Promise<void> {
  vi.setSystemTime(new Date(`${day}T08:00:00`));
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
}
const accept = async (plan: HorizonPlan) => expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status);
const kinds = async () => new Map((await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped').map((s) => [s.id, `${s.scheduledDate} ${s.templateId}`]));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test-i656' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe.each([[-28], [5], [42]])('a trek is archived with a race %i days from it', (gap) => {
  it('what the proposal shows is what stays when the plan rolls on', async () => {
    const templates = await SessionTemplatesRepo.getAll();
    const at = `${TODAY}T08:00:00.000Z`;
    const trek = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: TREK, beginner: false }, templates, TODAY, at);
    const race = buildFirstPlan({ ...defaultAnswers('race'), goalDate: addDays(TREK, gap), beginner: false }, templates, TODAY, at);
    await accept(await computeHorizonPlan({
      title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', program: trek.program, settings: trek.settings, goals: trek.goals,
      firstPlan: { milestones: trek.milestones, strategy: trek.strategy, allowedDays: trek.allowedDays, restDay: trek.settings.restDay },
    }));
    await accept(await computeHorizonPlan({
      title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created',
      goals: race.goals.map((g) => ({ ...g, priority: 'voortop' as const, priorityChosen: true as const, planRole: 'secondary' as const })),
    }));
    await open('2027-01-12');
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.targetDate === TREK)!;
    await accept(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_removed', goals: [{ ...goal, status: 'archived', targetDate: undefined }] }));
    const shown = await kinds();
    for (const day of ['2027-01-12', '2027-01-25', '2027-02-22']) {
      await open(day);
      const now = await kinds();
      expect([...shown].filter(([id, was]) => now.get(id) !== was).map(([id, was]) => `${was} -> ${now.get(id)}`)).toEqual([]);
    }
  }, 60_000);
});
