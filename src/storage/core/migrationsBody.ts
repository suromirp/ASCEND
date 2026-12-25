import { isPlausibleFatPct } from '../../engine/body/bodyFat';
import { isHealthConnectWeight } from '../../engine/body/bodyWeight';
import { HC_MAX_KG, HC_MIN_KG } from '../../engine/integrations/healthConnectWeight';
import type { NightJudgment, WeeklyHealthCheck } from '../../models/checkIn';
import { MAX_LEG_EASE_DAYS, type LegEaseDay } from '../../models/legEase';
import type { InjuryNote } from '../../models/injury';
import type { SweatEntry, SweatPre } from '../../models/sweat';
import type { AlcoholAmount, InfluenceEntry, InfluenceReason, InfluenceReasonNote } from '../../models/influence';
import { AMOUNTS, MAX_LABEL_LENGTH, REASON_LABEL } from '../../data/influenceReasons';
import type { ExternalOneRm, OneRmReading, RecoveryMetric, WeightEntry } from '../../models/metrics';
import type { MetricSource } from '../../models/sessionMeasures';
import { ISO_DAY, isObj, fin } from './migrationsShared';

// Reads `settings.nightJudgments`, your own verdict on a night the watch only partly measured. No key means "not in
// this backup", so the device keeps its own. A record without a date or a known verdict is dropped and counted;
// damaged minutes or a damaged estimate lose only themselves, because the verdict is still true. One verdict per
// date, the last one wins.
export function migrateNightJudgments(raw: unknown): { list: NightJudgment[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const byDate = new Map<string, NightJudgment>();
  let skipped = 0;
  for (const item of raw) {
    const j = typeof item === 'object' && item !== null && !Array.isArray(item) ? (item as Record<string, unknown>) : undefined;
    if (!j || typeof j.date !== 'string' || !ISO_DAY.test(j.date.slice(0, 10)) || (j.verdict !== 'klopt' && j.verdict !== 'niet_goed')) {
      skipped++;
      continue;
    }
    const hours = typeof j.hours === 'number' && Number.isInteger(j.hours) && j.hours >= 5 && j.hours <= 9 ? j.hours : undefined;
    if (j.hours !== undefined && hours === undefined) skipped++;
    // The sleep the watch showed when you judged. Without it the verdict still holds.
    const minutes = typeof j.minutes === 'number' && Number.isFinite(j.minutes) && j.minutes > 0 && j.minutes <= 1440 ? j.minutes : undefined;
    if (j.minutes !== undefined && minutes === undefined) skipped++;
    byDate.set(j.date.slice(0, 10), {
      date: j.date.slice(0, 10),
      verdict: j.verdict,
      ...(minutes !== undefined ? { minutes } : {}),
      ...(j.verdict === 'niet_goed' && hours !== undefined ? { hours } : {}),
      ...(j.verdict === 'niet_goed' && hours === undefined && j.hoursSkipped === true ? { hoursSkipped: true } : {}),
    });
  }
  return { list: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)), skipped };
}

// Reads `settings.legEaseDays`, what you chose on a day with tired legs. No key leaves the choices on the device
// alone. A record without a date, a training or a known choice is dropped and counted; a damaged reason or index
// loses only itself. Per date and training the last one wins, and the last MAX_LEG_EASE_DAYS stay.
const LEG_EASE_REASONS = ['spierpijn', 'flink', 'harde-loop', 'index'] as const;
export function migrateLegEaseDays(raw: unknown): { list: LegEaseDay[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const byKey = new Map<string, LegEaseDay>();
  let skipped = 0;
  for (const item of raw) {
    const d = typeof item === 'object' && item !== null && !Array.isArray(item) ? (item as Record<string, unknown>) : undefined;
    if (!d || typeof d.date !== 'string' || !ISO_DAY.test(d.date.slice(0, 10)) || typeof d.plannedSessionId !== 'string' || d.plannedSessionId === '' || (d.choice !== 'lichter' && d.choice !== 'liever-niet')) {
      skipped++;
      continue;
    }
    const reasons = Array.isArray(d.reasons) ? d.reasons.filter((r): r is LegEaseDay['reasons'][number] => (LEG_EASE_REASONS as readonly unknown[]).includes(r)) : [];
    const index = typeof d.index === 'number' && Number.isFinite(d.index) && d.index >= 0 && d.index <= 200 ? Math.round(d.index * 10) / 10 : 0;
    const at = typeof d.at === 'string' && !Number.isNaN(Date.parse(d.at)) ? d.at : `${d.date.slice(0, 10)}T00:00:00.000Z`;
    byKey.set(`${d.date.slice(0, 10)}|${d.plannedSessionId}`, { date: d.date.slice(0, 10), plannedSessionId: d.plannedSessionId, choice: d.choice, reasons, index, at });
  }
  const list = [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at)).slice(-MAX_LEG_EASE_DAYS);
  return { list, skipped };
}

