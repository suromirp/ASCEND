// How fresh the legs are on a day, from what is left of each recent session. The numbers are calibrated against
// published recovery times; the index as a whole was never tested in a study. Three buckets with their own pace, in
// whole days, where a session on the day itself does not count: intensity halves every 12 hours, strength and impact
// every 24 hours, muscle damage stays the first day and then halves every 36 hours.

import { flatChoice, isFlatWay } from '../../data/modalities';
import { askedClimb } from '../running/ladderHikes';
import { significantPain } from './pain';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { progressionTarget } from '../planning/programProgression';
import { daysBetween, addDays } from '../../utils/dates';
import { resolveEffectiveStressProfile } from './stressProfile';
import { templateSport } from '../history/sports';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { EASY_PART_RPE, testEffortSplit } from '../running/testEffortSplit';

type Level = 'none' | 'light' | 'moderate' | 'heavy';

export function intensityLeft(days: number): number {
  return days < 1 ? 0 : 2 ** (-(days * 24) / 12);
}
export function strengthLeft(days: number): number {
  return days < 1 ? 0 : 2 ** (-(days * 24) / 24);
}
export function damageLeft(days: number): number {
  return days < 1 ? 0 : 2 ** (-((days - 1) * 24) / 36);
}

const INTENSITY_PER_HOUR: Record<string, number> = { low: 2, moderate: 8, high: 24 };
const STRENGTH_INTENSITY_PER_HOUR = 5;
const LOWER_BODY_PER_HOUR: Record<Level, number> = { none: 0, light: 3, moderate: 6, heavy: 10 };
const IMPACT_PER_HOUR: Record<Level, number> = { none: 0, light: 1, moderate: 2, heavy: 4 };
const ECCENTRIC_PER_HOUR: Record<Level, number> = { none: 0, light: 4, moderate: 12, heavy: 24 };
const CLIMB_PER_1000 = 4;
const DESCENT_PER_1000 = 24;
const RUNNING_DESCENT = 1.5;
// Braking and turning in a sport such as padel or football work like eccentric load, but in bursts instead of
// continuously, so half the strength rate per hour. Derived, not tested.
const SPORT_ECCENTRIC_SHARE = 0.5;
/** Planned effort when nothing is logged yet. */
export const PLANNED_RPE: Record<string, number> = { low: 4, moderate: 6, high: 8 };
export const PLANNED_STRENGTH_RPE = 8;
// At a test or race the effort is the maximum and the pace varies: a 10 there is the plan, not a sign of tiredness.
// Recognised by the role, never by a template id.
const PLANNED_MAX_EFFORT_RPE = 10;
// Metres of descent without a log or a target of its own.
const DEFAULT_DESCENT_M: Record<string, number> = { tpl_hill_intervals: 150, tpl_hills_descent: 200 };
const DEFAULT_BODY_KG = 80;
// Going downhill the knee extensors take the load of the pack, so it weighs heavier on muscle damage than on energy
// cost (knee extensor activity up 104 to 172% with the heaviest pack, Applied Sciences 2020): `1 + 1.5 x pack / body
// weight`. A derived assumption, not a tested number.
const DAMAGE_PACK_WEIGHT = 1.5;
/**
 * Walking poles take 12 to 25% of the force off the knee going down (Schwameder 1999). 15% is the careful end, and
 * only for descending.
 */
export const POLES_DESCENT_FACTOR = 0.85;

// Sets near failure work on much longer than sets with reps in reserve (Morán-Navarro 2017). Straight lines between
// the anchors, so that one point of RPE never makes the index jump.
const EFFORT_ANCHORS: [number, number][] = [[6, 0.7], [7, 0.85], [8, 1], [9, 1.3], [10, 1.5]];
function effortFactor(rpe: number): number {
  if (rpe <= 6) return 0.7;
  if (rpe >= 10) return 1.5;
  const i = EFFORT_ANCHORS.findIndex(([r]) => r > rpe);
  const [r0, f0] = EFFORT_ANCHORS[i - 1];
  const [r1, f1] = EFFORT_ANCHORS[i];
  return f0 + ((rpe - r0) / (r1 - r0)) * (f1 - f0);
}

