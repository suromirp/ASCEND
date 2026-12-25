// One own factor on the sum of the trainings in the leg index, from your answer about your legs next to what the
// model said that morning. It only counts after Akkoord. Safety: everything that decides uses max(1, factor), so
// learning can only make it stricter; only the words follow a factor below 1. Pain points, the soreness floor and
// FATIGUE_THRESHOLDS never change with it.

import { plural } from '../../text/plural';
import type { MorningCheckIn } from '../../models/checkIn';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { LegAnswer, LegFactorEntry } from '../../models/legIndex';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, localDateOf } from '../../utils/dates';
import { FATIGUE_THRESHOLDS, LEG_FACTOR_MAX, LEG_FACTOR_MIN, clampFactor, fatigueEvents, legFatigueOn, type FatigueEvent } from './legFatigue';
import { suggestLegs } from './morningCard';

const LEARN_WINDOW_DAYS = 90;
const ANSWER_KEEP_DAYS = 180;
const MIN_MODEL_INDEX = 4;
export const MIN_WEIGHT = 20;
const SHRINK_N0 = 20;
const CONFIRM_WEIGHT = 0.5;
const PROPOSAL_REST_DAYS = 28;
export const MIN_STEP = 0.1;
export const MAX_STEP = 0.15;
const POOR_FIT_SHARE = 0.4;
const SEARCH_FROM = 0.5;
const SEARCH_TO = 2;
const FRESH = FATIGUE_THRESHOLDS.test.fresh;
const HARD = FATIGUE_THRESHOLDS.hard.fresh;
const ILLNESS_AFTER_DAYS = 3;
const TREK_AFTER_DAYS = 2;

export type LegLearningMode = 'aan' | 'uit';
export function resolveLegLearning(v: unknown): LegLearningMode {
  return v === 'uit' ? 'uit' : 'aan';
}

const round05 = (x: number) => Math.round(x * 20) / 20;
const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * The last entry that sets the factor: 'akkoord' sets its own, 'standaard' and 'uit' set 1, 'liever-niet' sets
 * nothing.
 */
export function currentLegFactor(log: LegFactorEntry[] | undefined, mode: LegLearningMode = 'aan'): number {
  if (mode === 'uit') return 1;
  const setting = [...(log ?? [])].filter((e) => e.source !== 'liever-niet').sort((a, b) => a.at.localeCompare(b.at)).pop();
  if (!setting || setting.source !== 'akkoord') return 1;
  return clampFactor(setting.factor);
}

/** For everything that decides: never below 1, so never looser than the model. */
export function legIndexSafeFactor(k: number): number {
  return Math.max(1, clampFactor(k));
}
/** For the words: the factor itself, within the band. */
export function legIndexShownFactor(k: number): number {
  return clampFactor(k);
}

/** `safe` is for everything that decides, `shown` only for the words. */
export function legFactorsOf(s: { legFactorLog?: LegFactorEntry[]; legIndexLearning?: unknown }): { safe: number; shown: number } {
  const k = currentLegFactor(s.legFactorLog, resolveLegLearning(s.legIndexLearning));
  return { safe: legIndexSafeFactor(k), shown: legIndexShownFactor(k) };
}

// A morning check as an answer about the legs, or nothing when only a spot was scored.
function answerOf(c: MorningCheckIn): LegAnswer | undefined {
  if (c.allNormal) return { date: c.date, legs: 'goed' };
  if (!c.legs) return undefined;
  return {
    date: c.date, legs: c.legs,
    ...(c.soreWhere === 'upper' && (c.legs === 'spierpijn' || c.legs === 'flink') ? { upper: true as const } : {}),
    ...(c.legsFrom === 'voorstel' || c.legsFrom === 'zelf' ? { from: c.legsFrom } : {}),
  };
}

/**
 * The kept rows from before the oldest morning check, and the morning checks themselves. For a date in both the
 * morning check counts, because it can still be changed or undone.
 */
