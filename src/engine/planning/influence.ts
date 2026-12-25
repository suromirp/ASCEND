// The logic behind your own notes about a day or a training. A note never changes a log or a number of the watch.
// It can only keep a training out of the heart rate comparisons, keep a night out of your averages, and be shown
// back to you. Load, the leg index and the week never read it.

import type { AlcoholAmount, InfluenceEntry, InfluenceReason, InfluenceReasonNote } from '../../models/influence';
import type { IllnessEpisode } from '../../models/illness';
import type { RecoveryMetric } from '../../models/metrics';
import type { NightJudgment } from '../../models/checkIn';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { AMOUNT_LABEL, MAX_LABEL_LENGTH, REASON_LABEL } from '../../data/influenceReasons';
import { addDays } from '../../utils/dates';
import { efficiencyOf, isUnavailable, NOISE, STRENGTH_FOR_A_LINE } from '../running/runMetrics';
import {
  baselineOf,
  comparableLogs,
  isEasyPlanned,
  median,
  windowOf,
  MAX_BASELINE,
  MIN_BASELINE,
  TEMP_SAME_C,
  WINDOW_DAYS,
  type ComparisonContext,
  type ConditionVerdict,
} from '../running/runComparison';
import { formatPace } from '../running/aerobicTrend';
import { zoneBpm } from '../body/heartRateZones';
import { isIndoorLog, logSport } from '../history/sports';
import { makesHeavyLegDay } from './strengthStart';
import { dayRecord, sleepLabel, SHORT_NIGHT_MINUTES } from '../body/wellnessCheck';
import { ignoredNightDates } from '../body/shortNight';
import { formatNumberNL } from '../../utils/number';

export type InfluenceCause = 'uit' | 'weet' | 'patroon';

/**
 * The morning a note can show in: for a training its own day (alcohol the evening before), for a day in the
 * calendar the day after (the evening of that day).
 */
export function affectedMorning(entry: Pick<InfluenceEntry, 'date' | 'logId'>): string {
  return entry.logId ? entry.date : addDays(entry.date, 1);
}

/**
 * Trainings that stay out of the comparisons of heart rate and pace. Load, the leg index and the week still count
 * them.
 */
export function excludedLogIds(entries: readonly InfluenceEntry[] | undefined): ReadonlySet<string> {
  return new Set((entries ?? []).filter((e) => e.excludeHeartRate && e.logId).map((e) => e.logId as string));
}

/** Mornings that stay out of your averages of resting heart rate and HRV. */
export function excludedMornings(entries: readonly InfluenceEntry[] | undefined): ReadonlySet<string> {
  return new Set((entries ?? []).filter((e) => e.excludeHeartRate && !e.logId).map(affectedMorning));
}

export const entryForLog = (entries: readonly InfluenceEntry[] | undefined, logId: string): InfluenceEntry | undefined => (entries ?? []).find((e) => e.logId === logId);
export const entryForDay = (entries: readonly InfluenceEntry[] | undefined, date: string): InfluenceEntry | undefined => (entries ?? []).find((e) => !e.logId && e.date === date);

/** A note that only remembers "seen" is not noted. */
export const isNoted = (entry: InfluenceEntry): boolean => entry.reasons.length > 0 || entry.excludeHeartRate === true;

function cleanLabel(text: string): string {
  return text.slice(0, MAX_LABEL_LENGTH);
}

export function reasonsText(entry: Pick<InfluenceEntry, 'reasons'>): string {
  return entry.reasons
    .map((r) => {
      if (r.reason === 'anders') return r.label?.trim() ? r.label.trim() : REASON_LABEL.anders;
      return r.reason === 'alcohol' && r.amount ? `${REASON_LABEL.alcohol} (${AMOUNT_LABEL[r.amount]})` : REASON_LABEL[r.reason];
    })
    .join(', ');
}

export interface NoteTarget {
  date: string;
  logId?: string;
}