// Long breaks do not make a strength session heavier, so more minutes than this do not count.
const MAX_STRENGTH_MINUTES = 75;
// Descent counts towards adaptation gradually over this range (metres), instead of from a hard line.
const DESCENT_ADAPT_FROM = 50;
const DESCENT_ADAPT_FULL = 150;

// Bounded, so that one odd log cannot dominate.
function rpeFactor(logged: number | undefined, planned: number): number {
  if (!logged) return 1;
  return Math.min(1.5, Math.max(0.75, logged / planned));
}

export type FatiguePurpose = 'test' | 'race' | 'hard';
export const FATIGUE_THRESHOLDS: Record<FatiguePurpose, { fresh: number; doubt: number }> = {
  test: { fresh: 8, doubt: 10 },
  race: { fresh: 3, doubt: 5 },
  hard: { fresh: 12, doubt: 12 },
};
export type FatigueStatus = 'fris' | 'twijfel' | 'niet fris';

// Pain in these areas counts for the legs.
export const LEG_AREAS: readonly string[] = ['Knie', 'Scheen', 'Kuit', 'Achillespees', 'Enkel', 'Voet', 'Heup', 'Heup of lies', 'Hamstring', 'Quadriceps', 'Bovenbeen'];
const PAIN_POINTS = 3;

export interface FatigueSoreness {
  // The morning it was reported.
  date: string;
  level: 'stijf' | 'spierpijn' | 'flink';
}

export interface LegFatigueInputs {
  logs: SessionLog[];
  // Only planned sessions from today on count, as they are planned. A past one without a log did not happen.
  plannedSessions: PlannedSession[];
  templates: SessionTemplate[];
  today: string;
  bodyKg?: number;
  // To look up the week target (climb and pack) of a planned session.
  program?: Program | null;
  // Planned minutes for a session that has no plannedMinutes of its own.
  minutesOf?: (session: PlannedSession, template: SessionTemplate) => number;
  // The answer to "Waar train je?" per planned training: a flat version has no descent ahead.
  places?: Readonly<Record<string, string>>;
  // Morning reports of muscle soreness: they set a floor and never lower the index.
  soreness?: FatigueSoreness[];
  // Your own accepted factor on the sum of the trainings, never on the pain points or the soreness floor. Absent is
  // 1. Everything that decides (planner, room for a test, heavy days) passes legIndexSafeFactor here, never below 1.
  factor?: number;
}

export interface FatigueEvent {
  id: string;
  templateId: string;
  date: string;
  minutes: number;
  rpe?: number;
  // Strength: reps left in the hardest sets.
  rir?: number;
  feel?: SessionLog['subjectiveFeel'];
  descentM?: number;
  climbM?: number;
  packKg?: number;
  poles?: boolean;
  // A linked test or race with warm-up and cool-down: the part of `minutes` outside the fastest 5 km, counted as an
  // easy run. Derived, never stored.
  easyMinutes?: number;
  logged: boolean;
}

interface FatigueContribution {
  id: string;
  templateId: string;
  name: string;
  date: string;
  points: number;
  intensity: number;
  strength: number;
  damage: number;
  logged: boolean;
}

export interface LegFatigueResult {
  date: string;
  index: number;
  // Largest first, only what still counts.
  contributions: FatigueContribution[];
  painRecent: boolean;
  sorenessFloor?: number;
}

