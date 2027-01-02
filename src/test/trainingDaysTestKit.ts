import type { StartGoalKind } from '../engine/week/weekShape';
import { changeTrainingDays, trainingDayItems, WEEKDAY_KEYS, weekNow } from '../engine/week/trainingDays';
import { GoalEngineConfigRepo, PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo, type AppSettings } from '../storage/core/database';
import { computeHorizonPlan } from '../storage/planning/horizonPlan';

/** Other training days as the sheet proposes them (useTrainingDays.tsx), on what is stored now. */
export async function planOtherDays(days: readonly number[], today: string, goal: StartGoalKind = 'trek', anchor?: string) {
  const [settings, config, templates, sessions] = await Promise.all([SettingsRepo.get(), GoalEngineConfigRepo.get(), SessionTemplatesRepo.getAll(), PlannedSessionsRepo.getAll()]);
  const next = changeTrainingDays({ templates, settings, allowedDays: config.availability.allowedDays, goal, days })!;
  const { items } = trainingDayItems({ templates, sessions, logs: [], today, placeFrom: today, anchor, leave: settings.leavePeriods, was: weekNow(templates, settings), change: next, reason: { move: 'm', remove: 'r', added: 'a' } });
  const plan = await computeHorizonPlan({
    title: 't', why: 'w', explanation: 'e', trigger: 'availability_changed', settings: { weekShape: next.shape, restDay: next.restDay as AppSettings['restDay'] },
    engineConfig: { availability: { ...config.availability, allowedDays: next.days.map((d) => WEEKDAY_KEYS[d - 1]) } }, ...(items.length ? { startItems: items } : {}),
  });
  plan.alwaysAsk = true;
  return { next, items, plan };
}

export const allBut = (day: number): number[] => [1, 2, 3, 4, 5, 6, 7].filter((d) => d !== day);
