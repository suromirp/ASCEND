// The fixed calibration walk: every six or eight weeks the same route or stairwell with the same
// pack at an easy pace. Not a validated test but an honest compass: climbing pace, heart rate
// rise from first to last part (durability, Maunder et al. 2021) and legs the morning after.
// Proposed with Akkoord, never silent; the outcome is read only.

import type { Advice } from '../today/adviceShared';
import type { MorningCheckIn, LegFeeling } from '../../models/checkIn';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { TrainingGoal } from '../../models/goals';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import { addDays, daysBetween, formatWeekdayDateNL, isoWeekday, mondayOfWeek, weekDates, weekdayOf } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { formatNumberNL } from '../../utils/number';
import { dayRules, mayPropose } from '../week/dayRules';
import { dayTakes } from '../week/openDays';
import { descentClockContext, type DescentTrip } from './descentClock';
import type { Ladder } from '../goals/mainGoal';
import { isOnOwnNumbers } from '../running/runClimb';
import { climbsOf, isUnavailable, NOISE } from '../running/runMetrics';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { countedBudget } from '../week/timeBudget';

export const CALIBRATION_TEMPLATE_ID = 'tpl_ijktocht';
export const CALIBRATION_RULE = 'IJKTOCHT';
// Two weeks to find a free day, since the timing is not tight.
const LOOK_AHEAD_DAYS = 14;
// No measurement in the two weeks before a mountain goal or trek; the taper and descent clock
// count then.
const TRIP_CLEAR_DAYS = 14;
// A test needs fresh legs, so no walk in the three days before it.
const TEST_CLEAR_DAYS = 3;
// Nothing extra in the week before a race.
const RACE_CLEAR_DAYS = 7;
// After "Liever niet" or "Begrepen" the walk stays quiet this long from the day of the answer.
export const DECLINE_QUIET_DAYS = 14;
// A difference in heart rise below this is noise (our own limit).
const HEART_NOISE_BPM = 3;
// Heart rate counts from this coverage, the same limit as driftOf.
const HEART_COVERAGE_PCT = 80;
// When two walks are no longer comparable: pack, distance, climb, temperature.
const PACK_DIFF_KG = 1;
const ROUTE_DIFF_PCT = 10;
const GAIN_DIFF_PCT = 15;
const TEMP_DIFF_C = 8;

// The setting "IJktocht": every six weeks (the advice), eight, or off. Anything invalid reads as
// the advice.
export type CalibrationHikeMode = 'zes' | 'acht' | 'uit';
export function resolveCalibrationHike(value: unknown): CalibrationHikeMode {
  return value === 'acht' || value === 'uit' ? value : 'zes';
}
export const calibrationIntervalDays = (mode: CalibrationHikeMode): number => (mode === 'acht' ? 56 : 42);

export interface CalibrationContext {
  intervalDays: number;
  // Mountain goals and treks to come, earliest first (the same list as the descent clock).
  trips: DescentTrip[];
}

// Whether it is on and how often. Only with a mountain goal or trek, as the descent clock.
export function calibrationContext(mode: unknown, goals: readonly TrainingGoal[], milestones: Ladder, leave: readonly LeavePeriod[] | undefined, today: string): CalibrationContext | undefined {
  const resolved = resolveCalibrationHike(mode);
  if (resolved === 'uit') return undefined;
  const mountain = descentClockContext('advies', goals, milestones, leave, today);
  if (!mountain) return undefined;
  return { intervalDays: calibrationIntervalDays(resolved), trips: mountain.trips };
}

// Only a log on the calibration template counts: one you logged, a watch walk linked to a
// planned calibration walk, or one you saved as such. A loose walk that happens to look like it
// never counts; ASCEND does not guess silently what was a measurement.
const isCalibrationLog = (l: SessionLog) => l.templateId === CALIBRATION_TEMPLATE_ID && !!l.completedDate;