export function fatigueEvents(inputs: Pick<LegFatigueInputs, 'logs' | 'plannedSessions' | 'templates' | 'today' | 'minutesOf' | 'program' | 'places'>): FatigueEvent[] {
  const byId = new Map(inputs.templates.map((t) => [t.id, t]));
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const ownElevation = recentElevation(inputs.logs);
  const habitPoles = recentPoles(inputs.logs);
  const events: FatigueEvent[] = inputs.logs.map((l) => {
    const d = l.outdoorData ?? l.cardioData;
    const split = testEffortSplit(l, byId.get(l.templateId));
    return {
      id: l.id, templateId: l.templateId, date: l.completedDate, minutes: l.durationMinutes, rpe: l.rpe, rir: l.strengthRir, feel: l.subjectiveFeel,
      descentM: l.outdoorData?.elevationLossM ?? d?.elevationGainM, climbM: d?.elevationGainM, packKg: l.outdoorData?.backpackWeightKg, poles: l.outdoorData?.poles,
      ...(split ? { easyMinutes: split.easyMinutes } : {}), logged: true,
    };
  });
  for (const s of inputs.plannedSessions) {
    if (s.status === 'skipped' || loggedIds.has(s.id) || s.scheduledDate < inputs.today) continue;
    const t = byId.get(s.templateId);
    if (!t || t.type === 'recovery') continue;
    const known = s.plannedMinutes ?? inputs.minutesOf?.(s, t);
    const minutes = known ?? t.durationVariants.full;
    // The week target of the phase goes first: a few shorter hikes in the log must not make the heaviest week look
    // light. Otherwise your own recent climbing, because a long run in flat country has far less than its target.
    const step = inputs.program ? progressionTarget(t, inputs.program, s.scheduledDate)?.step : undefined;
    const own = ownElevation.get(t.id);
    // The flat version you chose goes before all of these: it asks no climb, so there is nothing to descend.
    const flat = !!flatChoice(t.id, inputs.places?.[s.id]);
    const target = flat ? 0 : (known === undefined ? step?.elevationGainM : askedClimb(t.id, step?.elevationGainM, known)) ?? own ?? t.outdoorTarget?.targetElevationM ?? DEFAULT_DESCENT_M[t.id];
    const packKg = step?.backpackKg ?? t.outdoorTarget?.backpackWeightKg;
    events.push({ id: s.id, templateId: s.templateId, date: s.scheduledDate, minutes, descentM: target, climbM: target, packKg, poles: s.poles ?? habitPoles.get(t.id), logged: false });
  }
  return events;
}

// Metres of descent (or climb) per training over its last 4 logs with elevation data.
function recentElevation(logs: SessionLog[]): Map<string, number> {
  const per = new Map<string, number[]>();
  for (const l of [...logs].sort((a, b) => b.completedDate.localeCompare(a.completedDate))) {
    // A flat version says nothing about the descent of the next real one.
    if (isFlatWay((l.outdoorData ?? l.cardioData)?.modality)) continue;
    const m = l.outdoorData?.elevationLossM ?? l.outdoorData?.elevationGainM ?? l.cardioData?.elevationGainM;
    if (m === undefined) continue;
    const list = per.get(l.templateId) ?? [];
    if (list.length < 4) per.set(l.templateId, [...list, m]);
  }
  return new Map([...per].map(([id, list]) => [id, list.reduce((a, b) => a + b, 0) / list.length]));
}

// Planned sessions of a training carry on the poles of its last log, until a log says otherwise.
function recentPoles(logs: SessionLog[]): Map<string, boolean> {
  const result = new Map<string, boolean>();
  for (const l of [...logs].sort((a, b) => b.completedDate.localeCompare(a.completedDate))) {
    const poles = l.outdoorData?.poles;
    if (poles !== undefined && !result.has(l.templateId)) result.set(l.templateId, poles);
  }
  return result;
}

type AdaptKind = 'strength' | 'descent';

function adaptKind(t: SessionTemplate, e: FatigueEvent): AdaptKind | undefined {
  const p = resolveEffectiveStressProfile(t);
  if (t.type === 'strength') return p.lowerBodyLoad !== 'none' && p.eccentricLoad !== 'none' ? 'strength' : undefined;
  return (e.descentM ?? 0) >= DESCENT_ADAPT_FROM ? 'descent' : undefined;
}

// The repeated bout effect, for muscle damage only (Byrnes 1985; Maeo 2017; Doma 2017): the more often something
// similar was done in the last 6 weeks, the less damage. Only sessions before this one count.
function adaptationFactor(event: FatigueEvent, kind: AdaptKind, all: FatigueEvent[], byId: Map<string, SessionTemplate>): number {
  const similar = all.filter((o) => {
    if (o.id === event.id || o.date >= event.date) return false;
    const t = byId.get(o.templateId);
    return !!t && adaptKind(t, o) === kind && daysBetween(o.date, event.date) <= 42;
  });
  const recent = similar.filter((o) => daysBetween(o.date, event.date) <= 21).length;
  if (recent >= 2) return 0.6;
  if (recent === 1) return 0.75;
  if (similar.length > 0) return 0.8;
  return 1;
}

