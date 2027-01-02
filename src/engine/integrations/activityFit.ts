// Judges only, and writes text: the measured duration, pace and heart rate against the training an activity would stand
// for. Pace says nothing about the kind on a treadmill, on a climb or in hill training with walking back, so the kind
// is never tested on pace alone. Without heart rate and without paces there is no judgement at all.

import type { SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { PaceRange } from '../running/racePaces';
import { heartRateFor, zoneBpm, type HeartRateBasis } from '../body/heartRateZones';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { logSport, templateSport } from '../history/sports';
import { SHORT_TRAINING_SHARE } from '../today/shortTraining';
import { hasRole } from '../planning/templateRoles';

const WALK_PACE_SEC_KM = 600;
// The easy pace on the screen is rounded to 5 seconds, so a run exactly on its slow end stays a run.
const OWN_EASY_MARGIN_SEC = 5;
// 5 km per hour: from here everybody walks. Between the two limits only a runner whose own easy pace lies there runs.
const ALWAYS_WALK_SEC_KM = 720;
const HARD_HR_MARGIN = 5;
const HARD_PACE_MARGIN_SEC = 30;
// From this climb per km a slow pace is climbing, not walking.
const CLIMB_M_PER_KM = 30;
// Below this distance a pace says nothing.
const MIN_PACE_KM = 0.5;

export interface MeasuredRun {
  minutes: number;
  km?: number;
  avgHr?: number;
  treadmill?: boolean;
  gainM?: number;
  /** The day it was run, for the zones of then. */
  day?: string;
}

export function resolveWatchKindCheck(raw: unknown): boolean {
  return raw !== false;
}

export interface FitContext {
  hr?: HeartRateBasis;
  /** Seconds per km, for the judgement without heart rate and for where walking begins. */
  easyPace?: PaceRange;
  /** Turns a run at walking pace into a walk, and a hard run that is not planned into a tempo run. */
  kindCheck?: boolean;
}

export function paceSecKm(run: MeasuredRun): number | undefined {
  if (run.km === undefined || run.km < MIN_PACE_KM || run.minutes <= 0) return undefined;
  return (run.minutes * 60) / run.km;
}

/** "13:06": minutes and seconds per km. */
export function paceText(secKm: number): string {
  const total = Math.round(secKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// After a slow test the easy pace of racePaces.ts goes past 10:00 per km, and a run at that pace is no walk.
function walkPaceFrom(easyPace: PaceRange | undefined): number {
  if (!easyPace) return WALK_PACE_SEC_KM;
  return Math.min(ALWAYS_WALK_SEC_KM, Math.max(WALK_PACE_SEC_KM, easyPace.slow + OWN_EASY_MARGIN_SEC));
}

/**
 * Pace alone. Ticking off by itself always refuses on this (engine/core/autoTick.ts), also where isWalkLike says no.
 */
export function isWalkPaced(run: MeasuredRun, easyPace?: PaceRange): boolean {
  const pace = paceSecKm(run);
  return pace !== undefined && pace >= walkPaceFrom(easyPace);
}

/** The pace of a walk, with nothing else that explains it: no treadmill and no clear climb. */
export function isWalkLike(run: MeasuredRun, easyPace?: PaceRange): boolean {
  if (!isWalkPaced(run, easyPace) || run.treadmill) return false;
  return !(run.gainM !== undefined && run.km !== undefined && run.gainM / run.km >= CLIMB_M_PER_KM);
}

export interface HardJudgment {
  by: 'hr' | 'pace';
  // Beats per minute, or seconds per km.
  value: number;
  // The limit of easy: the top of zone 2, or the fast side of the easy pace.
  limit: number;
}

/** Undefined means easy, or nothing to judge by. */
export function hardEffort(run: MeasuredRun, ctx: Pick<FitContext, 'hr' | 'easyPace'>): HardJudgment | undefined {
  const zone2 = zoneBpm(2, heartRateFor(ctx.hr, run.day ?? ''));
  if (run.avgHr !== undefined && run.avgHr > 0 && zone2) {
    const value = Math.round(run.avgHr);
    return value > zone2[1] + HARD_HR_MARGIN ? { by: 'hr', value, limit: zone2[1] } : undefined;
  }
  // A treadmill does not measure pace well enough for this judgement.
  const pace = run.treadmill ? undefined : paceSecKm(run);
  if (pace !== undefined && ctx.easyPace) {
    const limit = Math.round(ctx.easyPace.fast);
    return pace < limit - HARD_PACE_MARGIN_SEC ? { by: 'pace', value: Math.round(pace), limit } : undefined;
  }
  return undefined;
}

function hardText(j: HardJudgment): string {
  return j.by === 'hr'
    ? `gemiddeld ${j.value} bpm, zone 2 gaat tot ${j.limit}`
    : `tempo ${paceText(j.value)} per km, rustig is vanaf ${paceText(j.limit)}`;
}

export function isEasyRun(template: SessionTemplate, date: string, program: Program | null | undefined): boolean {
  if (templateSport(template) !== 'running' || hasRole(template, 'test') || hasRole(template, 'race')) return false;
  const intensity = template.baseStressProfile?.intensity;
  if (intensity === 'moderate' || intensity === 'high') return false;
  const plan = buildWorkoutPlan(template, date, program);
  const levels = plan?.timeline.filter((s) => s.kind !== 'strength' && !s.noTarget).map((s) => s.intensity) ?? [];
  // Without a plan with zones (a hill run by feel) the profile of the template decides.
  return levels.length > 0 ? Math.max(...levels) <= 2 : intensity === 'low';
}

export function isShortFor(minutes: number, plannedMinutes: number): boolean {
  return plannedMinutes > 0 && minutes < plannedMinutes * SHORT_TRAINING_SHARE;
}

function measuredOfLog(log: Pick<SessionLog, 'completedDate' | 'durationMinutes' | 'cardioData' | 'outdoorData'>): MeasuredRun {
  const m = log.cardioData ?? log.outdoorData;
  return { minutes: log.durationMinutes, km: m?.distanceKm, avgHr: m?.avgHeartRate, treadmill: m?.environment === 'treadmill', gainM: m?.elevationGainM, day: log.completedDate };
}

export function hardLogOnEasy(
  log: SessionLog,
  template: SessionTemplate,
  program: Program | null | undefined,
  ctx: Pick<FitContext, 'hr' | 'easyPace'>,
): HardJudgment | undefined {
  if (logSport(log) !== 'running' || !isEasyRun(template, log.completedDate, program)) return undefined;
  return hardEffort(measuredOfLog(log), ctx);
}

/**
 * Whether a loose log of a source can stand for this training afterwards. Strength always can: sets from MacroFactor
 * have a length of their own. The link card has no program to pass on, so easy or not comes from the zones of the
 * template.
 */
export function logSizeFits(log: SessionLog, template: SessionTemplate, plannedMinutes: number, easyPace?: PaceRange): boolean {
  if (template.type === 'strength' || log.type === 'strength') return true;
  const run = measuredOfLog(log);
  if (isShortFor(run.minutes, plannedMinutes)) return false;
  // Walking and jogging (role `start_only`) may be at walking pace.
  if (templateSport(template) === 'running' && !hasRole(template, 'start_only') && isEasyRun(template, log.completedDate, null) && isWalkLike(run, easyPace)) return false;
  return true;
}

export type FitIssue =
  | { kind: 'short'; minutes: number; planned: number; name: string }
  | { kind: 'hard'; judgment: HardJudgment; name: string }
  | { kind: 'walk'; pace: number; as: string }
  | { kind: 'hard-loose'; judgment: HardJudgment; as: string }
  | { kind: 'other-fits'; name: string }
  | { kind: 'walk-match'; pace: number };

// A plural gets no article and keeps its own name: "Intervallen", "Heuvelsprints".
function withArticle(name: string): string {
  return /(en|s)$/i.test(name.trim()) ? name : `een ${name.toLowerCase()}`;
}

export function fitIssueText(issue: FitIssue): string {
  switch (issue.kind) {
    case 'walk':
      return `Wandeltempo, ${paceText(issue.pace)} per km: dit wordt ${withArticle(issue.as)}. Was het een loop? Kies dan Andere training.`;
    case 'hard-loose':
      return `Harder dan rustig: ${hardText(issue.judgment)}. Dit wordt ${withArticle(issue.as)}.`;
    case 'short':
      return `Kort voor ${issue.name.toLowerCase()}: ${issue.minutes} van ${issue.planned} min. Hoort hij er niet bij, kies dan Andere training.`;
    case 'hard':
      return `Harder dan gepland: ${hardText(issue.judgment)}.`;
    case 'walk-match':
      return `Wandeltempo, ${paceText(issue.pace)} per km. Hoort hij er niet bij, kies dan Andere training.`;
    case 'other-fits':
      return `Een andere activiteit van die dag past beter bij ${issue.name.toLowerCase()}.`;
  }
}

export function wholeMinutes(sec: number): number {
  return Math.max(1, Math.round(sec / 60));
}