/** The id and the time come from outside, so that this stays pure. */
export function blankEntry(target: NoteTarget, id: string, now: string): InfluenceEntry {
  return { id, date: target.date, ...(target.logId ? { logId: target.logId } : {}), reasons: [], updatedAt: now };
}

// A note with nothing in it that was not seen either has no reason to be kept.
function tidy(entry: InfluenceEntry): InfluenceEntry | undefined {
  if (entry.reasons.length === 0 && !entry.excludeHeartRate && !entry.seen) return undefined;
  return entry;
}

/** A change that leaves nothing in the note removes it. */
export function applyChange(list: readonly InfluenceEntry[] | undefined, entry: InfluenceEntry, change: (e: InfluenceEntry) => InfluenceEntry, now: string): InfluenceEntry[] {
  const next = tidy({ ...change(entry), updatedAt: now });
  const rest = (list ?? []).filter((e) => e.id !== entry.id);
  return next ? [...rest, next] : rest;
}

export function toggleReason(entry: InfluenceEntry, reason: InfluenceReason): InfluenceEntry {
  const has = entry.reasons.some((r) => r.reason === reason);
  const reasons: InfluenceReasonNote[] = has ? entry.reasons.filter((r) => r.reason !== reason) : [...entry.reasons, { reason }];
  return { ...entry, reasons };
}

export function setAmount(entry: InfluenceEntry, amount: AlcoholAmount | undefined): InfluenceEntry {
  return {
    ...entry,
    reasons: entry.reasons.map((r) => {
      if (r.reason !== 'alcohol') return r;
      return amount ? { reason: r.reason, amount } : { reason: r.reason };
    }),
  };
}

export function setLabel(entry: InfluenceEntry, label: string): InfluenceEntry {
  const text = cleanLabel(label);
  return {
    ...entry,
    reasons: entry.reasons.map((r) => {
      if (r.reason !== 'anders') return r;
      return text.trim() ? { reason: r.reason, label: text } : { reason: r.reason };
    }),
  };
}

export function setExclude(entry: InfluenceEntry, on: boolean): InfluenceEntry {
  const { excludeHeartRate, ...rest } = entry;
  void excludeHeartRate;
  return on ? { ...rest, excludeHeartRate: true } : rest;
}

export const markSeen = (entry: InfluenceEntry): InfluenceEntry => (entry.seen ? entry : { ...entry, seen: true });

interface DeviationPoint {
  label: string;
  // Beats per minute at the pace of this run.
  value: number;
  current?: boolean;
}

export interface HeartRateDeviation {
  // This run minus normal at this pace, in whole beats; positive is higher.
  deltaBpm: number;
  // Of the steady block, in seconds per kilometre.
  paceSec: number;
  // The difference divided by the noise of the measure.
  strength: number;
  // Oldest first, and this run last.
  points: DeviationPoint[];
  // The middle of the earlier runs, with STRENGTH_FOR_A_LINE times the noise on both sides.
  band: { low: number; high: number; middle: number };
  // When the weather explains the deviation, the sheet still shows it.
  verdict: ConditionVerdict;
  basisLogIds: string[];
  basisText: string;
}

const NUMBER_WORD: Record<number, string> = { 3: 'drie', 4: 'vier', 5: 'vijf' };
const dateLabel = (iso: string) => `${Number(iso.slice(8, 10))}-${Number(iso.slice(5, 7))}`;

/**
 * Only for an easy outdoor run, compared as the run insight does it: the same earlier runs and the same limit.
 * Undefined when it cannot be compared. `detailsOn` is the switch "Details van loopjes en tochten".
 */