export function sessionImpulse(event: FatigueEvent, template: SessionTemplate, all: FatigueEvent[], byId: Map<string, SessionTemplate>, bodyKg = DEFAULT_BODY_KG): { intensity: number; strength: number; damage: number } {
  const p = resolveEffectiveStressProfile(template);
  const hours = Math.max(0, template.type === 'strength' ? Math.min(event.minutes, MAX_STRENGTH_MINUTES) : event.minutes) / 60;
  const kind = adaptKind(template, event);
  const fullAdapt = kind ? adaptationFactor(event, kind, all, byId) : 1;
  // For runs and walks the discount grows with the descent itself.
  const weight = template.type === 'strength' ? 1 : Math.min(1, Math.max(0, ((event.descentM ?? 0) - DESCENT_ADAPT_FROM) / (DESCENT_ADAPT_FULL - DESCENT_ADAPT_FROM)));
  const adapt = 1 - weight * (1 - fullAdapt);
  const feel = event.feel === 'worse' ? 1.25 : event.feel === 'better' ? 0.9 : 1;
  let intensity = 0;
  let strength = 0;
  let damage = 0;
  if (template.type === 'strength') {
    // Reps in reserve say more about the legs than one RPE for the whole session.
    const rpe = event.rir !== undefined ? 10 - event.rir : event.rpe ?? PLANNED_STRENGTH_RPE;
    const effort = effortFactor(rpe);
    intensity = STRENGTH_INTENSITY_PER_HOUR * hours * rpeFactor(event.rpe, PLANNED_STRENGTH_RPE);
    strength = LOWER_BODY_PER_HOUR[p.lowerBodyLoad as Level] * hours * effort;
    damage = ECCENTRIC_PER_HOUR[p.eccentricLoad as Level] * hours * effort * adapt;
  } else if (template.type !== 'recovery') {
    const planned = isTestOrRace(template) ? PLANNED_MAX_EFFORT_RPE : PLANNED_RPE[p.intensity] ?? 4;
    const factor = rpeFactor(event.rpe, planned);
    const pack = event.packKg ? 1 + event.packKg / bodyKg : 1;
    const damagePack = event.packKg ? 1 + DAMAGE_PACK_WEIGHT * event.packKg / bodyKg : 1;
    const poles = event.poles ? POLES_DESCENT_FACTOR : 1;
    const running = templateSport(template) === 'running' && !hasRole(template, 'walked_down');
    // A split test: the hard part as planned, the warm-up and cool-down as an easy run.
    const easyHours = Math.min(hours, Math.max(0, event.easyMinutes ?? 0) / 60);
    const hardHours = hours - easyHours;
    // Never above the RPE that was given.
    const easyFactor = rpeFactor(Math.min(EASY_PART_RPE, event.rpe ?? EASY_PART_RPE), PLANNED_RPE.low);
    intensity = ((INTENSITY_PER_HOUR[p.intensity] ?? 2) * hardHours * factor + INTENSITY_PER_HOUR.low * easyHours * easyFactor) * pack;
    strength = (IMPACT_PER_HOUR[p.impact as Level] * hardHours * factor + IMPACT_PER_HOUR[p.impact as Level] * easyHours * easyFactor + CLIMB_PER_1000 * (event.climbM ?? 0) / 1000 * factor) * pack;
    damage = DESCENT_PER_1000 * ((event.descentM ?? 0) / 1000) * (running ? RUNNING_DESCENT : 1) * damagePack * poles * adapt;
    if (hasRole(template, 'counted_sport')) damage += ECCENTRIC_PER_HOUR[p.eccentricLoad as Level] * hours * factor * SPORT_ECCENTRIC_SHARE;
  }
  return { intensity: intensity * feel, strength: strength * feel, damage: damage * feel };
}

