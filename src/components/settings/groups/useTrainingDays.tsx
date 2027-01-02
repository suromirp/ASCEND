import type { ReactNode } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { useHorizonChange } from '../../goals/useHorizonChange';
import { applyPlanChangeItems } from '../../../engine/planning/proposalEngine';
import { kindOfExistingGoals } from '../../../engine/planning/firstPlan';
import { parseDirection } from '../../../engine/goals/direction';
import { steeringGoals } from '../../../engine/goals/wishGoal';
import { strengthPlanItems } from '../../../engine/goals/directionStrength';
import { activeStrengthStrategy } from '../../../engine/forge/program/strengthProgram';
import { planEndDay } from '../../../engine/planning/programLayout';
import { placementStartDate, resolveEveningBefore } from '../../../engine/today/eveningBefore';
import { effectiveTimeBudget } from '../../../engine/week/timeBudget';
import { changeTrainingDays, trainingDayItems, trainingDaysNow, WEEKDAY_KEYS, weekNow, type TrainingDaysChange } from '../../../engine/week/trainingDays';
import { isStrengthTemplateId, type StartGoalKind } from '../../../engine/week/weekShape';
import type { AppSettings } from '../../../storage/core/database';
import { trainingDaysText } from '../../../text/trainingDays';
import { inDutch } from '../../../text/language';
import { addDays, todayISO, weekdayLongNL } from '../../../utils/dates';
import { joinNL } from '../../../utils/joinNL';
import { readPointer } from '../../../utils/forgeSessionStore';

const MONDAY = '2026-01-05';
const dayName = (day: number) => weekdayLongNL(addDays(MONDAY, day - 1));

/** Other training days are always a proposal: what goes, comes and moves, stored with the planning or not at all. */
export function useTrainingDays(): {
  days: number[];
  week: Record<string, number>;
  changeFor: (days: readonly number[]) => TrainingDaysChange | undefined;
  /** `onStored` runs once the days are kept. */
  propose: (change: TrainingDaysChange, onStored: () => void) => Promise<void>;
  busy: boolean;
  note: string | null;
  sheet: ReactNode;
} {
  const { settings, goalEngineConfig, templates, templateById, plannedSessions, sessionLogs, trainingGoals, goalMilestones, program, strengthProgramStrategies, planHorizonChange } = useAppData();
  const horizon = useHorizonChange();
  const { availability, strategy } = goalEngineConfig;

  function goalKind(): StartGoalKind {
    const direction = parseDirection(settings.direction);
    if (!direction || steeringGoals(trainingGoals, settings).some((g) => g.status === 'active')) return kindOfExistingGoals(trainingGoals, goalMilestones);
    return direction === 'maintain' ? 'fit' : direction;
  }

  const changeFor = (days: readonly number[]) => changeTrainingDays({ templates, settings, allowedDays: availability.allowedDays, goal: goalKind(), days });

  async function propose(change: TrainingDaysChange, onStored: () => void) {
    const text = trainingDaysText;
    const today = todayISO();
    const { items, stays } = trainingDayItems({
      sessions: plannedSessions, logs: sessionLogs, today, placeFrom: placementStartDate(today, new Date(), resolveEveningBefore(settings).time),
      anchor: planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, settings),
      was: weekNow(templates, settings), change, reason: inDutch(() => ({ move: text.move, remove: text.remove })),
    });
    let drafts = 0;
    const moved = applyPlanChangeItems(items, plannedSessions, () => `days-draft-${++drafts}`).sessions;
    const dailyTimeBudget = effectiveTimeBudget({ ...availability, allowedDays: change.days.map((d) => WEEKDAY_KEYS[d - 1]) }, change.restDay);
    const extra = strengthPlanItems({ shape: change.shape, added: change.added, removed: [], to: 0 }, {
      templates, plannedSessions: moved, logs: sessionLogs, program, today, restDay: change.restDay, leave: settings.leavePeriods, illnessEpisodes: settings.illnessEpisodes,
      openPlannedId: readPointer()?.plannedSessionId, dailyTimeBudget, pairing: strategy.sameDayPairingPreference, reason: inDutch(() => text.added),
    });
    const startItems = [...items, ...extra.items];
    const strengthCount = Object.keys(change.shape.days).filter(isStrengthTemplateId).length;
    const strengthChanges = [...change.added, ...change.removed].some(isStrengthTemplateId) && strengthCount > 0 && !!activeStrengthStrategy(strengthProgramStrategies);
    const names = (ids: string[]) => joinNL(ids.map((id) => templateById.get(id)?.name ?? id));
    await horizon.propose(
      () => planHorizonChange({
        title: inDutch(() => text.proposal), why: inDutch(() => text.why), explanation: inDutch(() => text.explanation), trigger: 'availability_changed',
        settings: { weekShape: change.shape, restDay: change.restDay as AppSettings['restDay'] },
        engineConfig: { availability: { ...availability, allowedDays: change.days.map((d) => WEEKDAY_KEYS[d - 1]) } },
        ...(startItems.length > 0 ? { startItems } : {}),
        ...(strengthChanges ? { strengthBlock: { sessionsPerWeek: strengthCount, keepFirst: Object.keys(change.shape.days).filter(isStrengthTemplateId) } } : {}),
        notes: inDutch(() => [
          text.days(joinNL(change.days.map(dayName))),
          ...(change.removed.length > 0 ? [text.goes(names(change.removed))] : []),
          ...(change.added.length > 0 ? [text.comes(names(change.added))] : []),
          ...(extra.noRoomWeeks > 0 ? [text.noRoom(extra.noRoomWeeks)] : []),
          ...(stays.length > 0 ? [text.stays(stays.length)] : []),
          ...(change.tight ? [text.tight] : []),
        ]),
      }),
      { eyebrow: inDutch(() => text.eyebrow), ask: 'always', alwaysAsk: true, notesTitle: inDutch(() => text.eyebrow), declined: text.declined, onStored },
    );
  }

  return { days: trainingDaysNow(settings, availability.allowedDays), week: weekNow(templates, settings), changeFor, propose, busy: horizon.busy, note: horizon.note, sheet: horizon.sheet };
}