export function heartRateDeviation(log: SessionLog, ctx: ComparisonContext, detailsOn: boolean): HeartRateDeviation | undefined {
  if (!detailsOn || logSport(log) !== 'running' || isIndoorLog(log) || !log.detail || !isEasyPlanned(log, ctx)) return undefined;
  const cmp = comparableLogs(log, 'efficiency', ctx);
  if (!cmp.enough || cmp.referenceHr === undefined) return undefined;
  const ref = cmp.referenceHr;
  const zone = zoneBpm(2, ctx.hr);
  const eff = (l: SessionLog) => {
    const r = efficiencyOf(l.detail, ref, zone, windowOf('efficiency', l.detail?.movingSec ?? 0));
    return isUnavailable(r) ? undefined : r;
  };
  const mine = eff(log);
  const earlier = cmp.logs.map((l) => ({ l, v: eff(l) })).filter((x): x is { l: SessionLog; v: NonNullable<ReturnType<typeof eff>> } => !!x.v);
  const base = baselineOf(earlier.map((x) => x.v.paceAtRefSec));
  if (!mine || !base) return undefined;
  // Pace at the reference heart rate is pace times heart rate, so this has the same proportion as the run insight.
  const pct = ((mine.paceAtRefSec - base.median) / base.median) * 100;
  const strength = -pct / NOISE.efficiencyPct;
  if (Math.abs(strength) < STRENGTH_FOR_A_LINE) return undefined;
  // The heart rate of an earlier run at the pace of this one.
  const atMyPace = (paceAtRef: number) => (paceAtRef * ref) / mine.blockPaceSec;
  const middle = atMyPace(base.median);
  const delta = Math.round(mine.blockHeartRate - middle);
  if (delta === 0) return undefined;
  const margin = middle * ((STRENGTH_FOR_A_LINE * NOISE.efficiencyPct) / 100);
  const points: DeviationPoint[] = [...earlier].reverse().map((x) => ({ label: dateLabel(x.l.completedDate), value: atMyPace(x.v.paceAtRefSec) }));
  points.push({ label: dateLabel(log.completedDate), value: mine.blockHeartRate, current: true });
  return {
    deltaBpm: delta,
    paceSec: mine.blockPaceSec,
    strength,
    points,
    band: { low: middle - margin, high: middle + margin, middle },
    verdict: cmp.verdict,
    basisLogIds: earlier.map((x) => x.l.id),
    basisText: `Vergeleken met je ${NUMBER_WORD[base.n] ?? base.n} rustige loopjes op ongeveer dit tempo.`,
  };
}

export function deviationSentence(d: Pick<HeartRateDeviation, 'deltaBpm'>): string {
  const n = Math.abs(d.deltaBpm);
  return `Hartslag ${n} ${n === 1 ? 'slag' : 'slagen'} ${d.deltaBpm > 0 ? 'hoger' : 'lager'} dan normaal bij dit tempo`;
}

export const deviationPaceText = (d: Pick<HeartRateDeviation, 'paceSec'>): string => `Gem. hartslag bij ${formatPace(d.paceSec)} per km`;

export type SignState = 'open' | 'muted';

/** Amber while nothing is filled in, dim once you opened the sheet or chose something. */
export function signState(deviation: unknown, entry: InfluenceEntry | undefined, signOn: boolean | undefined): SignState | undefined {
  if (!deviation || signOn === false) return undefined;
  return entry && (entry.seen || entry.reasons.length > 0 || entry.excludeHeartRate) ? 'muted' : 'open';
}

export interface KnownFact {
  reason: InfluenceReason;
  title: string;
  // In words: "22 graden bij de start, uit het weer".
  source: string;
}

export type FactTarget = { kind: 'log'; log: SessionLog } | { kind: 'day'; date: string };

export interface KnownFactsInput {
  target: FactTarget;
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  recovery: readonly RecoveryMetric[];
  illness: readonly IllnessEpisode[] | undefined;
  judgments?: readonly NightJudgment[];
  // For a caller that has them ready for many targets.
  ignoredNights?: ReadonlySet<string>;
  // Built once by `buildFactIndex`, for many targets.
  index?: FactIndex;
  // With 'uit' there are no suggestions.
  cause: InfluenceCause | undefined;
}

const feels = (log: SessionLog): number | undefined => {
  const c = log.detail?.conditions;
  return c ? (c.feelsC ?? c.tempC) : undefined;
};

