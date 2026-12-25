// The exercises Forge really shows when it opens, in one calculation for Forge and the card on "Vandaag", so that
// both count the same: the prescriptions of the training, the ladder for beginners, then the time limit.

import type { Program } from '../../../models/program';
import type { AppSettings } from '../../../storage/core/database';
import type { PlannedSession, SessionLog, SessionTemplate, SessionVariant, ExercisePrescription } from '../../../models/training';
import { learnedMinutesPerSet } from '../../history/durationLearning';
import { forgeSlotsFor } from './forgeSlots';
import { leftOutHoldsFor, mergedGuestIds, topUpLapsedFor } from '../../history/sessionMerge';
import { capForTemplate, capSlots, resolveTimeCap, servesMountainMuscle, startLadderSlots, type TimeCapResult } from './forgeTimeCap';
import { exercisesForVariant } from '../../planning/substitutions';
import { slimBudgetFor, type SlimBudget, type SlimWeek } from './forgeSlim';

type Model = NonNullable<AppSettings['strengthModel']>;

export interface ForgeShownArgs {
  template: SessionTemplate;
  date: string;
  variant?: SessionVariant;
  program: Program | null | undefined;
  settings: Partial<Pick<AppSettings, 'strengthModel' | 'sessionDurationEstimates' | 'forgeCapStrength' | 'forgeCapLegs' | 'beginnerBuild' | 'beginnerLadder'>>;
  logs: SessionLog[];
  // For a mountain goal with "Spieren voor de berg" on, the time limit protects calves, shins and glutes.
  mountainGoal?: boolean;
  // What you swapped or added in the session itself. When the key is there, also as undefined, only that counts: a
  // step you accept halfway does not change the running session.
  stepSwaps?: Model['stepSwaps'];
  exerciseSwaps?: Model['exerciseSwaps'];
  added?: Model['addedExercises'];
  // The rest of the week (done and planned, without this session), for "Forge slim". Forge and the card must pass the
  // same.
  week?: SlimWeek;
  // A budget the caller fixed at the start of the training, so that it does not move along during the training. When
  // the key is there, also as undefined, only that counts.
  slim?: SlimBudget;
  // The planned session itself: with an accepted merge or top-up (`forgeAdd`) it gives another list. The template of
  // a guest comes from `week.templates`.
  row?: Pick<PlannedSession, 'forgeAdd'>;
}

export interface ForgeShown {
  all: ExercisePrescription[];
  capped: TimeCapResult;
}

function rowOf(a: ForgeShownArgs) {
  if (!a.row?.forgeAdd) return undefined;
  const templates = a.week?.templates ?? [];
  const logged = new Set(a.logs.map((l) => l.plannedSessionId));
  const merged = mergedGuestIds(a.week?.planned ?? [], logged, a.week?.today ?? a.date);
  return { row: a.row, templateOf: (id: string) => templates.find((t) => t.id === id), merged, topUpLapsed: topUpLapsedFor(a.week?.planned ?? [], logged, a.week?.today ?? a.date), leftOutHolds: leftOutHoldsFor(a.week?.planned ?? [], a.logs) };
}

export function forgeShown(a: ForgeShownArgs): ForgeShown {
  const { template, date, program, settings } = a;
  const all = forgeSlotsFor(template, { ...settings.strengthModel, ...('stepSwaps' in a ? { stepSwaps: a.stepSwaps } : {}), ...('exerciseSwaps' in a ? { exerciseSwaps: a.exerciseSwaps } : {}), ...('added' in a ? { addedExercises: a.added } : {}) }, date, rowOf(a));
  const estimate = settings.sessionDurationEstimates?.[template.id];
  // A merged training lasts what you accepted and was already shortened to the limit then, so it is not cut again.
  const add = a.row?.forgeAdd;
  const applied = add?.kind === 'merge' && add.add.some((i) => 'templateId' in i && i.templateId !== template.id && all.some((s) => s.id === i.slot || s.id === `samen:${i.slot}`));
  const merged = applied ? add.minutes?.after : undefined;
  // Used without enough logs: your own estimate, else the duration of the template.
  const fullMinutes = merged ?? (estimate && estimate > 0 ? estimate : template.durationVariants.full);
  const capSetting = resolveTimeCap({ forgeCapStrength: settings.forgeCapStrength, forgeCapLegs: settings.forgeCapLegs });
  // "Forge slim" shortens by how full each muscle is, only within this session. With a mountain goal the mountain
  // exercises are the tie-breaker, also in the short version.
  const slim = 'slim' in a ? a.slim : slimBudgetFor({ model: settings.strengthModel, logs: a.logs, date, week: a.week });
  const budget = slim && a.mountainGoal ? { ...slim, keep: servesMountainMuscle } : slim;
  const variantSlots = exercisesForVariant({ ...template, exercises: all }, a.variant ?? 'full', budget);
  // The light start with strength already has few sets, so the ladder of the start takes none off on top of it.
  const capped = capSlots({
    slots: template.startStage ? variantSlots : startLadderSlots(variantSlots, all, { program, date, settings: { beginnerBuild: settings.beginnerBuild, beginnerLadder: settings.beginnerLadder } }),
    fullSlots: all,
    fullMinutes,
    minutesPerSet: merged !== undefined ? undefined : learnedMinutesPerSet(template, a.logs),
    // The date of the session and not today, so that "Week" and Forge read the same limit of the calm start.
    cap: merged !== undefined ? 0 : capForTemplate(template, capSetting, undefined, date),
    ...(a.mountainGoal ? { keep: servesMountainMuscle } : {}),
    ...(budget ? { budget } : {}),
  });
  return { all, capped };
}

export const forgeShownCount = (a: ForgeShownArgs): number => forgeShown(a).capped.slots.length;