// Reads `settings.sweatEntries`, your own weighings around a training. No key leaves those on the device alone. A
// record without id, training, date or kind is dropped and counted, and so is one without a single usable number; a
// damaged number loses only itself. Per training the last one wins.
const SWEAT_RANGES = {
  weightBeforeKg: [20, 300],
  weightAfterKg: [20, 300],
  drankMl: [0, 10000],
  peeMl: [0, 3000],
  watchMl: [1, 10000],
  tempC: [-40, 55],
} as const;

export function migrateSweatEntries(raw: unknown): { list: SweatEntry[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const byLog = new Map<string, SweatEntry>();
  let skipped = 0;
  for (const item of raw) {
    const r = typeof item === 'object' && item !== null && !Array.isArray(item) ? (item as Record<string, unknown>) : undefined;
    if (
      !r ||
      typeof r.id !== 'string' || !r.id ||
      typeof r.logId !== 'string' || !r.logId ||
      typeof r.date !== 'string' || !ISO_DAY.test(r.date.slice(0, 10)) ||
      (r.activity !== 'run' && r.activity !== 'walk') ||
      typeof r.durationMinutes !== 'number' || !Number.isFinite(r.durationMinutes) || r.durationMinutes <= 0 || r.durationMinutes > 2000
    ) {
      skipped++;
      continue;
    }
    const entry: SweatEntry = {
      id: r.id,
      logId: r.logId,
      date: r.date.slice(0, 10),
      activity: r.activity,
      durationMinutes: Math.round(r.durationMinutes),
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : `${r.date.slice(0, 10)}T00:00:00.000Z`,
    };
    for (const key of Object.keys(SWEAT_RANGES) as (keyof typeof SWEAT_RANGES)[]) {
      const v = r[key];
      if (v === undefined) continue;
      const [lo, hi] = SWEAT_RANGES[key];
      if (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi) entry[key] = v;
      else skipped++;
    }
    const weighed = entry.weightBeforeKg !== undefined && entry.weightAfterKg !== undefined;
    if (!weighed && entry.watchMl === undefined) {
      skipped++;
      continue;
    }
    const seen = byLog.get(entry.logId);
    if (!seen || entry.updatedAt >= seen.updatedAt) byLog.set(entry.logId, entry);
  }
  return { list: [...byLog.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), skipped };
}

// Reads `settings.sweatPre`, your weight from before a training, kept until the log of that day is there. No key
// leaves the list on the device alone. A record without a real date or outside 20 to 300 kg is dropped and counted;
// per day the last one wins.
export function migrateSweatPre(raw: unknown): { list: SweatPre[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const byDate = new Map<string, SweatPre>();
  let skipped = 0;
  for (const item of raw) {
    const r = typeof item === 'object' && item !== null && !Array.isArray(item) ? (item as Record<string, unknown>) : undefined;
    if (
      !r ||
      typeof r.date !== 'string' || !ISO_DAY.test(r.date.slice(0, 10)) ||
      typeof r.weightKg !== 'number' || !Number.isFinite(r.weightKg) || r.weightKg < 20 || r.weightKg > 300
    ) {
      skipped++;
      continue;
    }
    const date = r.date.slice(0, 10);
    const pre: SweatPre = { date, weightKg: r.weightKg, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : `${date}T00:00:00.000Z` };
    const seen = byDate.get(date);
    if (!seen || pre.updatedAt >= seen.updatedAt) byDate.set(date, pre);
  }
  return { list: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)), skipped };
}

// Reads `InjuryNote.kind` and `InjuryNote.side`. A note without them is pain, and a back part without a side reads as
// `midden`. A damaged value loses only that field. An older app that reads a newer backup sees soreness as plain
// pain: the price of not raising the schema.
const INJURY_KINDS = ['spierpijn', 'stijf', 'pijn'];
const INJURY_SIDES = ['links', 'midden', 'rechts', 'beide'];
// `fromLogId`, the log that a pain came from, stays only as a text that is not empty; the complaint itself always
// stays.
export function migrateInjuryNote(note: InjuryNote): InjuryNote {
  if (typeof note !== 'object' || note === null || (!('kind' in note) && !('side' in note) && !('fromLogId' in note))) return note;
  const { kind, side, fromLogId, ...rest } = note;
  const out: InjuryNote = rest;
  if (typeof kind === 'string' && INJURY_KINDS.includes(kind)) out.kind = kind as InjuryNote['kind'];
  if (typeof side === 'string' && INJURY_SIDES.includes(side)) out.side = side as InjuryNote['side'];
  if (typeof fromLogId === 'string' && fromLogId.length > 0 && fromLogId.length <= 200) out.fromLogId = fromLogId;
  return out;
}