// The calibration walks up to `today`, oldest first.
export function calibrationLogs(logs: readonly SessionLog[], today?: string): SessionLog[] {
  return logs.filter((l) => isCalibrationLog(l) && (!today || l.completedDate <= today))
    .sort((a, b) => a.completedDate.localeCompare(b.completedDate) || (a.completedAt ?? '').localeCompare(b.completedAt ?? ''));
}

export interface CalibrationAdviceInput {
  today: string;
  logs: readonly SessionLog[];
  plannedSessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  context: CalibrationContext | undefined;
  respondedIds: ReadonlySet<string>;
  answeredOn?: Readonly<Record<string, string>>;
  leave?: LeavePeriod[];
  illnessEpisodes?: IllnessEpisode[];
  // Your fixed rest day, 1 (Monday) to 7 (Sunday).
  restDay?: number;
  // Days another proposal of today fills (also the descent clock).
  taken?: ReadonlySet<string>;
  program?: Program | null;
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>;
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'];
}

// Long or heavy: the week's long training, heavy legs, a hard run, a test or a race.
const demanding = (t: SessionTemplate) => hasRole(t, 'long') || isLegHeavyTemplate(t) || isHardRun(t) || isTestOrRace(t) || (t.type === 'hiking' && t.durationVariants.full >= 90);

// The first free day from `from` to `until`, weekend first (time for your fixed route). Only a
// free day, because the measurement needs fresh legs: not on the rest day, holiday or trek, no
// demanding day around it, not before a test or race or trek, keeping a training free day and
// within the time budget.
export function findCalibrationDay(input: CalibrationAdviceInput, from: string, until: string): string | undefined {
  const { today, plannedSessions, logs } = input;
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const template = byId.get(CALIBRATION_TEMPLATE_ID);
  if (!template) return undefined;
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const standing = plannedSessions.filter((s) => s.status !== 'skipped' && s.scheduledDate >= today && !logged.has(s.id));
  const rowsOn = (day: string) => standing.filter((s) => s.scheduledDate === day);
  const templatesOn = (day: string): SessionTemplate[] => [
    ...rowsOn(day).map((s) => byId.get(s.templateId)),
    ...logs.filter((l) => l.completedDate === day).map((l) => byId.get(l.templateId)),
  ].filter((t): t is SessionTemplate => !!t);
  const busy = (day: string) => rowsOn(day).length > 0 || logs.some((l) => l.completedDate === day);
  const trains = (day: string) => rowsOn(day).some((s) => byId.get(s.templateId)?.type !== 'recovery') || logs.some((l) => l.completedDate === day && l.type !== 'recovery');
  const rules = dayRules({ today, leave: input.leave, illness: input.illnessEpisodes });
  const trips = input.context?.trips ?? [];

  const fits = (day: string): boolean => {
    if (busy(day)) return false;
    if (!dayTakes(day, template) || (input.restDay && isoWeekday(day) === input.restDay)) return false;
    if (rules.holds(day, 'off', 'trek', 'light') || rules.ill(day)) return false;
    // Also no planned stairs or descent next to it, as with two proposals.
    if ([...templatesOn(addDays(day, -1)), ...templatesOn(addDays(day, 1))].some((t) => demanding(t) || hasRole(t, 'descent'))) return false;
    const ahead = (n: number) => Array.from({ length: n }, (_, i) => templatesOn(addDays(day, i + 1))).flat();
    if (ahead(TEST_CLEAR_DAYS).some((t) => isTestOrRace(t)) || ahead(RACE_CLEAR_DAYS).some((t) => hasRole(t, 'race'))) return false;
    if (trips.some((t) => day <= t.date && daysBetween(day, t.date) < TRIP_CLEAR_DAYS)) return false;
    if ([addDays(day, -1), day, addDays(day, 1)].some((d) => input.taken?.has(d))) return false;
    if (!weekDates(mondayOfWeek(day)).some((d) => d !== day && d >= today && !trains(d))) return false;
    if (countedBudget(input.dailyTimeBudget, weekdayOf(day))) {
      const week = standing.filter((s) => mondayOfWeek(s.scheduledDate) === mondayOfWeek(day));
      if (!dayHasRoomFor(day, template, week, byId, input.program, input.dailyTimeBudget, input.sameDayPairingPreference, today)) return false;
    }
    return true;
  };
  const days: string[] = [];
  for (let day = from; day <= until; day = addDays(day, 1)) days.push(day);
  const weekend = (d: string) => isoWeekday(d) >= 6;
  return days.find((d) => weekend(d) && fits(d)) ?? days.find((d) => !weekend(d) && fits(d));
}

