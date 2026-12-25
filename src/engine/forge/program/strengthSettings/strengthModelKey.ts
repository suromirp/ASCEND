import type { GymProfile } from './gymProfile';
import type { StrengthSettings } from './strengthSettingsShape';
import { normalizeStrengthSettings } from './strengthSettings';

function withoutWarmup(p: GymProfile): GymProfile {
  if (!p.warmupGear && !p.warmupPicks) return p;
  const rest = { ...p };
  delete rest.warmupGear;
  delete rest.warmupPicks;
  return rest;
}

/**
 * What the model on this page is made from. Choices that change no weight or estimate are left out, so a tap on such
 * a switch does not recalculate every exercise.
 */
export function strengthModelKey(raw: StrengthSettings | undefined): string {
  const copy: StrengthSettings = { ...raw };
  delete copy.oneRmView;
  delete copy.showOneRm;
  delete copy.showMacroFactorOneRm;
  delete copy.compareWeeks;
  delete copy.listSort;
  delete copy.words;
  delete copy.showExtras;
  delete copy.showComparison;
  delete copy.checkFrom;
  delete copy.adjustLive;
  delete copy.adjustHeavier;
  delete copy.heavierMode;
  delete copy.noSpotter;
  delete copy.carryMode;
  delete copy.carryWeights;
  delete copy.rirPrefill;
  delete copy.leftNoticeSeen;
  // These touch only the screen and later logs, never a number of now.
  delete copy.quickRir;
  delete copy.quickRirMode;
  delete copy.showPlates;
  // The calibration set itself comes into a log only when you finish the training.
  delete copy.calibration;
  delete copy.calibrationMode;
  // Merging is only a proposal; Akkoord puts something on a row.
  delete copy.mergeMissed;
  delete copy.mergeCap;
  // Filling up is only a proposal; Akkoord puts something on a row.
  delete copy.topUpMissed;
  delete copy.topUpExtra;
  delete copy.topUpAbove;
  // An exercise that comes back stands on a row; the choice itself changes no number.
  delete copy.leftOutMode;
  // This changes only how the set looks.
  delete copy.warmupMuted;
  delete copy.warmupTimer;
  // The rest touches only the timer in a training.
  delete copy.restLength;
  delete copy.restSwitch;
  // A superset changes the order of the sets; what you did counts through the log.
  delete copy.supersets;
  // These change the number of sets of a training, never an estimate or weight per exercise.
  delete copy.forgeMode;
  delete copy.strengthAim;
  delete copy.forgeWhenStuck;
  delete copy.forgeTrimOrder;
  delete copy.forgePlan;
  delete copy.budgetChanges;
  // These change the target per muscle or the text of a slot, no estimate.
  delete copy.focusPlaces;
  delete copy.setsPerSession;
  delete copy.spareLegs;
  delete copy.fewerPlacesWhenRunning;
  delete copy.repsFollowAim;
  // Your level changes the number of sets of a next block, never a weight.
  delete copy.levelHistory;
  delete copy.levelAsked;
  delete copy.levelMode;
  // The light week changes the number of sets of a week, never a weight.
  delete copy.lightWeek;
  delete copy.lightWeekMax;
  delete copy.lightWeekSets;
  delete copy.lightWithPlan;
  // Fewer sets after a pause change the number of sets of a week, never a weight.
  delete copy.restartAfterBreak;
  delete copy.restartDays;
  // Only whether the end of a block offers other exercises.
  delete copy.blockVariety;
  // The build-up of a block changes the number of sets of a week, never a weight.
  delete copy.rampOn;
  delete copy.rampStep;
  if (copy.profiles) copy.profiles = copy.profiles.map(withoutWarmup);
  return JSON.stringify(copy);
}

/**
 * What "raak" is made from: only the choices that change a proposal or the start date. The switches of the screen and
 * the rest timer are not in it, so changing them does not recount the whole strength history.
 */
export function checkModelKey(raw: StrengthSettings | undefined): string {
  const r = normalizeStrengthSettings(raw) ?? {};
  const keep: StrengthSettings = { enabled: r.enabled, progression: r.progression, workSets: r.workSets, widenRange: r.widenRange, estimateUpTo: r.estimateUpTo, activeProfileId: r.activeProfileId, profiles: r.profiles?.map(withoutWarmup), stackWeights: r.stackWeights, lighterAfterBreak: r.lighterAfterBreak, dumbbellLog: r.dumbbellLog, fatigue: r.fatigue, noSpotter: r.noSpotter, reckon: r.reckon, learnStands: r.learnStands, assumedCounts: r.assumedCounts, leftCounts: r.leftCounts ?? true, program: r.program, checkFrom: r.checkFrom, exerciseSwaps: r.exerciseSwaps };
  return JSON.stringify(keep);
}
