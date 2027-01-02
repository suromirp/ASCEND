import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalEngineConfigRepo, PlannedSessionsRepo, seedIfEmpty, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';
import { changeTrainingDays, trainingDayItems, WEEKDAY_KEYS, weekNow } from '../../engine/week/trainingDays';
import { addDays, isoWeekday } from '../../utils/dates';
import type { TrainingGoal } from '../../models/goals';
import type { AppSettings } from '../core/database';

// Other training days through the whole planning run: proposal, Akkoord and the openings after it. Made-up data.

const TODAY = '2026-10-21';

async function change(days: number[]) {
  const [settings, config, templates, sessions] = await Promise.all([SettingsRepo.get(), GoalEngineConfigRepo.get(), SessionTemplatesRepo.getAll(), PlannedSessionsRepo.getAll()]);
  const next = changeTrainingDays({ templates, settings, allowedDays: config.availability.allowedDays, goal: 'trek', days })!;
  const { items } = trainingDayItems({ sessions, logs: [], today: TODAY, placeFrom: TODAY, was: weekNow(templates, settings), change: next, reason: { move: 'm', remove: 'r' } });
  const plan = await computeHorizonPlan({
    title: 't', why: 'w', explanation: 'e', trigger: 'availability_changed', settings: { weekShape: next.shape, restDay: next.restDay as AppSettings['restDay'] },
    engineConfig: { availability: { ...config.availability, allowedDays: next.days.map((d) => WEEKDAY_KEYS[d - 1]) } }, ...(items.length ? { startItems: items } : {}),
  });
  plan.alwaysAsk = true;
  return { next, items, plan };
}
const training = async () => (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= TODAY && s.status !== 'skipped' && s.templateId !== 'tpl_herstel');
const rows = async () => JSON.stringify([...(await PlannedSessionsRepo.getAll())].sort((a, b) => a.id.localeCompare(b.id)));

describe('other training days', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-training-days' });
    const g = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...g, status: 'active', targetDate: '2027-08-01' } as TrainingGoal);
    for (let i = 0; i < 3; i++) await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  for (const days of [[2, 4, 6, 7], [1, 3, 5, 7], [1, 2, 4, 5, 6, 7], [3, 6]]) {
    it(`${days.join()}: nothing is left on a day you switched off, and the next openings change nothing`, async () => {
      const before = await rows();
      const { plan } = await change(days);
      expect(await rows()).toBe(before);
      expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
      const left = (await training()).filter((s) => !days.includes(isoWeekday(s.scheduledDate)));
      expect(left.map((s) => `${s.templateId} ${s.scheduledDate} ${isoWeekday(s.scheduledDate)}`)).toEqual([]);
      const after = await rows();
      for (let i = 0; i < 2; i++) await syncProgramHorizon();
      expect(await rows()).toBe(after);
    }, 60_000);
  }

  it('the days of now change nothing at all', async () => {
    const before = await rows();
    const { items, plan } = await change([2, 3, 4, 5, 6, 7]);
    expect([items, plan.proposal.changes]).toEqual([[], []]);
    await applyHorizonPlanNow(plan);
    expect(await rows()).toBe(before);
  }, 60_000);

  it('what you fixed yourself and a sport of your own stay on the day you switch off', async () => {
    const own = (await training()).find((s) => s.scheduledDate > addDays(TODAY, 7) && isoWeekday(s.scheduledDate) === 3)!;
    await PlannedSessionsRepo.put({ ...own, lock: { by: 'user', at: 'x' } });
    const { plan } = await change([2, 4, 6, 7]);
    await applyHorizonPlanNow(plan);
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === own.id)?.scheduledDate).toBe(own.scheduledDate);
  }, 60_000);
});