const WHY = 'Een ijktocht is geen gevalideerde test, wel een eerlijk kompas: zelfde route, zelfde rugzak, zelfde rustige tempo. Je ziet je klimtempo, hoe je benen de ochtend erna zijn en hoeveel je hartslag aan het eind oploopt. Dat laatste zegt het meest: hoe goed je het volhoudt als je al moe bent. Een trappenhuis is vaak de beste route. Liep je hem zonder dat hij gepland stond, kies dan bij je tocht van het horloge Andere training en IJktocht. Een gewone wandeling telt nooit vanzelf. Het voorstel kiest een vrije dag, liefst in het weekend, zonder iets langs of zwaars de dag ervoor of erna en niet in de twee weken voor je doel. Zonder Akkoord verandert er niets.';

function addProposal(title: string, day: string, template: SessionTemplate, reason: string): PlanChangeProposal {
  const item: PlanChangeItem = {
    action: 'add', newSessionDraft: { templateId: template.id, scheduledDate: day, weekStartDate: mondayOfWeek(day) },
    reason, generatedBy: ['engine/ijktocht.ts', CALIBRATION_RULE],
  };
  return {
    id: makeId('planchange'), trigger: 'new_training_data', issue: title, changes: [item], alternatives: [],
    consequences: `${template.name} staat op ${formatWeekdayDateNL(day)}.`, explanation: WHY, createdAt: new Date().toISOString(),
  };
}

const weeksText = (days: number) => `${Math.round(days / 7)} weken`;