export function legAnswerHistory(archive: LegAnswer[] | undefined, checkIns: MorningCheckIn[] | undefined): LegAnswer[] {
  const current = (checkIns ?? []).map(answerOf).filter((a): a is LegAnswer => !!a);
  const dates = new Set((checkIns ?? []).map((c) => c.date));
  const oldest = (checkIns ?? []).reduce<string | undefined>((m, c) => (!m || c.date < m ? c.date : m), undefined);
  const kept = new Map<string, LegAnswer>();
  for (const a of archive ?? []) if (!dates.has(a.date) && (!oldest || a.date < oldest)) kept.set(a.date, a);
  for (const a of current) kept.set(a.date, a);
  return [...kept.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * What drops off at the front of the morning checks goes into the archive, unless that date is already there.
 * Existing rows never change; older than ANSWER_KEEP_DAYS drops off.
 */
export function archiveLegAnswers(archive: LegAnswer[] | undefined, before: MorningCheckIn[] | undefined, after: MorningCheckIn[] | undefined, today: string): LegAnswer[] | undefined {
  const keptDates = new Set((after ?? []).map((c) => c.date));
  const oldestAfter = (after ?? []).reduce<string | undefined>((m, c) => (!m || c.date < m ? c.date : m), undefined);
  const known = new Set((archive ?? []).map((a) => a.date));
  const added: LegAnswer[] = [];
  for (const c of before ?? []) {
    if (keptDates.has(c.date) || known.has(c.date)) continue;
    // Only what drops off at the front; a morning that you erase or undo yourself does not come in.
    if (!oldestAfter || c.date >= oldestAfter) continue;
    const a = answerOf(c);
    if (a) { added.push(a); known.add(a.date); }
  }
  const since = addDays(today, -ANSWER_KEEP_DAYS);
  const pruned = (archive ?? []).filter((a) => a.date >= since);
  if (added.length === 0 && pruned.length === (archive ?? []).length) return archive;
  return [...pruned, ...added.filter((a) => a.date >= since)].sort((a, b) => a.date.localeCompare(b.date));
}

export interface CalibrationPoint {
  date: string;
  // The model index of that morning, without pain points and soreness floor and with a factor of 1.
  m: number;
  // The interval for the factor.
  lo: number;
  // Infinity with soreness.
  hi: number;
  weight: number;
}

export interface LegLearningInput {
  today: string;
  answers: LegAnswer[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  bodyKg?: number;
  illness?: IllnessEpisode[];
  leave?: LeavePeriod[];
}

// During an illness or trek, and a few days after it, the morning says something else than the training load.
function excluded(date: string, input: LegLearningInput): boolean {
  for (const e of input.illness ?? []) {
    const end = e.endDate ? addDays(e.endDate, ILLNESS_AFTER_DAYS) : '9999-12-31';
    if (date >= e.startDate && date <= end) return true;
  }
  for (const p of input.leave ?? []) {
    if (p.kind !== 'trek') continue;
    if (date >= p.startDate && date <= addDays(p.endDate, TREK_AFTER_DAYS)) return true;
  }
  return false;
}

export function calibrationPoints(input: LegLearningInput): CalibrationPoint[] {
  const since = addDays(input.today, -LEARN_WINDOW_DAYS);
  const answers = input.answers.filter((a) => a.date >= since && a.date <= input.today && !a.upper);
  if (answers.length === 0) return [];
  // Only the logs: planned trainings do not count for a morning that is over.
  const base = { logs: input.logs, plannedSessions: [], templates: input.templates, today: input.today, bodyKg: input.bodyKg };
  const events: FatigueEvent[] = fatigueEvents(base);
  const points: CalibrationPoint[] = [];
  for (const a of answers) {
    if (excluded(a.date, input)) continue;
    // Only what was logged before that morning.
    const before = events.filter((e) => e.date < a.date);
    const r = legFatigueOn(a.date, { ...base, logs: input.logs.filter((l) => l.completedDate < a.date) }, before);
    // Leg pain in the 72 hours before, by the same rule as the index itself.
    if (r.painRecent) continue;
    const m = r.contributions.reduce((n, c) => n + c.points, 0);
    if (m < MIN_MODEL_INDEX) continue;
    const legs = a.legs === 'goed' ? 'fris' : a.legs;
    const lo = legs === 'fris' ? 0 : legs === 'stijf' ? FRESH / m : HARD / m;
    const hi = legs === 'fris' ? FRESH / m : legs === 'stijf' ? HARD / m : Infinity;
    // Says nothing within the band.
    if (lo <= LEG_FACTOR_MIN && hi >= LEG_FACTOR_MAX) continue;
    const confirmed = a.legs === 'goed' || a.from === 'voorstel' || (a.from === undefined && suggestLegs(r) === a.legs);
    points.push({ date: a.date, m: Math.round(m * 100) / 100, lo, hi, weight: confirmed ? CONFIRM_WEIGHT : 1 });
  }
  return points;
}

// The distance of ln k to the interval in ln space; 0 when k lies in it.
function distance(k: number, p: Pick<CalibrationPoint, 'lo' | 'hi'>): number {
  const lk = Math.log(k);
  if (p.lo > 0 && k < p.lo) return Math.log(p.lo) - lk;
  if (k > p.hi) return lk - Math.log(p.hi);
  return 0;
}

/**
 * The median over intervals: the factor with the smallest weighted loss. With equal loss the one closest to 1, and
 * then the largest, which is the careful side.
 */
export function fitFactor(points: CalibrationPoint[]): number {
  let best = 1;
  let bestLoss = Infinity;
  for (let i = Math.round(SEARCH_FROM * 100); i <= Math.round(SEARCH_TO * 100); i++) {
    const k = i / 100;
    const loss = points.reduce((s, p) => s + p.weight * distance(k, p), 0);
    const better = loss < bestLoss - 1e-12
      || (Math.abs(loss - bestLoss) <= 1e-12 && (Math.abs(k - 1) < Math.abs(best - 1) - 1e-9 || (Math.abs(Math.abs(k - 1) - Math.abs(best - 1)) <= 1e-9 && k > best)));
    if (better) { best = k; bestLoss = loss; }
  }
  return best;
}

export type LegLearning =
  | { status: 'uit'; current: 1 }
  | { status: 'te-weinig'; current: number; weight: number; needed: number }
  | { status: 'past-slecht'; current: number; weight: number; fit: number }
  | { status: 'klaar'; current: number; weight: number; fit: number; target: number; atEdge: boolean; proposal?: LegProposal };

interface LegProposal {
  factor: number;
  from: number;
  up: boolean;
  line: string;
}

export function legLearning(input: LegLearningInput & { mode: LegLearningMode; factorLog?: LegFactorEntry[] }): LegLearning {
  if (input.mode === 'uit') return { status: 'uit', current: 1 };
  const current = currentLegFactor(input.factorLog, input.mode);
  const points = calibrationPoints(input);
  const weight = round2(points.reduce((s, p) => s + p.weight, 0));
  if (weight < MIN_WEIGHT) return { status: 'te-weinig', current, weight, needed: Math.ceil((MIN_WEIGHT - weight) * 2) / 2 };
  const fit = fitFactor(points);
  // A poor fit: with 10 percent of room on both sides more than POOR_FIT_SHARE of the weight falls outside.
  const off = points.filter((p) => fit < p.lo * 0.9 || fit > p.hi * 1.1).reduce((s, p) => s + p.weight, 0);
  if (off > POOR_FIT_SHARE * weight) return { status: 'past-slecht', current, weight, fit };
  const shrunk = Math.exp((weight / (weight + SHRINK_N0)) * Math.log(fit));
  const target = round05(clampFactor(shrunk));
  const atEdge = fit <= LEG_FACTOR_MIN || fit >= LEG_FACTOR_MAX;
  const out: LegLearning = { status: 'klaar', current, weight, fit, target, atEdge };
  const diff = round2(target - current);
  if (Math.abs(diff) < MIN_STEP - 1e-9) return out;
  // An Akkoord or Liever niet keeps the proposal silent for PROPOSAL_REST_DAYS.
  const since = addDays(input.today, -PROPOSAL_REST_DAYS);
  if ((input.factorLog ?? []).some((e) => (e.source === 'akkoord' || e.source === 'liever-niet') && localDateOf(e.at) > since)) return out;
  const step = Math.max(-MAX_STEP, Math.min(MAX_STEP, diff));
  const factor = round05(clampFactor(current + step));
  if (factor === current) return out;
  return { ...out, proposal: { factor, from: current, up: factor > current, line: proposalLine(factor, current) } };
}

export const pct = (k: number) => `${Math.round(k * 100)} procent`;

/**
 * The sentence only names the planning the way it really changes: the planning uses max(1, factor), so it changes
 * when going down from above 1 and not below 1.
 */
export function proposalLine(factor: number, from: number): string {
  if (factor > from) return `Je benen voelen vaker zwaarder dan de index zegt. Reken met ${pct(factor)}?`;
  const fresher = 'Je benen voelen vaker frisser dan de index zegt.';
  if (factor === 1) return `${fresher} Terug naar de standaardindex?`;
  if (factor > 1) return `${fresher} Reken met ${pct(factor)}?`;
  return from > 1
    ? `${fresher} Toon de index met ${pct(factor)}? De planning gaat terug naar de standaardindex.`
    : `${fresher} Toon de index met ${pct(factor)}? De planning blijft voorzichtig rekenen.`;
}

export function learningLine(l: LegLearning): string {
  switch (l.status) {
    case 'uit': return 'Uit. De index rekent zoals het model.';
    case 'te-weinig': return `Nog ongeveer ${Math.ceil(l.needed)} ${plural(Math.ceil(l.needed), 'ochtend', 'ochtenden')} met een duidelijk antwoord nodig voor een eerste uitkomst.`;
    case 'past-slecht': return 'Je ochtenden en de beenindex lopen vaak uiteen, in beide richtingen. Een factor lost dat niet op.';
    case 'klaar': {
      const now = l.current < 1
        ? `De index toont je benen met ${pct(l.current)}. De planning rekent voorzichtig met de standaardindex.`
        : `De index rekent met ${pct(l.current)}.`;
      if (l.proposal) return now;
      const edge = l.atEdge ? ' Je benen wijken verder af dan de app wil bijstellen.' : '';
      return l.target === l.current ? `${now} Dat past bij je ochtenden.${edge}` : `${now}${edge}`;
    }
  }
}


/**
 * Below 1 the line adds that the planning stays careful, because the card can then say Fris while the planner does
 * not allow a test yet.
 */
export function ownFactorLine(shown: number): string {
  const head = `Met je eigen factor van ${pct(shown)}.`;
  return shown < 1 ? `${head} De planning rekent voorzichtig met de standaardindex.` : head;
}

/** Whether the words and the planning differ: only with a factor below 1. */
export function planningStaysCareful(k: number): boolean {
  return clampFactor(k) < 1;
}

export function daysSinceDecision(log: LegFactorEntry[] | undefined, today: string): number | undefined {
  const last = [...(log ?? [])].sort((a, b) => a.at.localeCompare(b.at)).pop();
  return last ? daysBetween(localDateOf(last.at), today) : undefined;
}

/** A decision is always a new row at the end; existing rows stay as they are. */
export function addLegDecision(log: LegFactorEntry[] | undefined, source: LegFactorEntry['source'], factor: number, at: string): LegFactorEntry[] {
  return [...(log ?? []), { at, factor: source === 'akkoord' ? clampFactor(factor) : 1, source }];
}

/**
 * Whether a change alters the factor the planning uses. Then it goes through a proposal with Akkoord; otherwise it
 * only changes words.
 */
export function changesPlanningFactor(
  before: { legFactorLog?: LegFactorEntry[]; legIndexLearning?: unknown },
  after: { legFactorLog?: LegFactorEntry[]; legIndexLearning?: unknown },
): boolean {
  return legFactorsOf(before).safe !== legFactorsOf(after).safe;
}

/**
 * A proposal goes first, then the measurements while warming up (`checks`), then your own factor. Undefined means no
 * row.
 */
export function legLearningRowValue(l: LegLearning, checks?: string): string | undefined {
  if (l.status === 'klaar' && l.proposal) return 'Een voorstel';
  if (checks) return checks;
  if (l.status !== 'uit' && l.current !== 1) return `Eigen factor ${pct(l.current)}`;
  return undefined;
}
