import { useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { asksForGoal, shortcutSteps, trainsRegularly } from '../../../engine/planning/beginnerQuestion';
import { canStartNextWeek, isDirectionKind, startSteps, type StartAnswers, type StartStep } from '../../../engine/planning/firstPlan';
import { startStrengthSteps } from '../../../engine/forge/program/levelSheet';

/** The questions of the start and the one you are at. `goalAsks`: a race or a trek that was there before the start asks too. */
export function useStartSteps(answers: StartAnswers, hasGoal: boolean, today: string, startAt?: StartStep) {
  const { trainingGoals, sessionLogs, settings } = useAppData();
  // Also after a yes in the goal form: this first plan writes the calm start again, so it needs its own answer.
  const goalAsks = trainingGoals.some(asksForGoal) && !trainsRegularly(sessionLogs, today);
  // The questions for these answers: a tap that answers one also goes on, before the answers are rendered.
  const stepsFor = (a: StartAnswers): StartStep[] => {
    // Toward a goal only regular training answers the beginner question; a direction reads the log by itself.
    const answered = isDirectionKind(a.goal) ? sessionLogs.length > 0 : trainsRegularly(sessionLogs, today);
    // Man or woman only when the figure is not known yet.
    const later = canStartNextWeek([a.goalDate, ...trainingGoals.filter((g) => g.status === 'active').map((g) => g.targetDate)], today);
    return [...startSteps(a.goal, hasGoal, answered, startStrengthSteps(a.strength, settings)), ...(goalAsks ? ['beginner' as const] : [])].filter((s) => s !== 'begin' || later);
  };
  const all = stepsFor(answers);
  const [shortcut, setShortcut] = useState(false);
  const steps = shortcut ? shortcutSteps(all) : all;
  const [step, setStep] = useState<StartStep>(startAt && steps.includes(startAt) ? startAt : steps[0]);
  const index = steps.indexOf(step);
  return {
    steps, step, index, shortcut, goalAsks,
    move: (delta: number) => {
      if (delta < 0) setShortcut(false);
      setStep(steps[Math.max(0, Math.min(steps.length - 1, index + delta))]);
    },
    /** To the question after this one, with the answer just given. On the last question you stay. */
    advance: (next: StartAnswers) => {
      const after = stepsFor(next);
      const list = shortcut ? shortcutSteps(after) : after;
      const at = list.indexOf(step);
      if (at >= 0 && at + 1 < list.length) setStep(list[at + 1]);
    },
    /** After "De rest overslaan": to the beginner question, or false when nothing is left to ask. */
    skipToBeginner: (known: boolean | undefined): boolean => {
      if (known !== undefined || !all.includes('beginner')) return false;
      setShortcut(true);
      setStep('beginner');
      return true;
    },
  };
}