// The line and the proposal, at most one advice.
export function calibrationAdvice(input: CalibrationAdviceInput): Advice[] {
  const { today, context } = input;
  if (!context) return [];
  const template = input.templates.find((t) => t.id === CALIBRATION_TEMPLATE_ID);
  if (!template) return [];
  // Ill or just recovered: recover first. On holiday without training: quiet until you are back.
  if (!mayPropose(today, input.illnessEpisodes)) return [];
  if (dayRules({ today, leave: input.leave }).holds(today, 'off')) return [];
  // Without logs ASCEND knows nothing and says nothing.
  const done = input.logs.filter((l) => !!l.completedDate && l.completedDate <= today);
  if (done.length === 0) return [];
  const last = calibrationLogs(input.logs, today).at(-1)?.completedDate;
  if (last && daysBetween(last, today) < context.intervalDays) return [];
  // A planned calibration walk needs no proposal.
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  if (input.plannedSessions.some((s) => s.templateId === CALIBRATION_TEMPLATE_ID && s.status !== 'skipped' && s.scheduledDate >= today && !logged.has(s.id))) return [];

  // One id per round: after the previous walk or the baseline. Your answer keeps it quiet two
  // weeks from that day, then the advice gets a new id with the day it may return.
  const base = `ijktocht:${last ?? 'nul'}`;
  const mine = (key: string) => key === base || key.startsWith(`${base}:`);
  const answered = Object.entries(input.answeredOn ?? {}).filter(([key]) => mine(key)).map(([, date]) => date).sort().at(-1);
  if (answered && daysBetween(answered, today) < DECLINE_QUIET_DAYS) return [];
  // An answer without a day: quiet until the next walk, because when the two weeks end is
  // unknown.
  if (!answered && [...input.respondedIds].some(mine)) return [];
  const id = answered ? `${base}:${addDays(answered, DECLINE_QUIET_DAYS)}` : base;
  if (input.respondedIds.has(id)) return [];

  const title = last ? 'Tijd voor je ijktocht' : 'Een nulmeting voor de berg';
  const fact = last
    ? `Je laatste ijktocht was ${formatWeekdayDateNL(last)}, ${weeksText(daysBetween(last, today))} geleden.`
    : 'Nog geen ijktocht in je logs. De eerste is je nulmeting: daar vergelijk je de volgende mee.';
  const brief = last ? `IJktocht, ${weeksText(daysBetween(last, today))} na de vorige` : 'Nulmeting voor de berg';
  const again = formatWeekdayDateNL(addDays(today, DECLINE_QUIET_DAYS));
  const minutes = template.durationVariants.full;
  const day = findCalibrationDay(input, addDays(today, 1), addDays(today, LOOK_AHEAD_DAYS));
  if (!day) {
    const lead = `${fact} De komende twee weken is er geen vrije dag die past.`;
    const effect = `${lead} Loop hem zelf op een rustige dag: je vaste route of trappenhuis, dezelfde rugzak, rustig tempo. Na Begrepen komt de vraag op zijn vroegst op ${again} terug.`;
    return [{ id, trigger: 'plan_update', ruleId: CALIBRATION_RULE, title, effect, lead, brief, why: WHY, priority: 1 }];
  }
  const lead = `${fact} Op ${formatWeekdayDateNL(day)} past hij op een vrije dag.`;
  const effect = `Met Akkoord staat ${template.name} (${minutes} minuten) op ${formatWeekdayDateNL(day)}: je vaste route of trappenhuis, dezelfde rugzak, rustig tempo. Met Liever niet blijft je week zoals hij is en komt de vraag op zijn vroegst op ${again} terug.`;
  const proposal = addProposal(title, day, template, last ? 'Je vaste ijktocht: zes of acht weken na de vorige.' : 'Je eerste ijktocht, de nulmeting voor de berg.');
  return [{ id, trigger: 'plan_update', ruleId: CALIBRATION_RULE, title, effect, lead, brief, why: WHY, priority: 1, proposal }];
}

export interface CalibrationReading {
  logId: string;
  date: string;
  // Metres per hour. 'klimmen' counts only the watch climbs, 'geheel' the whole walk. Only the
  // same kind compares. With 'geheel' `time` says which: moving time or log duration including
  // pauses; `perTotal` is always over the duration, so walks with different time still compare
  // like with like.
  climb?: { metresPerHour: number; basis: 'klimmen' } | { metresPerHour: number; basis: 'geheel'; time: 'beweging' | 'totaal'; perTotal?: number };
  // Mean heart rate in the first and last third of moving time.
  heart?: { first: number; last: number; rise: number };
  legs?: LegFeeling;
  packKg?: number;
  distanceKm?: number;
  gainM?: number;
  tempC?: number;
  // Log duration in minutes, and whether it was the short (45) or full (60) walk.
  minutes: number;
  length: 'kort' | 'volledig';
}

// Own numbers put back: the profile of the source no longer speaks for the walk.
const profileOf = (log: SessionLog) => (isOnOwnNumbers(log) ? undefined : log.detail);

function heartThirds(log: SessionLog): CalibrationReading['heart'] {
  const d = profileOf(log);
  if (!d || d.quality.heartRateCoveragePct < HEART_COVERAGE_PCT || d.movingSec <= 0) return undefined;
  const third = d.movingSec / 3;
  let t = 0;
  const acc = [{ sec: 0, beats: 0 }, { sec: 0, beats: 0 }, { sec: 0, beats: 0 }];
  for (const s of d.slices) {
    const part = Math.min(2, Math.floor((t + s.sec / 2) / third));
    t += s.sec;
    if (s.heartRate === undefined) continue;
    acc[part].sec += s.sec;
    acc[part].beats += s.heartRate * s.sec;
  }
  if (acc[0].sec <= 0 || acc[2].sec <= 0) return undefined;
  const first = acc[0].beats / acc[0].sec;
  const last = acc[2].beats / acc[2].sec;
  return { first, last, rise: last - first };
}

