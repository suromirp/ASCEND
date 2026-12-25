// The text for Strava to paste: a title that says what kind of training it was, and at most one line why. Never the
// distance, total time or pace, because Strava shows those itself. The number of repeats is what was done, or else what
// that week asks through the same buildWorkoutPlan as the workout on the watch.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { isLightWeekOf, phaseWaveLength, PHASE_TAPER, type Phase, type Program } from '../../models/program';
import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import { formatNumberNL } from '../../utils/number';
import { resolveProgramWeek } from '../../utils/dates';
import { buildWorkoutPlan, type PlanStep } from '../forge/session/workoutPlan';
import { PHASE_BASE, PHASE_MOUNTAIN, PHASE_EXPEDITION, PHASE_WAVE, PHASE_WAVE_START, PHASE_MAINTENANCE, PHASE_BUILD } from '../planning/programLayout';
import { isBuildUpWeek } from '../week/weekLoadChange';
import { progressionTarget } from '../planning/programProgression';
import { logSport, SPORT_LABEL } from '../history/sports';
import { mainGoal } from '../goals/mainGoal';
import { kgLabel } from '../../utils/kg';
import { inDutch } from '../../text/language';
import { phasesText } from '../../text/phases';
import { hardLogOnEasy, type FitContext } from './activityFit';
import { shownPhaseWeeks } from '../planning/phaseNames';

export interface ActivityTextInput {
  log: SessionLog;
  // Without it the title is the name of the sport, or "Training".
  template?: SessionTemplate;
  // Needed for the week the repeats come from and for the line why.
  planned?: PlannedSession;
  program?: Program | null;
  goalName?: string;
  // A hard run on an easy training is not called easy (engine/integrations/activityFit.ts).
  fit?: Pick<FitContext, 'hr' | 'easyPace'>;
}

export interface StravaText {
  title: string;
  line?: string;
}

export type StravaTextParts = 'title' | 'title-line';
const DEFAULT_STRAVA_TEXT_PARTS: StravaTextParts = 'title-line';
export function resolveStravaTextParts(raw: unknown): StravaTextParts {
  return raw === 'title' ? 'title' : DEFAULT_STRAVA_TEXT_PARTS;
}

/** "20 s", "1 min", "90 s", "2 min 30 s". */
export function spanText(seconds: number): string {
  const total = Math.max(1, Math.round(seconds));
  if (total % 60 === 0) return `${total / 60} min`;
  if (total < 120) return `${total} s`;
  return `${Math.floor(total / 60)} min ${total % 60} s`;
}

