// The screen after one training: the parts put together, in the order you ask yourself the questions. Reads only.

import type { Program } from '../../../models/program';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { SessionLog, SessionTemplate } from '../../../models/training';
import type { RunDetail } from '../../../models/runDetail';
import { doneText as text } from '../../../text/doneScreen';
import { formatShortDayNL } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { zoneBpm, type HeartRateSettings } from '../../body/heartRateZones';
import { hasSignificantPain } from '../../body/pain';
import { buildWorkoutPlan, type WorkoutPlan } from '../../forge/session/workoutPlan';
import { progressionTarget } from '../../planning/programProgression';
import { plannedMinutesOf } from '../../planning/substitutions';
import { testTotals } from '../../running/bestEffort';
import { isStaleRunDetail, isUsableRunDetail, runDetailFingerprint } from '../../running/detail/buildRunDetail';
import { runKindOf, type RunKind } from '../../running/detailView/runKind';
import type { EasyJudge } from '../../running/easyRunVerdict';
import { askedClimb } from '../../running/ladderHikes';
import { nextTime, type NextTime } from '../../running/nextTime';
import type { PaceRange } from '../../running/racePaces';
import { logNumbers, paceText, type CompletionInputs } from '../completionSummary';
import { isWalkOrTripLog, logSport } from '../sports';
import { doneChart } from './doneChart';
import { doneFigures, doneRepeats, doneZones, zoneSecondsOf } from './doneFigures';
import type { DoneScreen, LinePhase } from './doneModel';
import { doneRoad } from './doneRoad';
import { doneSets } from './doneSets';
import { doneTomorrow } from './doneTomorrow';
import { doneVerdict } from './doneVerdict';

/** Where the series of the watch stands: not asked for, on its way, not in time, or never to come. */
export type SeriesState = 'idle' | 'asking' | 'failed' | 'none';

export interface DoneScreenInput extends Omit<CompletionInputs, 'logIds' | 'milestoneTitle'> {
  log: SessionLog;
  /** The name as the moment calls it. */
  title: string;
  program: Program | null | undefined;
  strategies: readonly StrengthProgramStrategy[];
  hr: HeartRateSettings | undefined;
  judge: EasyJudge;
  /** The easy pace of the plan. */
  easyPace: PaceRange | undefined;
  detailsOn: boolean;
  series: SeriesState;
  /** The test still waits for "Telt mee". */
  testWaits: boolean;
}

function usableDetail(log: SessionLog): RunDetail | undefined {
  const { km, minutes } = testTotals(log);
  return isUsableRunDetail(log.runDetail) && !isStaleRunDetail(log.runDetail, km, minutes) ? log.runDetail : undefined;
}

/** Whether the series of the watch can still give this log its chart. */
export function awaitsLine(log: SessionLog, detailsOn: boolean): boolean {
  if (!detailsOn || !log.externalId || log.trim || !(logSport(log) === 'running' || isWalkOrTripLog(log)) || usableDetail(log)) return false;
  const { km, minutes } = testTotals(log);
  return log.runDetailTried !== runDetailFingerprint(km, minutes);
}

// Hills and fartlek have no role of their own, but their plan is made of repeats.
function kindOf(log: SessionLog, { templates }: DoneScreenInput, plan: WorkoutPlan | undefined): RunKind {
  const kind = runKindOf(log, templates);
  const repeats = plan?.items.some((i) => 'repeat' in i && i.steps.some((s) => s.kind === 'work'));
  return kind === 'other' && repeats ? 'blocks' : kind;
}

// The zone of the work this training is about. A step paced by talking or without a target has none, and a test or a
// race is run on what you have.
function targetZone(plan: WorkoutPlan | undefined, kind: RunKind): number | undefined {
  if (kind === 'test' || kind === 'race') return undefined;
  const steps = (plan?.timeline ?? []).filter((s) => !s.noTarget && !s.byTalking && s.kind !== 'warmup' && s.kind !== 'cooldown' && s.kind !== 'recover');
  if (steps.length === 0) return undefined;
  if (kind === 'blocks') return Math.max(...steps.map((s) => s.intensity));
  return steps.reduce((a, b) => (b.seconds > a.seconds ? b : a)).intensity;
}