function climbOf(log: SessionLog): CalibrationReading['climb'] {
  const detail = profileOf(log);
  const climbs = climbsOf(detail);
  if (!isUnavailable(climbs) && climbs.length > 0) {
    const metres = climbs.reduce((n, c) => n + c.metres, 0);
    const sec = climbs.reduce((n, c) => n + c.sec, 0);
    if (sec > 0) return { metresPerHour: (metres / sec) * 3600, basis: 'klimmen' };
  }
  const o = log.outdoorData ?? log.cardioData;
  const gain = o && !o.estimatedElevation ? o.elevationGainM : undefined;
  if (!gain || gain <= 0) return undefined;
  const total = o?.durationMinutes ?? log.durationMinutes;
  const perTotal = total && total > 0 ? (gain / total) * 60 : undefined;
  const moving = detail && detail.movingSec > 0 ? detail.movingSec / 60 : undefined;
  if (moving) return { metresPerHour: (gain / moving) * 60, basis: 'geheel', time: 'beweging', ...(perTotal !== undefined ? { perTotal } : {}) };
  if (perTotal !== undefined) return { metresPerHour: perTotal, basis: 'geheel', time: 'totaal', perTotal };
  return undefined;
}

// Halfway between the short (45) and full (60) walk; shorter is short.
const SHORT_FULL_SPLIT_MIN = 52.5;
function lengthOf(log: SessionLog): CalibrationReading['length'] {
  if (log.variant === 'short' || log.variant === 'minimum') return 'kort';
  if (log.variant === 'full') return 'volledig';
  return log.durationMinutes < SHORT_FULL_SPLIT_MIN ? 'kort' : 'volledig';
}

// Two like climbing paces: same kind and, over the whole walk, the same time. If one only has
// duration with pauses, both use it.
function comparableClimb(a: CalibrationReading['climb'], b: CalibrationReading['climb']): { now: number; before: number; total: boolean } | undefined {
  if (!a || !b || a.basis !== b.basis) return undefined;
  if (a.basis === 'klimmen' || b.basis === 'klimmen') return { now: a.metresPerHour, before: b.metresPerHour, total: false };
  if (a.time === b.time) return { now: a.metresPerHour, before: b.metresPerHour, total: a.time === 'totaal' };
  if (a.perTotal !== undefined && b.perTotal !== undefined) return { now: a.perTotal, before: b.perTotal, total: true };
  return undefined;
}

// What one walk showed. Legs come from the morning check the day after.
export function readCalibration(log: SessionLog, checkIns: readonly MorningCheckIn[] | undefined): CalibrationReading {
  const next = addDays(log.completedDate, 1);
  const legs = checkIns?.find((c) => c.date === next)?.legs;
  const o = log.outdoorData ?? log.cardioData;
  return {
    logId: log.id,
    date: log.completedDate,
    ...(climbOf(log) ? { climb: climbOf(log) } : {}),
    ...(heartThirds(log) ? { heart: heartThirds(log) } : {}),
    ...(legs ? { legs } : {}),
    ...(log.outdoorData?.backpackWeightKg !== undefined ? { packKg: log.outdoorData.backpackWeightKg } : {}),
    ...(o?.distanceKm !== undefined ? { distanceKm: o.distanceKm } : {}),
    ...(o?.elevationGainM !== undefined && !o.estimatedElevation ? { gainM: o.elevationGainM } : {}),
    ...(log.detail?.conditions?.tempC !== undefined ? { tempC: log.detail.conditions.tempC } : {}),
    minutes: log.durationMinutes,
    length: lengthOf(log),
  };
}

