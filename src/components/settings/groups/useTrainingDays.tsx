import type { ReactNode } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { useHorizonChange } from '../../goals/useHorizonChange';
import { kindOfExistingGoals } from '../../../engine/planning/firstPlan';
import { parseDirection } from '../../../engine/goals/direction';
import { steeringGoals } from '../../../engine/goals/wishGoal';
import { activeStrengthStrategy } from '../../../engine/forge/program/strengthProgram';
import { planEndDay } from '../../../engine/planning/programLayout';
import { placementStartDate, resolveEveningBefore } from '../../../engine/today/eveningBefore';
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
  const { settings, goalEngineConfig, templates, templateById, plannedSessions, sessionLogs, trainingGoals, goalMilestones, strengthProgramStrategies, planHorizonChange } = useAppData();
  const horizon = useHorizonChange();
  const { availability } = goalEngineConfig;

  function goalKind(): StartGoalKind {
    const direction = parseDirection(settings.direction);
    if (!direction || steeringGoals(trainingGoals, settings).some((g) => g.status === 'active')) return kindOfExistingGoals(trainingGoals, goalMilestones);
    return direction === 'maintain' ? 'fit' : direction;
  }

  const changeFor = (days: readonly number[]) => changeTrainingDays({ templates, settings, allowedDays: availability.allowedDays, goal: goalKind(), days });

  async function propose(change: TrainingDaysChange, onStored: () => void) {
    const text = trainingDaysText;
    const today = todayISO();
    const { items: startItems, stays, noRoomWeeks } = trainingDayItems({
      sessions: plannedSessions, logs: sessionLogs, templates, today, placeFrom: placementStartDate(today, new Date(), resolveEveningBefore(settings).time),
      anchor: planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, settings), openPlannedId: readPointer()?.plannedSessionId,
      leave: settings.leavePeriods, illness: settings.illnessEpisodes,
      was: weekNow(templates, settings), change, reason: inDutch(() => ({ move: text.move, remove: text.remove, added: text.added })),
    });
    const strengthCount = Object.keys(change.shape.days).filter(isStrengthTemplateId).length;
    const strengthChanges = [...change.added, ...change.removed].some(isStrengthTemplateId) && strengthCount > 0 && !!activeStrengthStrategy(strengthProgramStrategies);
    const names = (ids: string[]) => joinNL(ids.map((id) => templateById.get(id)?.name ?? id));
    await horizon.propose(
      async () => {
        const plan = await planHorizonChange({
          title: inDutch(() => text.proposal), why: inDutch(() => text.why), explanation: inDutch(() => text.explanation), trigger: 'availability_changed',
          settings: { weekShape: change.shape, restDay: change.restDay as AppSettings['restDay'] },
          engineConfig: { availability: { ...availability, allowedDays: change.days.map((d) => WEEKDAY_KEYS[d - 1]) } },
          ...(startItems.length > 0 ? { startItems } : {}),
          ...(strengthChanges ? { strengthBlock: { sessionsPerWeek: strengthCount, keepFirst: Object.keys(change.shape.days).filter(isStrengthTemplateId) } } : {}),
          notes: inDutch(() => [
            text.days(joinNL(change.days.map(dayName))),
            ...(change.removed.length > 0 ? [text.goes(names(change.removed))] : []),
            ...(change.added.length > 0 ? [text.comes(names(change.added))] : []),
            ...(noRoomWeeks > 0 ? [text.noRoom(noRoomWeeks)] : []),
            ...(stays.length > 0 ? [text.stays(stays.length)] : []),
            ...(change.tight ? [text.tight] : []),
          ]),
        });
        // What the planning run lets go on top of the change itself, such as an extra run without a good day left.
        const own = new Set(startItems.filter((i) => i.action === 'remove').map((i) => i.plannedSessionId));
        const gone = plan.proposal.changes.filter((c) => c.action === 'remove' && !own.has(c.plannedSessionId) && templateById.get(plannedSessions.find((x) => x.id === c.plannedSessionId)?.templateId ?? '')?.type !== 'recovery').length;
        return gone > 0 ? { ...plan, notes: [...plan.notes, inDutch(() => text.noDay(gone))] } : plan;
      },
      { eyebrow: inDutch(() => text.eyebrow), ask: 'always', alwaysAsk: true, notesTitle: inDutch(() => text.eyebrow), declined: text.declined, onStored },
    );
  }

  return { days: trainingDaysNow(settings, availability.allowedDays), week: weekNow(templates, settings), changeFor, propose, busy: horizon.busy, note: horizon.note, sheet: horizon.sheet };
}
