// The answers of the start, kept on the phone until the plan stands: the phone can close the app halfway.

import { MAX_DAYS, MIN_DAYS, type StartGoalKind } from '../week/weekShape';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { defaultAnswers, isDirectionKind, START_GOALS, RACE_OPTIONS, startDateProblem, type StartAnswers, type StartStep } from './firstPlan';

export const START_DRAFT_KEY = 'ascend.startconcept';
const KEEP_DAYS = 14;
const AFTER_DAYS: ReadonlySet<StartStep> = new Set<StartStep>(['time', 'strength', 'strengthPlace', 'strengthExperience', 'beginner', 'hikeNow', 'raceTime', 'pain']);
const AFTER_TREK_DAY: ReadonlySet<StartStep> = new Set<StartStep>(['date', 'begin', 'days', ...AFTER_DAYS]);

// Questions an older version asked, and where they went.
const OLD_STEPS: Partial<Record<string, StartStep>> = { target: 'goal', which: 'days', figure: 'strengthExperience' };

export interface StartDraft {
  answers: StartAnswers;
  step: StartStep;
  /** The day it was kept. */
  day: string;
  /** The kind of the goals there were already: with other goals the questions are others too. */
  existing?: StartGoalKind;
}

/** The kept start, or nothing when it is old or cannot be read. A day that has passed meanwhile is asked again. */
export function readStartDraft(raw: Partial<StartDraft> | undefined, today: string, existing?: StartGoalKind): StartDraft | undefined {
  const { answers, step, day } = raw ?? {};
  if (!answers || typeof answers !== 'object' || typeof step !== 'string' || typeof day !== 'string') return undefined;
  if (day > today || day < addDays(today, -KEEP_DAYS)) return undefined;
  if (raw?.existing !== existing || !RACE_OPTIONS.some((o) => o.id === answers.race)) return undefined;
  if (!START_GOALS.includes(answers.goal)) return undefined;
  const whole: StartAnswers = { ...defaultAnswers(answers.goal), ...answers };
  if (!Array.isArray(whole.allowedDays) || typeof whole.daysPerWeek !== 'number') return undefined;
  // In an older draft every day was on and a tap took one off, so the days left in it may be the wrong way round.
  const oldDays = !whole.tapped?.days && whole.allowedDays.length > 0;
  const at = OLD_STEPS[step] ?? step;
  const askOldDays = oldDays && whole.allowedDays.length < 7 && AFTER_DAYS.has(step);
  if (oldDays) whole.allowedDays = [];
  // The number of days is the days you tapped; an older draft kept its own number beside them.
  const tappedDays = Math.min(MAX_DAYS, Math.max(MIN_DAYS, whole.allowedDays.length));
  const otherNumber = !!whole.tapped?.days && whole.allowedDays.length > 0 && whole.daysPerWeek !== tappedDays;
  if (otherNumber) whole.daysPerWeek = tappedDays;
  // How heavy a trek day is came later than the first drafts.
  const askTrekDay = !existing && whole.goal === 'trek' && !whole.trekDay && AFTER_TREK_DAY.has(at);
  // "Volgende week" was said in an earlier week, so it is asked again.
  const askBegin = !!whole.startOn && whole.startOn !== addDays(mondayOfWeek(today), 7);
  if (askBegin) { delete whole.startOn; whole.tapped = { ...whole.tapped, begin: undefined }; }
  // A goal that was there already keeps its own day.
  const again = !existing && !isDirectionKind(whole.goal) && !!startDateProblem(whole, today);
  return { answers: whole, step: askTrekDay ? 'trekDay' : again ? 'date' : askBegin ? 'begin' : askOldDays || (otherNumber && AFTER_DAYS.has(at)) ? 'days' : at, day, ...(existing ? { existing } : {}) };
}