interface CalibrationLine {
  head: string;
  text: string;
}

export interface CalibrationView {
  // The short value in the row of "Je stand".
  row: string;
  latest: CalibrationReading;
  previous?: CalibrationReading;
  // Climbing pace, late heart rate and legs the day after: always three, also when unknown.
  lines: CalibrationLine[];
  // What makes the comparison less certain (other pack, route or temperature).
  caveats: string[];
}

const LEG_RANK: Record<LegFeeling, number> = { fris: 0, stijf: 1, spierpijn: 2, flink: 3 };
const LEG_WORD: Record<LegFeeling, string> = { fris: 'fris', stijf: 'stijf', spierpijn: 'spierpijn', flink: 'flinke spierpijn' };
const n0 = (x: number) => formatNumberNL(Math.round(x), 0);
const pctDiff = (a: number, b: number) => (b === 0 ? 0 : (Math.abs(a - b) / b) * 100);

// The last walk against the previous, in three lines. Without a walk the row is absent.
export function calibrationView(logs: readonly SessionLog[], checkIns: readonly MorningCheckIn[] | undefined, today?: string): CalibrationView | undefined {
  const all = calibrationLogs(logs, today);
  const lastLog = all.at(-1);
  if (!lastLog) return undefined;
  const latest = readCalibration(lastLog, checkIns);
  const prevLog = all.at(-2);
  const previous = prevLog ? readCalibration(prevLog, checkIns) : undefined;
  const when = (r: CalibrationReading) => formatWeekdayDateNL(r.date);

  // Climbing pace.
  let climbWord: 'sneller' | 'gelijk' | 'trager' | undefined;
  let climbText: string;
  const pair = comparableClimb(latest.climb, previous?.climb);
  if (!latest.climb) climbText = 'Niet bekend: deze ijktocht heeft geen hoogtemeters.';
  else if (!pair) {
    climbText = `${n0(latest.climb.metresPerHour)} m per uur${latest.climb.basis === 'geheel' ? ' over de hele tocht' : ' op de klimmen'}.${previous ? (previous.climb ? ' De vorige is anders gemeten, dus niet te vergelijken.' : ' De vorige had geen hoogtemeters.') : ''}`;
  } else {
    const change = ((pair.now - pair.before) / pair.before) * 100;
    climbWord = Math.abs(change) < NOISE.climbPct ? 'gelijk' : change > 0 ? 'sneller' : 'trager';
    const word = climbWord === 'gelijk' ? 'Gelijk' : climbWord === 'sneller' ? 'Sneller' : 'Trager';
    const basis = pair.total ? ' Allebei over de hele tijd, met pauzes.' : '';
    climbText = `${word}: ${n0(pair.now)} m per uur, vorige keer ${n0(pair.before)}.${basis}${climbWord === 'gelijk' ? ` Een verschil onder ${NOISE.climbPct} procent is ruis.` : ''}`;
  }

  // Heart rate in the last third against the first.
  let heartWord: 'minder' | 'gelijk' | 'meer' | undefined;
  let heartText: string;
  const beats = (n: number) => `${n0(n)} ${Math.round(n) === 1 ? 'slag' : 'slagen'}`;
  const riseText = (h: NonNullable<CalibrationReading['heart']>) => (Math.round(h.rise) === 0 ? 'even hoog als' : Math.round(h.rise) > 0 ? `${beats(h.rise)} hoger dan` : `${beats(-h.rise)} lager dan`);
  if (!latest.heart) heartText = 'Niet bekend: deze ijktocht heeft geen hartslag die de hele tocht meeliep.';
  else if (!previous?.heart) heartText = `In het laatste deel ${riseText(latest.heart)} in het eerste.${previous ? ' De vorige had geen hartslag om mee te vergelijken.' : ''}`;
  else {
    const diff = latest.heart.rise - previous.heart.rise;
    heartWord = Math.abs(diff) < HEART_NOISE_BPM ? 'gelijk' : diff < 0 ? 'minder' : 'meer';
    const word = heartWord === 'gelijk' ? 'Gelijk' : heartWord === 'minder' ? 'Loopt minder op' : 'Loopt meer op';
    heartText = `${word}: in het laatste deel ${riseText(latest.heart)} in het eerste, vorige keer ${riseText(previous.heart).replace(/ (dan|als)$/, '')}.`;
  }

  // Legs the morning after.
  let legsText: string;
  if (!latest.legs) legsText = 'Niet bekend: geen ochtendcheck de dag erna.';
  else if (!previous?.legs) legsText = `De ochtend erna: ${LEG_WORD[latest.legs]}.`;
  else {
    const d = LEG_RANK[latest.legs] - LEG_RANK[previous.legs];
    legsText = `${d === 0 ? 'Gelijk' : d < 0 ? 'Frisser' : 'Zwaarder'}: de ochtend erna ${LEG_WORD[latest.legs]}, vorige keer ${LEG_WORD[previous.legs]}.`;
  }

  const caveats: string[] = [];
  if (previous) {
    if (latest.packKg !== undefined && previous.packKg !== undefined && Math.abs(latest.packKg - previous.packKg) >= PACK_DIFF_KG) {
      caveats.push(`Andere rugzak: ${formatNumberNL(latest.packKg, 1)} kg, vorige keer ${formatNumberNL(previous.packKg, 1)} kg.`);
    } else if ((latest.packKg === undefined) !== (previous.packKg === undefined)) {
      caveats.push('Bij een van de twee staat geen rugzak, dus of die gelijk was is niet bekend.');
    }
    const routeDiff = (latest.distanceKm !== undefined && previous.distanceKm !== undefined && pctDiff(latest.distanceKm, previous.distanceKm) > ROUTE_DIFF_PCT)
      || (latest.gainM !== undefined && previous.gainM !== undefined && pctDiff(latest.gainM, previous.gainM) > GAIN_DIFF_PCT);
    if (routeDiff) caveats.push('De afstand of de stijging verschilt, dus de route was waarschijnlijk niet dezelfde.');
    if (latest.length !== previous.length) {
      caveats.push(`Deze keer ${latest.length}, ${n0(latest.minutes)} minuten; vorige keer ${previous.length}, ${n0(previous.minutes)} minuten. Het laatste derde valt dan op een ander moment, dus vooral de hartslag aan het eind zegt minder.`);
    }
    if (latest.tempC !== undefined && previous.tempC !== undefined && Math.abs(latest.tempC - previous.tempC) >= TEMP_DIFF_C) {
      caveats.push(`Het was ${latest.tempC > previous.tempC ? 'warmer' : 'kouder'}: ${n0(latest.tempC)} graden, vorige keer ${n0(previous.tempC)}. Warmte duwt je hartslag omhoog.`);
    }
  }

  const row = !previous
    ? `nulmeting op ${when(latest)}`
    : climbWord === 'sneller' ? 'sneller bergop dan vorige keer'
      : climbWord === 'trager' ? 'trager bergop dan vorige keer'
        : heartWord === 'minder' ? 'hartslag loopt minder op'
          : heartWord === 'meer' ? 'hartslag loopt meer op'
            : climbWord === 'gelijk' || heartWord === 'gelijk' ? 'gelijk aan vorige keer'
              : `laatste op ${when(latest)}`;

  return {
    row, latest, ...(previous ? { previous } : {}),
    lines: [
      { head: 'Klimtempo', text: climbText },
      { head: 'Hartslag aan het eind', text: heartText },
      { head: 'Benen de dag erna', text: legsText },
    ],
    caveats,
  };
}