function nextTile(next: NextTime | undefined, name: string, zone: number | undefined): DoneScreen['next'] {
  if (!next) return undefined;
  const why = next.kind === 'drift'
    ? text.next.drift(formatNumberNL(next.fromM / 1000, 0), zone ?? 2)
    : text.next.fastStart(paceText(next.firstPace ?? 0), paceText(next.lastPace ?? 0));
  return { title: text.next.title(name), headline: text.next.headline(paceText(next.startPace)), text: why };
}

function phaseOf(log: SessionLog, hasChart: boolean, detailsOn: boolean, series: SeriesState): LinePhase {
  if (hasChart) return 'ready';
  if (series === 'failed') return 'failed';
  return series !== 'none' && awaitsLine(log, detailsOn) ? 'loading' : 'none';
}

function whyLess(log: SessionLog, line: LinePhase, detailsOn: boolean, fromWatch: boolean): string | undefined {
  const outdoors = logSport(log) === 'running' || isWalkOrTripLog(log);
  if (line !== 'none' || !outdoors) return undefined;
  if (!fromWatch) return text.noWatch;
  // With the details switched off there is no chart because you chose so.
  return detailsOn ? text.onlyTotals : undefined;
}

export function doneScreen(input: DoneScreenInput): DoneScreen {
  const { log, templates, program, hr, plannedSessions } = input;
  const template: SessionTemplate | undefined = templates.find((t) => t.id === log.templateId);
  const planned = plannedSessions.find((s) => s.id === log.plannedSessionId);
  const date = planned?.scheduledDate ?? log.completedDate;
  const isRun = logSport(log) === 'running';
  const isHike = isWalkOrTripLog(log);
  const plan = template && (isRun || isHike) ? buildWorkoutPlan(template, date, program) : undefined;
  const kind = isRun ? kindOf(log, input, plan) : 'other';
  const zone = targetZone(plan, kind);
  const bpm = zone !== undefined ? zoneBpm(zone as 1 | 2 | 3 | 4, hr) : undefined;
  const rd = isRun || isHike ? usableDetail(log) : undefined;
  const step = template && isHike ? progressionTarget(template, program, date)?.step : undefined;
  const plannedMinutes = planned && template ? plannedMinutesOf(planned, template, program) : undefined;

  const next = isRun
    ? nextTime({ kind, rd, paceSecKm: logNumbers(log).paceSecKm, zoneTop: zone === 2 ? bpm?.[1] : undefined, band: input.easyPace, pain: hasSignificantPain(log) })
    : undefined;
  const chart = rd && doneChart({
    rd,
    ...(zone !== undefined && bpm ? { zone: { zone, bpm } } : {}),
    warnAbove: kind !== 'blocks',
    paceEnds: isRun && kind !== 'blocks',
    ...(next ? { shade: next } : {}),
  });
  const line = phaseOf(log, !!chart, input.detailsOn, input.series);
  const seconds = isRun || isHike ? zoneSecondsOf(log, hr) : undefined;
  const sets = log.type === 'strength' ? doneSets(log, input.logs) : [];
  const figures = doneFigures(log);
  const lessData = whyLess(log, line, input.detailsOn, figures.fromWatch);
  const verdict = line === 'loading' ? { tone: 'waiting' as const, ...text.waiting } : doneVerdict({
    log, template, kind, hr, judge: input.judge, laps: rd?.laps, sets, testWaits: input.testWaits, plannedMinutes,
    easyZone: zone === 2 ? 2 : undefined,
    zones: seconds,
    plannedRepeats: planned ? plan?.repeats : undefined,
    plannedClimbM: planned && template && plannedMinutes !== undefined ? askedClimb(template.id, step?.elevationGainM ?? template.outdoorTarget?.targetElevationM, plannedMinutes) : undefined,
    plannedPackKg: planned ? step?.backpackKg ?? template?.outdoorTarget?.backpackWeightKg : undefined,
  });
  return {
    eyebrow: text.eyebrow(formatShortDayNL(log.completedDate)),
    title: input.title,
    verdict,
    line,
    chart,
    figures,
    lessData,
    zones: doneZones(seconds, zone),
    repeats: kind === 'blocks' ? doneRepeats(rd?.laps) : undefined,
    ...(sets.length > 0 ? { sets } : {}),
    next: nextTile(next, input.title, zone),
    road: doneRoad(input),
    tomorrow: doneTomorrow(input),
  };
}