/** "52 min", "75 min", "2 u 30 min", "3 u". */
export function minutesText(minutes: number): string {
  const total = Math.max(1, Math.round(minutes));
  if (total < 120) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} u ${m} min` : `${h} u`;
}

const stepOf = (steps: PlanStep[] | undefined, kind: PlanStep['kind']): PlanStep | undefined => steps?.find((s) => s.kind === kind);

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

// The name without the word for easy: "Rustige duurloop" becomes "Duurloop".
function hardTitle(name: string): string {
  const bare = name.replace(/^rustige\s+/i, '');
  return bare.charAt(0).toUpperCase() + bare.slice(1);
}

const STEADY_TITLE: Record<string, string> = {
  tpl_easy_run: 'Zone 2 · rustige duurloop',
  tpl_hill_easy: 'Zone 2 · rustige heuvelloop',
  tpl_recovery_run: 'Herstelloop · heel rustig',
  tpl_walk_jog: 'Wandelen en joggen · rustig',
  tpl_walk_jog_long: 'Lang wandelen en joggen · rustig',
  tpl_herstel: 'Herstelwandeling · rustig',
  tpl_walk: 'Wandeling',
};

// With a backpack the weight belongs in the title.
const PACK_IDS = new Set(['tpl_ruck_walk', 'tpl_mountain_hike', 'tpl_hike_day_one']);

// Below this climb the metres say nothing about the training.
const MIN_CLIMB_M = 50;

// Rounded to tens; an estimate (treadmill) does not count.
function climbText(log: SessionLog): string | undefined {
  const metric = log.outdoorData ?? log.cardioData;
  const gain = metric?.elevationGainM;
  if (!gain || metric?.estimatedElevation) return undefined;
  const rounded = Math.round(gain / 10) * 10;
  return rounded >= MIN_CLIMB_M ? `${formatNumberNL(rounded, 0)} hoogtemeters` : undefined;
}

function titleOf(input: ActivityTextInput): string {
  const { log, template, planned, program } = input;
  const sport = logSport(log);
  const name = template?.name ?? (sport ? SPORT_LABEL[sport] : 'Training');
  const id = template?.id ?? log.templateId;
  const date = planned?.scheduledDate ?? log.completedDate;
  const plan = template ? buildWorkoutPlan(template, date, program) : undefined;
  const repeat = plan?.items.find((i): i is { repeat: number; steps: PlanStep[] } => 'repeat' in i);
  // The plan of the week says something only when the log belongs to a planned training. A loose or shortened training
  // names no repeats, because they may not have been done.
  const inPlan = planned !== undefined && log.variant === 'full';
  const reps = log.workout?.reps ?? (inPlan ? repeat?.repeat : undefined);
  const workSec = log.workout?.repSeconds ?? (inPlan ? stepOf(repeat?.steps, 'work')?.seconds : undefined);
  const climb = climbText(log);

  if (template && STEADY_TITLE[id]) return input.fit && hardLogOnEasy(log, template, program, input.fit) ? hardTitle(name) : STEADY_TITLE[id];

  switch (template ? id : undefined) {
    case 'tpl_hills_descent':
      return reps ? `${name} · ${reps} × op en af` : name;
    case 'tpl_hill_intervals':
    case 'tpl_intervals':
    case 'tpl_fartlek':
    case 'tpl_tempo_run':
    case 'tpl_strides_run':
      return reps && workSec ? `${name} · ${reps} × ${spanText(workSec)}` : name;
    case 'tpl_progression_run': {
      const block = log.workout?.blockMinutes ?? (reps ? reps * 5 : undefined);
      return block ? `${name} · laatste ${block} min stevig` : name;
    }
    case 'tpl_long_run':
      return `${name} · ${climb ?? 'zone 2'}`;
    case 'tpl_bergconditie':
      return climb ? `${name} · ${climb}` : name;
    default:
      break;
  }

  if (template && PACK_IDS.has(id)) {
    const kg = log.outdoorData?.backpackWeightKg
      ?? (inPlan ? progressionTarget(template, program ?? undefined, date)?.step.backpackKg : undefined)
      ?? (inPlan ? template.outdoorTarget?.backpackWeightKg : undefined);
    return [name, climb, kg ? `rugzak ${kgLabel(kg)}` : undefined].filter(Boolean).join(' · ');
  }

  if (template?.type === 'strength') return `Kracht · ${lowerFirst(name)}`;
  if (!template && log.type === 'strength') return 'Kracht';
  return name;
}

const PHASE_WORD: Record<string, string> = {
  [PHASE_BASE]: 'de basis',
  [PHASE_BUILD]: 'de opbouw',
  [PHASE_MOUNTAIN]: 'bergcapaciteit',
  [PHASE_EXPEDITION]: 'expeditieklaar',
  [PHASE_WAVE_START]: 'rustig beginnen',
  [PHASE_WAVE]: 'de golf',
};

// The fixed words for the phases of a race without a mountain (engine/planning/phaseNames.ts).
const RACE_PHASE_WORD: Record<Exclude<NonNullable<Phase['racePhase']>, 'calm'>, string> = { basis: 'de basis', aanloop: 'de aanloop', blok: 'het wedstrijdblok', afbouw: 'de afbouw' };

// Only for a training from the plan.
function lineOf(input: ActivityTextInput): string | undefined {
  const { planned, program, goalName } = input;
  if (!planned || !program) return undefined;
  const position = resolveProgramWeek(program, planned.scheduledDate);
  if (!position) return undefined;
  const { phase } = position;
  const toward = goalName ? `, richting ${goalName}` : '';
  if (phase.id === PHASE_MAINTENANCE && !phase.racePhase) return `Onderhoud${toward}`;
  if (phase.id === PHASE_TAPER) return `Week ${position.weekInPhase} naar de start${toward}`;
  const word = (phase.racePhase ? (phase.racePhase === 'calm' ? phasesText.calm.word : RACE_PHASE_WORD[phase.racePhase]) : PHASE_WORD[phase.id]) ?? phase.name.toLowerCase();
  // In a wave the week counts within the wave, not within the whole phase. Phases shown under one name count as one.
  const week = phase.id === PHASE_WAVE ? ((position.weekInPhase - 1) % phaseWaveLength(phase)) + 1 : shownPhaseWeeks(position).week;
  // The beginner start is four easy weeks and the ladder of a race builds up, so neither gets a rest week.
  if (!isBuildUpWeek(position, planned.scheduledDate) && isLightWeekOf(phase, position.weekInPhase) && !position.restSkipped) return `Rustweek van ${word}${toward}`;
  return `Week ${week} van ${word}${toward}`;
}

const MAX_GOAL_NAME = 32;

/** "GR5 / ALPENKLAAR" becomes "GR5". */
export function stravaGoalName(goals: readonly TrainingGoal[], milestones: readonly GoalMilestone[]): string | undefined {
  const name = mainGoal(goals, milestones)?.name.replace(/\s+/g, ' ').split(' / ')[0].trim();
  // A very long name would make the line too long, so then no goal is named.
  return name && name.length <= MAX_GOAL_NAME ? name : undefined;
}

/** Dutch, whatever the language of the app: the words around the numbers are Dutch. */
export function stravaText(input: ActivityTextInput): StravaText {
  return inDutch(() => {
    const line = lineOf(input);
    return line ? { title: titleOf(input), line } : { title: titleOf(input) };
  });
}

/**
 * With the title alone the text is exactly the title, for the title field of Strava. With the line a line break
 * follows, so that you can type on under it.
 */
export function stravaCopyText(text: StravaText, parts: StravaTextParts): string {
  if (parts === 'title') return text.title;
  return `${[text.title, text.line].filter(Boolean).join('\n')}\n`;
}
