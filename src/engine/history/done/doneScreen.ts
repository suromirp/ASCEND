// The screen after one training: the parts put together, in the order you ask yourself the questions. Reads only.

import type { Program } from '../../../models/program';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { SessionLog, SessionTemplate } from '../../../models/training';
import type { RunDetail } from '../../../models/runDetail';
import { flatChoice } from '../../../data/modalities';
import { doneText as text } from '../../../text/doneScreen';
import { formatShortDayNL } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { zoneBpm, type HeartRateSettings } from '../../body/heartRateZones';
import { hasSignificantPain } from '../../body/pain';
import { buildWorkoutPlan, type WorkoutPlan } from '../../forge/session/workoutPlan';
import { hasRole } from '../../planning/templateRoles';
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
import { askedDone, type AskedInput } from './doneAsked';
import { doneChart } from './doneChart';
import { doneFigures, doneRepeats, doneZones, zoneSecondsOf } from './doneFigures';
import type { DoneScreen, LinePhase } from './doneModel';
import { doneRoad } from './doneRoad';
import { doneSets } from './doneSets';
import { doneCoachNote, doneTomorrow } from './doneTomorrow';
import { doneVerdict } from './doneVerdict';

/** Where the series of the watch stands: not asked for, on its way, not in time, not there because the watch only gave
 * totals, or not there because nothing could be asked. */
export type SeriesState = 'idle' | 'asking' | 'failed' | 'totals' | 'none';

export interface DoneScreenInput extends Omit<CompletionInputs, 'logIds' | 'milestoneTitle'> {
  log: SessionLog;
  /** The name as the moment calls it. */
  title: string;
  coachNote?: string;
  program: Program | null | undefined;
  strategies: readonly StrengthProgramStrategy[];
  hr: HeartRateSettings | undefined;
  judge: EasyJudge;
  settings: AskedInput['settings'];
  /** The easy pace of the plan. */
  easyPace: PaceRange | undefined;
  detailsOn: boolean;
  series: SeriesState;
  /** The test still waits for "Telt mee". */
  testWaits: boolean;
  /** A done training opened again later. */
  lookBack?: boolean;
}

// A newer run of the same template or kind: then the advice for next time may be out of date.
function hasNewer(log: SessionLog, { logs, templates }: DoneScreenInput): boolean {
  const kind = runKindOf(log, templates);
  return logs.some((l) => l.id !== log.id
    && (l.completedDate > log.completedDate || (l.completedDate === log.completedDate && l.completedAt > log.completedAt))
    && (l.templateId === log.templateId || (kind !== 'other' && logSport(l) === 'running' && runKindOf(l, templates) === kind)));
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

// Under this distance whole kilometres are too coarse: 400 m would be 0 km.
const WHOLE_KM_FROM = 3;

function nextTile(next: NextTime | undefined, name: string, zone: number | undefined): DoneScreen['next'] {
  if (!next) return undefined;
  const km = next.fromM / 1000;
  const why = next.kind === 'drift'
    ? text.next.drift(formatNumberNL(km, km < WHOLE_KM_FROM ? 1 : 0), zone ?? 2)
    : text.next.fastStart(paceText(next.firstPace ?? 0), paceText(next.lastPace ?? 0));
  return { title: text.next.title(name), headline: text.next.headline(paceText(next.startPace)), text: why };
}

function phaseOf(log: SessionLog, hasChart: boolean, detailsOn: boolean, series: SeriesState): LinePhase {
  if (hasChart) return 'ready';
  if (series === 'failed') return 'failed';
  return series !== 'none' && series !== 'totals' && awaitsLine(log, detailsOn) ? 'loading' : 'none';
}

// The watch was asked for this training and had no series.
function onlyTotals(log: SessionLog, series: SeriesState): boolean {
  const { km, minutes } = testTotals(log);
  return series === 'totals' || (!!log.externalId && log.runDetailTried === runDetailFingerprint(km, minutes));
}

function whyLess(log: SessionLog, line: LinePhase, detailsOn: boolean, fromWatch: boolean, series: SeriesState): string | undefined {
  const outdoors = logSport(log) === 'running' || isWalkOrTripLog(log);
  if (line !== 'none' || !outdoors) return undefined;
  if (!fromWatch) return text.noWatch;
  // With the details switched off, or a source that is not connected, nobody knows what the watch has.
  return detailsOn && onlyTotals(log, series) ? text.onlyTotals : undefined;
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

  const pain = hasSignificantPain(log);
  const zoneTop = zone === 2 ? bpm?.[1] : undefined;
  const outdated = !!input.lookBack && isRun && hasNewer(log, input);
  const next = isRun && !outdated
    ? nextTime({ kind, rd, paceSecKm: logNumbers(log).paceSecKm, zoneTop, band: input.easyPace, pain })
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
  const asked = log.type === 'strength' ? askedDone(input) : undefined;
  const sets = log.type === 'strength' ? doneSets(log, input.logs, asked) : [];
  const figures = doneFigures(log);
  const lessData = whyLess(log, line, input.detailsOn, figures.fromWatch, input.series);
  const repeats = kind === 'blocks' ? doneRepeats(rd?.laps) : undefined;
  const verdict = line === 'loading' ? { tone: 'waiting' as const, ...text.waiting } : doneVerdict({
    log, template, kind, hr, judge: input.judge, laps: rd?.laps, sets, repeats,
    asked,
    uphill: !!template && (hasRole(template, 'hills') || hasRole(template, 'descent')) && !flatChoice(template.id, (log.outdoorData ?? log.cardioData)?.modality),
    testWaits: input.testWaits, plannedMinutes,
    easyZone: zone === 2 ? 2 : undefined,
    zones: seconds,
    plannedRepeats: planned ? plan?.repeats : undefined,
    plannedClimbM: planned && template && plannedMinutes !== undefined ? askedClimb(template.id, step?.elevationGainM ?? template.outdoorTarget?.targetElevationM, plannedMinutes) : undefined,
    plannedPackKg: planned ? step?.backpackKg ?? template?.outdoorTarget?.backpackWeightKg : undefined,
  });
  const coachNote = doneCoachNote(input.coachNote, { ...input, model: input.settings.strengthModel });
  return {
    ...(coachNote ? { coachNote } : {}),
    eyebrow: text.eyebrow(formatShortDayNL(log.completedDate)),
    title: input.title,
    verdict,
    line,
    chart,
    figures,
    lessData,
    zones: doneZones(seconds, zone),
    repeats,
    ...(sets.length > 0 ? { sets } : {}),
    next: nextTile(next, input.title, zone),
    nextWaits: line === 'loading' && isRun && !outdated && !pain && (kind === 'blocks' || ((kind === 'easy' || kind === 'long') && zoneTop !== undefined)),
    road: doneRoad({ ...input, model: input.settings.strengthModel }),
    tomorrow: doneTomorrow({ ...input, model: input.settings.strengthModel }),
  };
}
