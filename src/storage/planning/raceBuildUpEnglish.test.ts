import { afterEach, expect, it, vi } from 'vitest';
import { loadInEnglish } from '../../test/english';
import type { TrainingGoal } from '../../models/goals';
import type { HorizonChangeInput } from './horizonPlan';

// The lines of a proposal are Dutch in the English app too, so one proposal never holds two languages. Made-up profile.

const TODAY = '2027-01-04';

afterEach(() => vi.useRealTimers());

it('names the build-up of two races in Dutch, like the rest of the proposal', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  const app = await loadInEnglish(async () => ({
    ...(await import('../core/database')), ...(await import('../core/bootMigrations')), ...(await import('./horizonPlan')),
    ...(await import('../../engine/planning/firstPlan')), ...(await import('../../state/planningSync')), ...(await import('../../text/language')),
    ...(await import('../../engine/running/raceBlock')), ...(await import('../../engine/running/raceLeadInOffer')),
  }));
  await app.wipeAllData();
  await app.runBootMigrations({ build: 'test' });
  await app.primePlanningRegisters();
  const setup = app.buildFirstPlan({ ...app.defaultAnswers('race'), race: 'half', goalDate: '2027-04-25', daysPerWeek: 4, beginner: false, running: 'long' }, await app.SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const base = { title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created' as const };
  const first = await app.computeHorizonPlan({
    ...base, program: setup.program, goals: setup.goals, settings: setup.settings,
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  } as HorizonChangeInput);
  await app.applyHorizonPlanNow(first, { prime: app.primePlanningRegisters });
  const ten = {
    id: 'ten', name: 'Tien', kind: 'run_race', status: 'active', targetDate: '2027-03-28', createdAt: TODAY, updatedAt: TODAY,
    requirements: [{ id: 'ten-r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' },
      { id: 'ten-t', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 50, unit: 'min' }, discipline: 'running' }],
  } as TrainingGoal;
  const { notes } = await app.computeHorizonPlan({ ...base, goals: [ten] });
  expect(app.language()).toBe('en');
  expect(notes).toContain('Testlopen staan niet meer vlak na elkaar of rond een andere wedstrijd.');

  // The shared question about the preparation and the build-up.
  await app.TrainingGoalsRepo.put(ten);
  await app.SettingsRepo.set({ raceBuildUp: undefined });
  await app.primePlanningRegisters();
  await app.syncProgramHorizon();
  const [leadIn] = app.raceLeadInAdvice({
    blocks: app.raceBlocks(await app.TrainingGoalsRepo.getAll(), undefined, undefined, TODAY), today: TODAY, mode: 'drempel', register: undefined,
    planned: await app.PlannedSessionsRepo.getAll(), templates: await app.SessionTemplatesRepo.getAll(),
  });
  const both = app.withRaceBuildUp(leadIn, 2);
  const shared = await app.computeHorizonPlan({ ...base, trigger: 'availability_changed', ...app.raceAdviceChange(both, both.raceLeadIn!) });
  expect(shared.notes.length).toBeGreaterThan(3);
  expect([both.title, both.effect, both.why, ...shared.notes].filter((l) => /\b(Your|your|The|the|race)\b/.test(l))).toEqual([]);
});