// `laterOn`, the day you pressed "Niet nu" on the card "Hoe voelt je lijf?", stays only as a date.
export function migrateWeeklyHealthCheck(check: WeeklyHealthCheck): WeeklyHealthCheck {
  if (typeof check !== 'object' || check === null || !('laterOn' in check)) return check;
  const { laterOn, ...rest } = check;
  return typeof laterOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(laterOn) ? check : rest;
}

// Reads `mornings` of a backup: resting heart rate, HRV, sleep and sleep score per morning. No key means "not in this
// backup", so the device keeps its own. A morning without a real date or without one valid number is dropped and
// counted. A number outside what a body can do loses only itself, with the same limits as when it is fetched.
const MORNING_SOURCES: readonly MetricSource[] = ['manual', 'garmin', 'health-connect', 'macrofactor', 'import'];
const MORNING_LIMITS = { restingHeartRate: [25, 150], hrv: [1, 400], sleepMinutes: [10, 20 * 60], sleepScore: [0, 100] } as const;

export function migrateMornings(raw: unknown): { list: RecoveryMetric[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const byId = new Map<string, RecoveryMetric>();
  let skipped = 0;
  for (const item of raw) {
    const r = item as Record<string, unknown> | null;
    if (!r || typeof r !== 'object' || typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
      skipped++;
      continue;
    }
    const source = MORNING_SOURCES.includes(r.source as MetricSource) ? (r.source as MetricSource) : 'import';
    // Without an id it gets one from its own source, so that a morning you filled in never passes for one from
    // intervals.icu, which is recognised by its `intervals.icu:` prefix.
    const id = typeof r.id === 'string' && r.id.length > 0 ? r.id : `${source}:${r.date}`;
    const metric: RecoveryMetric = { id, date: r.date, source };
    for (const key of Object.keys(MORNING_LIMITS) as (keyof typeof MORNING_LIMITS)[]) {
      const v = r[key];
      const [min, max] = MORNING_LIMITS[key];
      if (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max) metric[key] = v;
    }
    if (Object.keys(metric).length === 3) {
      skipped++;
      continue;
    }
    byId.set(id, metric);
  }
  return { list: [...byId.values()], skipped };
}

// Reads `settings.externalOneRm`, the 1RM per exercise as another source reports it. No key means unknown and never
// empty, so the device keeps its own. A reading without a real date or outside 0 to 1000 kg is dropped and counted,
// and so is a series without name, source or readings. What stays is sorted, one reading per day. Nothing is
// repaired: a comparison on invented numbers is worse than none.
const ONE_RM_SOURCES: MetricSource[] = ['manual', 'garmin', 'health-connect', 'macrofactor', 'import'];
const MAX_ONE_RM_SERIES = 300;
const MAX_ONE_RM_POINTS = 3000;
const MAX_ONE_RM_KG = 1000;

export function migrateExternalOneRm(raw: unknown): { series: ExternalOneRm[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { series: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { series: undefined, skipped: 1 };
  const series: ExternalOneRm[] = [];
  let skipped = 0;
  for (const item of raw) {
    if (series.length >= MAX_ONE_RM_SERIES) {
      skipped++;
      continue;
    }
    if (!isObj(item) || typeof item.exerciseName !== 'string' || item.exerciseName.trim() === '' || item.exerciseName.length > 120 || !ONE_RM_SOURCES.includes(item.source as MetricSource) || !Array.isArray(item.points)) {
      skipped++;
      continue;
    }
    const days = new Map<string, number>();
    for (const p of item.points.slice(0, MAX_ONE_RM_POINTS)) {
      if (isObj(p) && typeof p.date === 'string' && ISO_DAY.test(p.date) && fin(p.kg) && p.kg > 0 && p.kg <= MAX_ONE_RM_KG) days.set(p.date, p.kg);
      else skipped++;
    }
    skipped += Math.max(0, item.points.length - MAX_ONE_RM_POINTS);
    if (days.size === 0) {
      skipped++;
      continue;
    }
    const points: OneRmReading[] = [...days].map(([date, kg]) => ({ date, kg })).sort((a, b) => a.date.localeCompare(b.date));
    series.push({ exerciseName: item.exerciseName.trim(), source: item.source as MetricSource, points });
  }
  return { series: series.length > 0 ? series : undefined, skipped };
}

// Reads `settings.weightEntries`. A `fatPct` outside 3 to 60 is dropped and counted while the weight of that day
// stays. A weighing from Health Connect may stand next to your own of the same day, so the limit is one per day and
// place. Two for the same place become one, the last in the file, and the other is counted. A Health Connect weight
// outside 30 to 250 kg is dropped and counted, as when it is read.
export function migrateWeightEntries(entries: WeightEntry[]): { entries: WeightEntry[]; skipped: number } {
  let skipped = 0;
  const byPlace = new Map<string, WeightEntry>();
  for (const e of entries) {
    const hc = isHealthConnectWeight(e);
    if (hc && !(e.kg >= HC_MIN_KG && e.kg <= HC_MAX_KG)) {
      skipped++;
      continue;
    }
    let clean = e;
    if ('fatPct' in e && !isPlausibleFatPct(e.fatPct)) {
      skipped++;
      clean = { ...e };
      delete clean.fatPct;
    }
    const place = `${e.date}|${hc ? 'hc' : 'own'}`;
    // The last one wins, on the place of the first.
    if (byPlace.has(place)) skipped++;
    byPlace.set(place, clean);
  }
  return { entries: [...byPlace.values()], skipped };
}

// Reads `settings.influences`, your own notes about a day or a training. No key leaves the notes on the device alone.
// A record without an id, a valid date or a readable list of reasons is dropped and counted; an unknown reason is
// left out; a damaged amount or label loses only itself, because the reason is still true. One note per id, the
// newest `updatedAt` wins.
const MAX_INFLUENCES = 2000;
const NO_TIME = '1970-01-01T00:00:00.000Z';

// One note per place: a training (`logId`) or a day (`date` without `logId`). Two notes for one place come from two
// devices. The newest `updatedAt` wins and on a tie the smaller id, so that the outcome never depends on the order.
export function dedupeInfluencesByPlace(list: readonly InfluenceEntry[]): InfluenceEntry[] {
  const byPlace = new Map<string, InfluenceEntry>();
  for (const e of list) {
    const key = e.logId ? `log:${e.logId}` : `day:${e.date}`;
    const cur = byPlace.get(key);
    if (!cur || e.updatedAt > cur.updatedAt || (e.updatedAt === cur.updatedAt && e.id < cur.id)) byPlace.set(key, e);
  }
  return [...byPlace.values()];
}

export function migrateInfluences(raw: unknown): { list: InfluenceEntry[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const byId = new Map<string, InfluenceEntry>();
  let skipped = 0;
  for (const item of raw) {
    if (!isObj(item) || typeof item.id !== 'string' || item.id === '' || item.id.length > 80 || typeof item.date !== 'string' || !ISO_DAY.test(item.date) || !Array.isArray(item.reasons)) {
      skipped++;
      continue;
    }
    // The place is part of the meaning, so a damaged `logId` drops the note instead of turning it into one about the
    // day.
    if (item.logId !== undefined && (typeof item.logId !== 'string' || item.logId === '')) {
      skipped++;
      continue;
    }
    const reasons: InfluenceReasonNote[] = [];
    const seen = new Set<InfluenceReason>();
    for (const r of item.reasons) {
      if (!isObj(r) || typeof r.reason !== 'string' || !Object.prototype.hasOwnProperty.call(REASON_LABEL, r.reason) || seen.has(r.reason as InfluenceReason)) {
        skipped++;
        continue;
      }
      const reason = r.reason as InfluenceReason;
      seen.add(reason);
      let amount: AlcoholAmount | undefined;
      if (r.amount !== undefined) {
        if (reason === 'alcohol' && AMOUNTS.includes(r.amount as AlcoholAmount)) amount = r.amount as AlcoholAmount;
        else skipped++;
      }
      let label: string | undefined;
      if (r.label !== undefined) {
        const text = typeof r.label === 'string' ? r.label.trim().slice(0, MAX_LABEL_LENGTH).trim() : '';
        if (reason === 'anders' && text !== '') label = text;
        else skipped++;
      }
      reasons.push({ reason, ...(amount ? { amount } : {}), ...(label ? { label } : {}) });
    }
    let updatedAt = NO_TIME;
    if (typeof item.updatedAt === 'string' && Number.isFinite(Date.parse(item.updatedAt))) updatedAt = item.updatedAt;
    else skipped++;
    if (item.excludeHeartRate !== undefined && typeof item.excludeHeartRate !== 'boolean') skipped++;
    if (item.seen !== undefined && typeof item.seen !== 'boolean') skipped++;
    const entry: InfluenceEntry = {
      id: item.id,
      date: item.date,
      ...(item.logId ? { logId: item.logId as string } : {}),
      reasons,
      ...(item.excludeHeartRate === true ? { excludeHeartRate: true } : {}),
      ...(item.seen === true ? { seen: true } : {}),
      updatedAt,
    };
    const earlier = byId.get(entry.id);
    if (!earlier || entry.updatedAt >= earlier.updatedAt) byId.set(entry.id, entry);
  }
  const unique = dedupeInfluencesByPlace([...byId.values()]);
  skipped += byId.size - unique.length;
  const list = unique.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  skipped += Math.max(0, list.length - MAX_INFLUENCES);
  return { list: list.slice(-MAX_INFLUENCES), skipped };
}