// The band of your own factor. A broken or missing value is 1.
export const LEG_FACTOR_MIN = 0.7;
export const LEG_FACTOR_MAX = 1.4;
export function clampFactor(f: number | undefined): number {
  if (f === undefined || !Number.isFinite(f)) return 1;
  return Math.min(LEG_FACTOR_MAX, Math.max(LEG_FACTOR_MIN, f));
}

export function legFatigueOn(date: string, inputs: LegFatigueInputs, events = fatigueEvents(inputs)): LegFatigueResult {
  const byId = new Map(inputs.templates.map((t) => [t.id, t]));
  // Your own factor counts per training, so that the contributions keep adding up to the total.
  const factor = clampFactor(inputs.factor);
  const contributions: FatigueContribution[] = [];
  for (const e of events) {
    const days = daysBetween(e.date, date);
    if (days < 1 || days > 10) continue;
    const t = byId.get(e.templateId);
    if (!t) continue;
    const imp = sessionImpulse(e, t, events, byId, inputs.bodyKg);
    const c = { intensity: imp.intensity * intensityLeft(days) * factor, strength: imp.strength * strengthLeft(days) * factor, damage: imp.damage * damageLeft(days) * factor };
    const points = c.intensity + c.strength + c.damage;
    if (points < 0.05) continue;
    contributions.push({ id: e.id, templateId: e.templateId, name: t.name, date: e.date, points, ...c, logged: e.logged });
  }
  contributions.sort((a, b) => b.points - a.points);
  let index = contributions.reduce((n, c) => n + c.points, 0);

  // Pain in a leg area in the 72 hours before: a signal, not a scale.
  const since = addDays(date, -3);
  const painRecent = inputs.logs.some((l) => l.completedDate >= since && l.completedDate < date && significantPain(l).some((p) => LEG_AREAS.includes(p.area)));
  if (painRecent) index += PAIN_POINTS;

  // Reported soreness sets a floor: "spierpijn" just above fresh for a test, "flink" above doubt that day and just
  // above fresh the day after.
  let sorenessFloor: number | undefined;
  for (const s of inputs.soreness ?? []) {
    const ago = daysBetween(s.date, date);
    if (ago === 0) sorenessFloor = Math.max(sorenessFloor ?? 0, s.level === 'flink' ? FATIGUE_THRESHOLDS.test.doubt + 2 : s.level === 'spierpijn' ? FATIGUE_THRESHOLDS.test.fresh + 0.5 : 0);
    if (ago === 1 && s.level === 'flink') sorenessFloor = Math.max(sorenessFloor ?? 0, FATIGUE_THRESHOLDS.test.fresh + 0.5);
  }
  if (sorenessFloor) index = Math.max(index, sorenessFloor);

  return { date, index: Math.round(index * 10) / 10, contributions, painRecent, sorenessFloor };
}

export function fatigueStatus(result: Pick<LegFatigueResult, 'index' | 'painRecent'>, purpose: FatiguePurpose): FatigueStatus {
  const t = FATIGUE_THRESHOLDS[purpose];
  const status: FatigueStatus = result.index <= t.fresh ? 'fris' : result.index <= t.doubt ? 'twijfel' : 'niet fris';
  // With recent leg pain the legs never count as fresh.
  return status === 'fris' && result.painRecent ? 'twijfel' : status;
}

/** For the card, on the same scale as the test. */
export function fatigueWord(index: number): { word: string; level: 0 | 1 | 2 } {
  if (index <= FATIGUE_THRESHOLDS.test.fresh) return { word: 'Fris', level: 0 };
  if (index <= FATIGUE_THRESHOLDS.hard.fresh) return { word: 'Wat vermoeid', level: 1 };
  return { word: 'Vermoeid', level: 2 };
}

/** The index is an estimate: near a threshold it can as well be 2 points higher or lower. Shown as a band. */
export const FATIGUE_BAND = 2;
export function fatigueBand(index: number, purpose: FatiguePurpose): { low: number; high: number; nearLine: boolean } {
  const t = FATIGUE_THRESHOLDS[purpose].fresh;
  return { low: Math.max(0, Math.round((index - FATIGUE_BAND) * 10) / 10), high: Math.round((index + FATIGUE_BAND) * 10) / 10, nearLine: Math.abs(index - t) <= FATIGUE_BAND };
}
