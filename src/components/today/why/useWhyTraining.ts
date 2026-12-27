import { useMemo } from 'react';
import type { SessionTemplate } from '../../../models/training';
import { recoveryDurationAdjustments } from '../../../engine/body/illness';
import { reentryAdjustments } from '../../../engine/body/reentry';
import { isRaceGoal } from '../../../engine/goals/goalLabels';
import { raceEasingOn } from '../../../engine/today/why/raceEasing';
import { isWalkedGoal } from '../../../engine/today/why/whyMore';
import { whyTraining, type WhyQuestion } from '../../../engine/today/why/whyTraining';
import { plannedRowMinutes } from '../../../engine/week/weekRow';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';

export interface WhyOfTraining { questions: WhyQuestion[]; template: SessionTemplate; date: string; minutes: number }

/** Only for a planned training of today or later that is still to be done: the sentences are about what lies ahead. */
export function useWhyTraining(template: SessionTemplate | undefined, sessionId: string | undefined): WhyOfTraining | undefined {
  const { program, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones, settings } = useAppData();
  const today = todayISO();
  return useMemo(() => {
    const session = plannedSessions.find((s) => s.id === sessionId);
    if (!template || !session || session.scheduledDate < today || sessionLogs.some((l) => l.plannedSessionId === session.id)) return undefined;
    const date = session.scheduledDate;
    const minutes = Math.round(plannedRowMinutes(session, template, program));
    const active = trainingGoals.filter((g) => g.status === 'active');
    const taperRace = raceEasingOn(date, trainingGoals, goalMilestones);
    const questions = whyTraining({
      template, date, today, minutes, program, sessions: plannedSessions, sessionId: session.id, logs: sessionLogs, templates,
      ...(taperRace ? { taperRace } : {}),
      returning: [...recoveryDurationAdjustments(settings.illnessEpisodes), ...reentryAdjustments(settings.reentryWeeks)].some((a) => a.factor < 1 && a.from <= date && a.until >= date),
      raceDates: new Set(trainingGoals.flatMap((g) => (isRaceGoal(g) && g.targetDate ? [g.targetDate] : []))),
      trek: active.some((g) => isWalkedGoal(g) && !!g.targetDate && g.targetDate >= date),
    });
    return questions && questions.length > 0 ? { questions, template, date, minutes } : undefined;
  }, [template, sessionId, today, program, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones, settings.illnessEpisodes, settings.reentryWeeks]);
}
