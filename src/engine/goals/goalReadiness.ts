// One percentage per goal: the (weighted) average of the meters of its kind, each capped at 100%. The meters, targets
// and windows are data in data/goalKinds.ts. 100% only appears when every meter that counts is full, otherwise it
// stops at 99. A meter without a requirement in the goal is left out. A meter that cannot be measured yet does not
// count, but is named as missing.

import { weightedGapWeakest } from './goalGap';
import type { GoalDetails, GoalKindId, GoalRequirement, TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { GOAL_KINDS, variantOf, type EvidenceLabel, type GoalKindDefinition, type MeterSpec, type MeterType, type NeedRule } from '../../data/goalKinds';
import { SPORT_IDS } from '../../data/sports';
import { addDays, formatHoursMinutesNL } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { typicalDayValue } from './goalRoute';
import { logSport } from '../history/sports';
import { descentOf, routeDayRows, type RouteDayRow } from './standing';

/** The number of days back that the change compares with ("+6 in 4 weken"). */
export const COMPARE_DAYS = 28;

type PartUnit = 'kg' | 'min' | 'm' | 'dagen' | 'km';

/** The part that holds the days since your last descent, a moment beside the other parts, which are amounts. */
export const LAST_DESCENT = 'laatste afdaling';

/** One comparison within a meter: your best next to what the goal asks. */
export interface MeterPart {
  name: string;
  unit: PartUnit;
  best: number;
  need: number;
  bestDate?: string;
  /** From 0 to 1, capped. */
  share: number;
  /** "9 van 14 kg" */
  text: string;
}

interface GoalMeter {
  key: string;
  label: string;
  parts: MeterPart[];
  /** The average of the parts, from 0 to 1. */
  share: number;
  text: string;
  /** One sentence on why this meter counts. */
  why: string;
  type: MeterType;
  /** How certain the target is. */
  evidence: EvidenceLabel;
}

export interface MissingMeter {
  key: string;
  label: string;
  reason: string;
}

export interface GoalReadiness {
  /** From 0 to 100, or undefined when there is nothing to measure yet. */
  percent: number | undefined;
  meters: GoalMeter[];
  missing: MissingMeter[];
  weakest?: GoalMeter;
  sentence: string;
  weakestSentence?: string;
  /** "Hier is nog niets van gemeten: je langste zwemmen." */
  missingSentence?: string;
  /** For a goal of one long day: 100% is a share of that day. */
  derivedNote?: string;
  change?: number;
}

/** What the caller brings for a meter that does not come from logs. The share is already 0 to 1. */
export interface ExternalValue {
  share: number;
  text: string;
}

export interface ReadinessOptions {
  /** How the goal is called in the sentences, such as { the: 'de GR5', your: 'je GR5' }. */
  naming?: { the: string; your: string };
  external?: (meterId: string, today: string) => ExternalValue | undefined;
  /** Overrides the cap on days in a row from GoalDetails.homeDaysInRow and the kind. */
  homeDays?: number;
  /**
   * Weight per meter key. Without it every meter weighs the same; a meter that is missing in it gets
   * DEFAULT_METER_WEIGHT.
   */
  weights?: Record<string, number>;
  /**
   * The ISO day on which the goal was made. Less than four weeks ago there is nothing to compare with, and a value of
   * 0 four weeks back is no starting point either: a new goal never shows a jump from 0.
   */
  since?: string;
}

const DEFAULT_METER_WEIGHT = 0.2;

export interface GoalReadinessInput {
  kind: GoalKindId;
  details?: GoalDetails;
  /** These win over the details. Without them they are built from the details. */
  requirements?: GoalRequirement[];
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

function fmt(n: number): string {
  return formatNumberNL(n, Number.isInteger(n) ? 0 : 1);
}

function valueText(unit: PartUnit, n: number): string {
  if (unit === 'min') return formatHoursMinutesNL(n);
  if (unit === 'kg') return `${fmt(n)} kg`;
  if (unit === 'km') return `${fmt(n)} km`;
  if (unit === 'dagen') return `${fmt(n)} ${n === 1 ? 'dag' : 'dagen'}`;
  return `${fmt(n)} m`;
}

// The number as the screen shows it. The share is calculated on this value, because otherwise "5 uur 30 min van 5 uur
// 30 min" could stand at 99%.
function shown(unit: PartUnit, n: number): number {
  return unit === 'kg' || unit === 'km' || unit === 'dagen' ? Math.round(n * 10) / 10 : Math.round(n);
}

function buildPart(name: string, unit: PartUnit, best0: number, need0: number, bestDate?: string, shareOverride?: number, textOverride?: string): MeterPart {
  const best = shown(unit, best0);
  const need = shown(unit, need0);
  const share = shareOverride ?? (need > 0 ? clamp01(best / need) : 0);
  // "9 van 14 kg": the unit once, at the end.
  const of = unit === 'min'
    ? `${formatHoursMinutesNL(best)} van ${formatHoursMinutesNL(need)}`
    : unit === 'dagen'
      ? `${fmt(best)} van ${fmt(need)}`
      : `${fmt(best)} van ${valueText(unit, need)}`;
  return { name, unit, best, need, bestDate, share, text: textOverride ?? of };
}

/**
 * For a goal of one long day 100% is a share of that day: 1.0 up to 3 hours, down in a straight line to 0.6 at 8
 * hours and 0.5 from 12 hours. Derived, not tested.
 */
export function dayShareOf(dayMinutes: number): number {
  const hours = dayMinutes / 60;
  if (hours <= 3) return 1;
  if (hours <= 8) return 1 - (0.4 * (hours - 3)) / 5;
  if (hours < 12) return 0.6 - (0.1 * (hours - 8)) / 4;
  return 0.5;
}

const DAY_SHARE_NOTE = '100% is hier een aandeel van de doeldag: 1,0 tot 3 uur, 0,6 bij 8 uur en 0,5 vanaf 12 uur. Dat is een afgeleide keuze, niet getoetst.';

let reqCounter = 0;
function req(kind: GoalRequirement['kind'], scope: GoalRequirement['scope'], amount: number, unit: string): GoalRequirement {
  return { id: `det-${kind}-${reqCounter++}`, kind, scope, target: { amount, unit } as GoalRequirement['target'] };
}

/** In the shape that standing.ts#routeDayRows reads. */
export function requirementsFromDetails(kind: GoalKindId, details: GoalDetails | undefined): GoalRequirement[] {
  const d = details ?? {};
  const out: GoalRequirement[] = [];
  const def = GOAL_KINDS[kind];
  const multi = kind === 'trek_hut' || kind === 'trek_tent';
  // A trek gives totals and a number of days, mountaineering gives its heavy day.
  const scope: GoalRequirement['scope'] = multi ? 'TOTAL_EVENT' : kind === 'mountaineering' ? 'PER_DAY' : 'SINGLE_EVENT';
  if (d.distanceKm !== undefined && d.distanceKm > 0) out.push(req('distance', scope, d.distanceKm, 'km'));
  if (d.gainM !== undefined && d.gainM > 0) out.push(req('elevationGain', scope, d.gainM, 'm'));
  if (d.lossM !== undefined && d.lossM > 0) out.push(req('elevationLoss', scope, d.lossM, 'm'));
  if (multi && d.days !== undefined && d.days > 0) out.push(req('eventDays', 'TOTAL_EVENT', d.days, 'days'));
  if (d.packKg !== undefined && d.packKg > 0 && (def.dayShare === false || kind === 'mountaineering' || d.packKg >= 5)) out.push(req('packWeight', 'SINGLE_EVENT', d.packKg, 'kg'));
  if ((multi || kind === 'mountaineering') && d.days !== undefined && d.days > 1) out.push(req('consecutiveDays', 'CONSECUTIVE_DAYS', d.days, 'days'));
  return out;
}

const ENDURANCE_FALLBACK = ['hiking', 'running', 'cycling'];

function matches(log: SessionLog, sports: readonly string[]): boolean {
  if (sports.includes('strength')) return log.type === 'strength';
  if (log.type === 'strength' || log.type === 'recovery') return false;
  const sport = logSport(log);
  const list = sports.length > 0 ? sports : ENDURANCE_FALLBACK;
  if (sport && list.includes(sport)) return true;
  // An adventure without another sport counts as hiking.
  return list.includes('hiking') && (log.type === 'hiking' || log.type === 'adventure') && sport === undefined;
}

function inWindow(logs: SessionLog[], today: string, days: number, sports: readonly string[]): SessionLog[] {
  const since = addDays(today, -days);
  return logs.filter((l) => l.completedDate >= since && l.completedDate <= today && matches(l, sports));
}

const kmOf = (l: SessionLog): number => (l.outdoorData ?? l.cardioData)?.distanceKm ?? 0;
const gainOf = (l: SessionLog): number => {
  const d = l.outdoorData ?? l.cardioData;
  return d && !d.estimatedElevation ? d.elevationGainM ?? 0 : 0;
};

function bestOf(list: SessionLog[], value: (l: SessionLog) => number): { best: number; bestDate?: string } {
  let top: SessionLog | undefined;
  for (const l of list) if (!top || value(l) > value(top)) top = l;
  return top && value(top) > 0 ? { best: value(top), bestDate: top.completedDate } : { best: 0 };
}

function longestRun(dates: string[]): number {
  const sorted = [...new Set(dates)].sort();
  let best = 0;
  let run = 0;
  sorted.forEach((d, i) => {
    const gap = i > 0 ? Math.round((Date.parse(d) - Date.parse(sorted[i - 1])) / 86_400_000) : 0;
    run = i > 0 && gap === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

function resolveNeed(rule: NeedRule, details: GoalDetails, variant: string | undefined): number | undefined {
  const num = (k: keyof GoalDetails): number | undefined => {
    const x = details[k];
    return typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : undefined;
  };
  switch (rule.from) {
    case 'detail': return num(rule.key);
    case 'fixed': return (variant ? rule.byVariant?.[variant] : undefined) ?? rule.value;
    case 'guideline': return num(rule.key) ?? rule.value;
    case 'fractionOf': {
      const base = num(rule.key);
      if (base === undefined) return rule.fallback;
      const f = (variant ? rule.variants?.[variant] : undefined) ?? { factor: rule.factor, max: rule.max };
      const value = base * f.factor;
      return f.max !== undefined ? Math.min(value, f.max) : value;
    }
    default: return undefined;
  }
}

function applies(spec: MeterSpec, details: GoalDetails, variant: string | undefined): boolean {
  const a = spec.appliesWhen;
  if (!a) return true;
  if ('variant' in a) return variant !== undefined && a.variant.includes(variant);
  const x = details[a.key];
  if (typeof x !== 'number') return false;
  return (a.atLeast === undefined || x >= a.atLeast) && (a.atMost === undefined || x <= a.atMost);
}

interface Ctx {
  def: GoalKindDefinition;
  details: GoalDetails;
  variant: string | undefined;
  requirements: GoalRequirement[];
  logs: SessionLog[];
  today: string;
  options: ReadinessOptions;
  naming: { the: string; your: string };
  legacyTrek: boolean;
}

type Measured = { meter: GoalMeter } | { missing: MissingMeter } | undefined;

function makeMeter(spec: MeterSpec, parts: MeterPart[], why: string): GoalMeter {
  const share = parts.reduce((n, p) => n + p.share, 0) / parts.length;
  // Climbing and descending together: "450 en 300 van 1.000 m" when both ask the same.
  let text = parts.map((p) => p.text).join(' en ');
  if (parts.length === 2 && parts[0].need === parts[1].need) text = `${fmt(parts[0].best)} en ${fmt(parts[1].best)} van ${valueText(parts[0].unit, parts[0].need)}`;
  return { key: spec.id, label: spec.label, parts, share, text, why, type: spec.type, evidence: spec.need.evidence };
}

function measureRoute(spec: MeterSpec, ctx: Ctx, rows: RouteDayRow[]): Measured {
  const row = (key: RouteDayRow['key']) => rows.find((r) => r.key === key);
  const rule = spec.need.value;
  const dayShare = rule.from === 'hikingDay' || rule.from === 'detail' ? !!rule.dayShare : false;
  const { details, naming, def } = ctx;
  const time = row('tijd');
  const dayMinutes = details.expectedMinutes && def.dayShare ? details.expectedMinutes : time?.need;
  const share = dayShare && dayMinutes ? dayShareOf(dayMinutes) : 1;
  const up = row('stijgen');
  const down = row('dalen');
  const dist = typicalDayValue(ctx.requirements, 'distance')?.value;

  switch (spec.metric) {
    case 'rugzak': {
      const pack = row('rugzak');
      if (!pack) return undefined;
      const why = ctx.legacyTrek
        ? `Het rugzakdoel van ${naming.your} is ${fmt(pack.need)} kg. Telt je zwaarste rugzak op een wandeling van de laatste acht weken.`
        : spec.why;
      return { meter: makeMeter(spec, [buildPart('rugzak', 'kg', pack.best, pack.need, pack.bestDate)], why) };
    }
    case 'langsteDag': {
      if (!time) return undefined;
      const need = (dayMinutes ?? time.need) * share;
      let why = spec.why;
      if (ctx.legacyTrek) {
        const day = dist ? `Een gewone dag van ${formatNumberNL(dist.amount, 1)} km${up && down ? ` met ${fmt(up.need)} m omhoog en ${fmt(down.need)} m omlaag` : ''}` : 'Een gewone dag op de route';
        why = `${day} kost ongeveer ${formatHoursMinutesNL(time.need)} op pad. Telt je langste wandeling van de laatste acht weken.`;
      }
      return { meter: makeMeter(spec, [buildPart('langste dag', 'min', time.best, need, time.bestDate)], why) };
    }
    case 'stijgenDalen':
    case 'stijgen':
    case 'dalen': {
      const parts: MeterPart[] = [];
      if (spec.metric !== 'dalen' && up) parts.push(buildPart('stijging', 'm', up.best, up.need * share, up.bestDate));
      if (spec.metric !== 'stijgen' && down) parts.push(buildPart('daling', 'm', down.best, down.need * share, down.bestDate));
      if (parts.length === 0) return undefined;
      const why = ctx.legacyTrek
        ? 'Een gewone dag vraagt zoveel omhoog en omlaag. Bergaf kost je benen meer dan bergop, daarom tellen allebei. Telt je grootste dag van de laatste acht weken.'
        : spec.why;
      return { meter: makeMeter(spec, parts, why) };
    }
    case 'dagenOpRij': {
      const days = row('dagen');
      if (!days) return undefined;
      const home = ctx.options.homeDays ?? details.homeDaysInRow ?? spec.homeDays ?? def.homeDaysInRow?.value ?? days.need;
      const cap = Math.min(days.need, home);
      let why = spec.why;
      if (ctx.legacyTrek) {
        const longer = days.need > cap
          ? `De tocht vraagt tot ${fmt(days.need)} dagen achter elkaar. Thuis oefen je er ${fmt(cap)}, een weekend met twee lange wandeldagen; de rest leer je op de tocht zelf.`
          : `Je tocht vraagt ${fmt(days.need)} lange dagen achter elkaar.`;
        why = `${longer} Telt dagen van minstens anderhalf uur wandelen, van de laatste acht weken.`;
      }
      return { meter: makeMeter(spec, [buildPart('dagen achter elkaar', 'dagen', days.best, cap)], why) };
    }
    default: return undefined;
  }
}

const ROUTE_METRICS = new Set(['rugzak', 'langsteDag', 'stijgenDalen', 'stijgen', 'dalen', 'dagenOpRij']);

function sportsOf(spec: MeterSpec): readonly string[] {
  return spec.sports;
}

function measureGeneric(spec: MeterSpec, ctx: Ctx): Measured {
  const { today, logs, details, variant } = ctx;
  const missing = (reason: string): Measured => ({ missing: { key: spec.id, label: spec.label, reason } });

  if (spec.needsSport && !(SPORT_IDS as readonly string[]).includes(spec.needsSport)) return missing('zwemmen telt nog niet mee in ASCEND');

  if (spec.metric === 'extern') {
    const value = ctx.options.external?.(spec.id, today);
    if (!value) return missing('nog niet gemeten');
    const share = clamp01(value.share);
    return { meter: { key: spec.id, label: spec.label, parts: [], share, text: value.text, why: spec.why, type: spec.type, evidence: spec.need.evidence } };
  }

  if (spec.metric === 'afdalenVers') {
    const foot = inWindow(logs, today, spec.windowDays.value, ['hiking', 'running']).filter((l) => descentOf(l) >= (spec.minDescentM ?? 100));
    const last = foot.reduce<string | undefined>((a, l) => (!a || l.completedDate > a ? l.completedDate : a), undefined);
    const needDays = typeof spec.need.value === 'object' && spec.need.value.from === 'fixed' ? spec.need.value.value : 14;
    if (!last) {
      const part = buildPart(LAST_DESCENT, 'dagen', spec.windowDays.value, needDays, undefined, 0, `geen afdaling in ${Math.round(spec.windowDays.value / 7)} weken`);
      return { meter: makeMeter(spec, [part], spec.why) };
    }
    const ago = Math.max(0, Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000));
    const full = spec.windowDays.value;
    const share = ago <= needDays ? 1 : clamp01(1 - (ago - needDays) / (full - needDays));
    const part = buildPart(LAST_DESCENT, 'dagen', ago, needDays, last, share, ago === 0 ? 'vandaag' : `${ago} ${ago === 1 ? 'dag' : 'dagen'} geleden`);
    return { meter: makeMeter(spec, [part], spec.why) };
  }

  const rule = spec.need.value;
  let need = resolveNeed(rule, details, variant);
  if (need === undefined) return missing('vul eerst in wat je doel vraagt');
  const list = inWindow(logs, today, spec.windowDays.value, sportsOf(spec));
  const weeks = spec.windowDays.value / 7;
  const name = spec.label.toLowerCase();

  switch (spec.metric) {
    case 'langsteMinuten': {
      const b = bestOf(list, (l) => l.durationMinutes);
      return { meter: makeMeter(spec, [buildPart(name, 'min', b.best, need, b.bestDate)], spec.why) };
    }
    case 'langsteKm': {
      const b = bestOf(list, kmOf);
      return { meter: makeMeter(spec, [buildPart(name, 'km', b.best, need, b.bestDate)], spec.why) };
    }
    case 'weekMinuten': {
      const total = list.reduce((n, l) => n + l.durationMinutes, 0);
      return { meter: makeMeter(spec, [buildPart(name, 'min', total / weeks, need)], spec.why) };
    }
    case 'weekKm': {
      const total = list.reduce((n, l) => n + kmOf(l), 0);
      return { meter: makeMeter(spec, [buildPart(name, 'km', total / weeks, need)], spec.why) };
    }
    case 'weekStijgen': {
      const buckets = Array.from({ length: Math.ceil(weeks) }, () => 0);
      for (const l of list) {
        const ago = Math.round((Date.parse(today) - Date.parse(l.completedDate)) / 86_400_000);
        const i = Math.min(buckets.length - 1, Math.floor(ago / 7));
        buckets[i] += gainOf(l);
      }
      return { meter: makeMeter(spec, [buildPart(name, 'm', Math.max(0, ...buckets), need)], spec.why) };
    }
    case 'krachtdagen': {
      const days = new Set(list.map((l) => l.completedDate)).size;
      return { meter: makeMeter(spec, [buildPart(name, 'dagen', days / weeks, need)], spec.why) };
    }
    case 'reeksDagen': {
      const home = ctx.options.homeDays ?? details.homeDaysInRow ?? spec.homeDays ?? Infinity;
      need = Math.min(need, home);
      const planned = details.distanceKm !== undefined && details.days !== undefined && details.days > 0 ? details.distanceKm / details.days : undefined;
      const counts = spec.dayDistanceShare && planned
        ? (l: SessionLog) => kmOf(l) >= spec.dayDistanceShare!.value * planned
        : (l: SessionLog) => l.durationMinutes >= (spec.minDayMinutes ?? 90);
      const run = longestRun(list.filter(counts).map((l) => l.completedDate));
      return { meter: makeMeter(spec, [buildPart('dagen achter elkaar', 'dagen', run, need)], spec.why) };
    }
    default: return undefined;
  }
}

const COUNT_WORD = ['nul', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht'];

function sentenceOf(meters: GoalMeter[], the: string): string {
  const items = meters.map((m) => `je ${m.label.toLowerCase()} ${m.text}`);
  const list = items.length > 1 ? `${items.slice(0, -1).join(', ')} en ${items.at(-1)}` : items[0];
  if (meters.length === 1) return `Dit telt één ding dat ${the} vraagt: ${list}.`;
  return `Zo sta je ervoor, gemiddeld over ${COUNT_WORD[meters.length] ?? meters.length} dingen die ${the} vraagt: ${list}.`;
}

function compute(input: GoalReadinessInput, logs: SessionLog[], today: string, options: ReadinessOptions): Omit<GoalReadiness, 'change'> {
  const def = GOAL_KINDS[input.kind];
  const details = input.details ?? {};
  const requirements = input.requirements && input.requirements.length > 0 ? input.requirements : requirementsFromDetails(input.kind, details);
  const naming = options.naming ?? { the: 'je doel', your: 'je doel' };
  const variant = variantOf(input.kind, details);
  const ctx: Ctx = {
    def, details, variant, requirements, logs, today, options, naming,
    legacyTrek: input.kind === 'trek_hut' || input.kind === 'trek_tent',
  };
  const rows = routeDayRows(requirements, logs, today).filter((r) => r.need > 0);

  const meters: GoalMeter[] = [];
  const missing: MissingMeter[] = [];
  for (const spec of def.meters) {
    if (!applies(spec, details, variant)) continue;
    const result = ROUTE_METRICS.has(spec.metric) ? measureRoute(spec, ctx, rows) : measureGeneric(spec, ctx);
    if (!result) continue;
    if ('meter' in result) meters.push(result.meter);
    else missing.push(result.missing);
  }

  const missingSentence = missing.length > 0
    ? `Hier is nog niets van gemeten: ${missing.map((m) => `je ${m.label.toLowerCase()}`).join(', ').replace(/, ([^,]*)$/, ' en $1')}.`
    : undefined;

  if (meters.length === 0) {
    return { percent: undefined, meters, missing, sentence: missingSentence ?? 'Nog niets te meten. Dat komt met trainingen die meetellen.', missingSentence };
  }

  const weightOf = (m: GoalMeter) => options.weights ? options.weights[m.key] ?? DEFAULT_METER_WEIGHT : 1;
  const totalWeight = meters.reduce((n, m) => n + weightOf(m), 0);
  const mean = meters.reduce((n, m) => n + m.share * weightOf(m), 0) / totalWeight;
  // A meter without weight does not count in the number, so it does not decide whether everything is full either.
  const full = meters.every((m) => m.share >= 1 || weightOf(m) <= 0);
  const percent = full ? 100 : Math.min(99, Math.round(mean * 100));
  // The largest weighted gap. A meter without weight can never be the one with the most to win.
  const weakest = weightedGapWeakest(meters, weightOf);
  const usesShare = def.dayShare && meters.some((m) => m.evidence === 'afgeleid');

  return {
    percent,
    meters,
    missing,
    weakest,
    sentence: sentenceOf(meters, naming.the),
    weakestSentence: weakest ? `Hier is nog het meeste te winnen: ${weakest.label.toLowerCase()}, ${weakest.text}.` : undefined,
    missingSentence,
    derivedNote: usesShare ? DAY_SHARE_NOTE : undefined,
  };
}

/** With the difference compared with four weeks ago. */
export function computeGoalReadiness(input: GoalReadinessInput, logs: SessionLog[], today: string, options: ReadinessOptions = {}): GoalReadiness {
  const now = compute(input, logs, today, options);
  if (now.percent === undefined) return now;
  const before = compute(input, logs, addDays(today, -COMPARE_DAYS), options);
  // With `since` there must have been a value four weeks ago already.
  const existed = options.since === undefined || (options.since <= addDays(today, -COMPARE_DAYS) && (before.percent ?? 0) > 0);
  // A meter that did not exist four weeks ago, such as a new test run, would make the difference look real. Only for
  // goals with weights of their own.
  const sameBasis = options.weights === undefined || (now.meters.length === before.meters.length && now.meters.every((m, i) => before.meters[i].key === m.key));
  const change = existed && sameBasis && before.percent !== undefined && (before.percent > 0 || now.percent > 0) ? now.percent - before.percent : undefined;
  return { ...now, change };
}

/** "+6 in 4 weken", "-3 in 4 weken", "gelijk aan 4 weken geleden" */
export function changeLabel(change: number | undefined): string | undefined {
  if (change === undefined) return undefined;
  const weeks = COMPARE_DAYS / 7;
  if (change === 0) return `gelijk aan ${weeks} weken geleden`;
  return `${change > 0 ? '+' : '-'}${Math.abs(change)} in ${weeks} weken`;
}

/** A goal without a kind has no readiness number. */
export function readinessInputOf(goal: Pick<TrainingGoal, 'kind' | 'details' | 'requirements'>): GoalReadinessInput | undefined {
  return goal.kind ? { kind: goal.kind, details: goal.details, requirements: goal.requirements } : undefined;
}
