import type { GoalMilestone, TrainingGoal } from '../../../models/goals';
import type { Program } from '../../../models/program';
import type { IllnessEpisode } from '../../../models/illness';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { recoveryDurationAdjustments } from '../../body/illness';
import { dayRules } from '../../week/dayRules';
import { reentryAdjustments } from '../../body/reentry';
import { isRaceGoal } from '../../goals/goalLabels';
import { plannedRowMinutes } from '../../week/weekRow';
import { raceEasingOn } from './raceEasing';
import { isWalkedGoal } from './whyMore';
import { whyTraining, type WhyQuestion } from './whyTraining';

export interface WhyOfTraining { questions: WhyQuestion[]; template: SessionTemplate; date: string; minutes: number }

interface WhyData {
  program: Program | null | undefined;
  templates: readonly SessionTemplate[];
  plannedSessions: readonly PlannedSession[];
  sessionLogs: readonly SessionLog[];
  trainingGoals: readonly TrainingGoal[];
  goalMilestones: readonly GoalMilestone[];
  settings: { illnessEpisodes?: IllnessEpisode[]; reentryWeeks?: unknown };
}

/**
 * Only for a planned training of today or later that is still to be done: the sentences are about what lies ahead. None
 * while you are ill, because then the question is not why this training.
 */
export function whyOfSession(template: SessionTemplate | undefined, sessionId: string | undefined, data: WhyData, today: string): WhyOfTraining | undefined {
  const { program, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones, settings } = data;
  const session = plannedSessions.find((s) => s.id === sessionId);
  if (!template || !session || session.status === 'skipped' || session.scheduledDate < today || sessionLogs.some((l) => l.plannedSessionId === session.id)) return undefined;
  // A running report only: the day you say you are better is the first good day.
  if (dayRules({ today, illness: settings.illnessEpisodes }).facts(today).some((f) => f.illness?.running)) return undefined;
  const date = session.scheduledDate;
  const minutes = Math.round(plannedRowMinutes(session, template, program));
  const taperRace = raceEasingOn(date, trainingGoals, goalMilestones);
  const lowered = (weeks: readonly { from: string; until: string; factor: number }[]) => weeks.some((a) => a.factor < 1 && a.from <= date && a.until >= date);
  const returning = lowered(recoveryDurationAdjustments(settings.illnessEpisodes)) ? 'illness' : lowered(reentryAdjustments(settings.reentryWeeks)) ? 'break' : undefined;
  const questions = whyTraining({
    template, date, today, minutes, program, sessions: plannedSessions, sessionId: session.id, logs: sessionLogs, templates,
    ...(taperRace ? { taperRace } : {}),
    ...(returning ? { returning } : {}),
    raceDates: new Set(trainingGoals.flatMap((g) => (isRaceGoal(g) && g.targetDate ? [g.targetDate] : []))),
    trek: trainingGoals.some((g) => g.status === 'active' && isWalkedGoal(g) && !!g.targetDate && g.targetDate >= date),
  });
  return questions && questions.length > 0 ? { questions, template, date, minutes } : undefined;
}