interface FactIndex {
  logsByDate: ReadonlyMap<string, readonly SessionLog[]>;
  recordByDate: ReadonlyMap<string, RecoveryMetric>;
  templateById: ReadonlyMap<string, SessionTemplate>;
  // Outdoor trainings with weather, oldest first.
  weatherBySport: ReadonlyMap<string, readonly SessionLog[]>;
}

function buildFactIndex(logs: readonly SessionLog[], templates: readonly SessionTemplate[], recovery: readonly RecoveryMetric[]): FactIndex {
  const logsByDate = new Map<string, SessionLog[]>();
  for (const l of logs) {
    const list = logsByDate.get(l.completedDate);
    if (list) list.push(l);
    else logsByDate.set(l.completedDate, [l]);
  }
  const metricsByDate = new Map<string, RecoveryMetric[]>();
  for (const m of recovery) {
    const list = metricsByDate.get(m.date);
    if (list) list.push(m);
    else metricsByDate.set(m.date, [m]);
  }
  const recordByDate = new Map<string, RecoveryMetric>();
  for (const [date, list] of metricsByDate) {
    const rec = dayRecord(date, list);
    if (rec) recordByDate.set(date, rec);
  }
  const weatherBySport = new Map<string, SessionLog[]>();
  for (const l of logs) {
    if (feels(l) === undefined || isIndoorLog(l)) continue;
    const sport = logSport(l) ?? '';
    const list = weatherBySport.get(sport);
    if (list) list.push(l);
    else weatherBySport.set(sport, [l]);
  }
  for (const list of weatherBySport.values()) list.sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  return { logsByDate, recordByDate, templateById: new Map(templates.map((t) => [t.id, t])), weatherBySport };
}

// Warmer than your earlier trainings of the same sport, by at least the difference that counts in the comparison of
// runs.
function warmFact(log: SessionLog, ix: FactIndex): KnownFact | undefined {
  const own = feels(log);
  if (own === undefined || isIndoorLog(log)) return undefined;
  // The list is sorted by time: find the place of this training, then walk back over the most recent earlier ones.
  const list = ix.weatherBySport.get(logSport(log) ?? '') ?? [];
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].completedAt < log.completedAt) lo = mid + 1;
    else hi = mid;
  }
  const from = addDays(log.completedDate, -WINDOW_DAYS);
  const temps: number[] = [];
  for (let i = lo - 1; i >= 0 && temps.length < MAX_BASELINE; i--) {
    const l = list[i];
    // completedAt and completedDate can differ by a day because of the time zone, so stop only well outside the
    // window.
    if (l.completedDate < addDays(from, -2)) break;
    if (l.completedDate < from) continue;
    if (l.id !== log.id) temps.push(feels(l) as number);
  }
  if (temps.length < MIN_BASELINE || own - median(temps) < TEMP_SAME_C) return undefined;
  const shown = Math.round(log.detail?.conditions?.tempC ?? own);
  return { reason: 'warm', title: 'Warm', source: `${formatNumberNL(shown, 0)} graden bij de start, uit het weer` };
}

export function knownFacts(input: KnownFactsInput): KnownFact[] {
  if (input.cause === 'uit') return [];
  const ix = input.index ?? buildFactIndex(input.logs, input.templates, input.recovery);
  const facts: KnownFact[] = [];
  const isLog = input.target.kind === 'log';
  const date = input.target.kind === 'log' ? input.target.log.completedDate : input.target.date;

  if (input.target.kind === 'log') {
    const warm = warmFact(input.target.log, ix);
    if (warm) facts.push(warm);
  }

  // For a training the leg day of the day before counts, for a day note that day itself.
  const legDay = isLog ? addDays(date, -1) : date;
  const targetId = input.target.kind === 'log' ? input.target.log.id : undefined;
  const heavy = (ix.logsByDate.get(legDay) ?? []).find((l) => {
    if (l.id === targetId) return false;
    const t = ix.templateById.get(l.templateId);
    return !!t && makesHeavyLegDay(t, l);
  });
  if (heavy) {
    const name = ix.templateById.get(heavy.templateId)?.name ?? 'Training';
    facts.push({ reason: 'zware_beendag', title: isLog ? 'Zware beendag gisteren' : 'Zware beendag', source: `${name}, uit je logboek` });
  }

  // The night before a training, or the night after a day. A night nobody answered for counts as short; "Niet goed
  // gemeten" does not.
  const morning = isLog ? date : addDays(date, 1);
  const record = ix.recordByDate.get(morning);
  if (record?.sleepMinutes !== undefined && record.sleepMinutes < SHORT_NIGHT_MINUTES && !(input.ignoredNights ?? ignoredNightDates(input.judgments, input.recovery)).has(morning)) {
    facts.push({ reason: 'kort_geslapen', title: 'Kort geslapen', source: `${sleepLabel(record.sleepMinutes)} slaap, van je horloge` });
  }

  const ill = (input.illness ?? []).some((e) => e.startDate <= date && (e.endDate === undefined || e.endDate >= date));
  if (ill) facts.push({ reason: 'ziek', title: 'Ziek', source: 'uit je ziekmelding' });
  return facts;
}

export interface DerivedFactsInput {
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  recovery: readonly RecoveryMetric[];
  illness: readonly IllnessEpisode[] | undefined;
  judgments?: readonly NightJudgment[];
}

// In days, as long as the mornings from intervals.icu are kept.
const FACT_WINDOW_DAYS = 400;

/**
 * What ASCEND knows by itself, as notes that are never stored: one per training and one per day, in the place where
 * your own note would be, so that the same counting applies. They do not depend on "Mogelijke oorzaak". An illness
 * counts once per period, on its first morning inside the window.
 */
export function derivedFactEntries(input: DerivedFactsInput): InfluenceEntry[] {
  let to = '';
  let first = '9999-12-31';
  for (const m of input.recovery) {
    if (m.date > to) to = m.date;
    if (m.date < first) first = m.date;
  }
  for (const l of input.logs) {
    if (l.completedDate > to) to = l.completedDate;
    if (l.completedDate < first) first = l.completedDate;
  }
  if (to === '') return [];
  const oldest = addDays(to, -FACT_WINDOW_DAYS);
  const from = first > oldest ? first : oldest;
  const ix = buildFactIndex(input.logs, input.templates, input.recovery);
  const ignoredNights = ignoredNightDates(input.judgments, input.recovery);
  // Illness is handled per period below, so it is left out here.
  const base = { logs: input.logs, templates: input.templates, recovery: input.recovery, illness: undefined, ignoredNights, index: ix, cause: 'patroon' as const };
  const out: InfluenceEntry[] = [];
  for (const log of input.logs) {
    if (log.completedDate < from) continue;
    const facts = knownFacts({ ...base, target: { kind: 'log', log } });
    if (facts.length > 0) out.push({ id: `fact-log-${log.id}`, date: log.completedDate, logId: log.id, reasons: facts.map((f) => ({ reason: f.reason })), updatedAt: '' });
  }
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const facts = knownFacts({ ...base, target: { kind: 'day', date: d } });
    if (facts.length > 0) out.push({ id: `fact-day-${d}`, date: d, reasons: facts.map((f) => ({ reason: f.reason })), updatedAt: '' });
  }
  for (const e of input.illness ?? []) {
    const morning = e.startDate > from ? e.startDate : from;
    if (morning > to || (e.endDate !== undefined && e.endDate < morning)) continue;
    // A day note affects the morning after it, so the date is one day earlier.
    out.push({ id: `fact-ill-${e.id}`, date: addDays(morning, -1), reasons: [{ reason: 'ziek' }], updatedAt: '' });
  }
  return out;
}

/** What already stands as a known fact is not offered as a chip. */
export function chipsWithout(chips: readonly InfluenceReason[], facts: readonly KnownFact[]): InfluenceReason[] {
  const taken = new Set(facts.map((f) => f.reason));
  return chips.filter((c) => !taken.has(c));
}

export const EXCLUDE_LOG_EXPLAIN = 'Deze training telt niet mee in Tempo bij zone 2 en niet als vergelijking voor je volgende lopen.';
