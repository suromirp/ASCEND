// A correction is a number that differs from the fingerprint `sourceSync.seen`, which holds what the source said at the
// last look. A number that differs from the log but not from the fingerprint was changed in ASCEND and stays. Only
// numbers that the watch measures are replaced, never what the user filled in, and a field that the source no longer
// has stays. The old numbers are kept in `sourceSync.updated`: a deliberate exception to append-only logs, so it can
// always be put back.

import type { SessionLog } from '../../models/training';
import type { CardioMetric, OutdoorMetric, SourceField, SourceNumbers, SourceSync, SourceUpdate } from '../../models/sessionMeasures';
import { formatDateNL, localDateOf } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { sourceNumbers } from './activityImport/activityDraft';
import { durationLabel } from './activityImport/activityDescription';
import type { ExternalActivity } from './activityImport/externalActivity';
import { fromIntervals } from '../history/logSource';
import { isIndoorLog } from '../history/sports';
import { undoTrim } from '../history/trimLog';
import { blockKeyOf, MEASURED_FIELDS } from './watchAlign';
import { round as roundTo } from '../../utils/round';

type Block = CardioMetric | OutdoorMetric;

const SOURCE_FIELDS: SourceField[] = MEASURED_FIELDS.filter((f): f is SourceField => f !== 'estimatedElevation');

const ELEVATION: SourceField[] = ['elevationGainM', 'elevationLossM'];

// Equal at the precision the user sees: 6,9 and 6,93 km stay as they are.
const DECIMALS: Partial<Record<SourceField, number>> = { distanceKm: 1 };
const same = (field: SourceField, a: number, b: number) => roundTo(a, DECIMALS[field] ?? 0) === roundTo(b, DECIMALS[field] ?? 0);

function readField(log: SessionLog, field: SourceField): number | undefined {
  if (field === 'durationMinutes') return log.durationMinutes;
  const v = ((log[blockKeyOf(log)] as Block | undefined) as unknown as Record<string, unknown> | undefined)?.[field];
  return typeof v === 'number' ? v : undefined;
}

// Never a strength log or a log made by hand.
function followsSource(log: SessionLog): boolean {
  return fromIntervals(log) && log.type !== 'strength' && !!(log.cardioData ?? log.outdoorData);
}

// The climb of a treadmill or an estimate is no altitude, so there is no measurement to follow.
function noAltitude(log: SessionLog, treadmill: boolean): boolean {
  const block = log[blockKeyOf(log)] as Block | undefined;
  return treadmill || isIndoorLog(log) || block?.estimatedElevation === true;
}

interface SourceChange {
  field: SourceField;
  before: number | undefined;
  after: number;
}

type CorrectionKind =
  // A first look: the log gets only its fingerprint.
  | 'baseline'
  // The source changed, but the log says the same already; only the fingerprint moves.
  | 'quiet'
  | 'update'
  // The log is cut: the new numbers are offered, not written.
  | 'offer';

export interface CorrectionItem {
  log: SessionLog;
  activity: ExternalActivity;
  kind: CorrectionKind;
  changes: SourceChange[];
  next: SessionLog;
}

/** A field that the source no longer has is not a change, so nothing is taken away. */
export function changedAtSource(seen: SourceNumbers, current: SourceNumbers): SourceNumbers {
  const out: SourceNumbers = {};
  for (const field of SOURCE_FIELDS) {
    const now = current[field];
    if (now === undefined) continue;
    const was = seen[field];
    if (was === undefined || !same(field, was, now)) out[field] = now;
  }
  return out;
}

function differences(log: SessionLog, wanted: SourceNumbers, treadmill: boolean): SourceChange[] {
  const skipElevation = noAltitude(log, treadmill);
  const changes: SourceChange[] = [];
  for (const field of SOURCE_FIELDS) {
    const after = wanted[field];
    if (after === undefined) continue;
    if (skipElevation && ELEVATION.includes(field)) continue;
    const before = readField(log, field);
    if (before !== undefined && same(field, before, after)) continue;
    changes.push({ field, before, after });
  }
  return changes;
}

function write(log: SessionLog, changes: SourceChange[], sync: Omit<SourceSync, 'updated'>, now: Date): SessionLog {
  const key = blockKeyOf(log);
  const old = log[key] as Block;
  const block = { ...old } as unknown as Record<string, unknown>;
  const previous: SourceUpdate['previous'] = {};
  let durationMinutes = log.durationMinutes;
  for (const c of changes) {
    previous[c.field] = c.before ?? null;
    if (c.field === 'durationMinutes') durationMinutes = c.after;
    else block[c.field] = c.after;
  }
  const update: SourceUpdate = { at: now.toISOString(), block: key, previous };
  if (changes.some((c) => c.field === 'durationMinutes')) {
    block.durationMinutes = durationMinutes;
    if (old.durationMinutes !== log.durationMinutes) update.blockDurationMinutes = old.durationMinutes;
  }
  const next: SessionLog = { ...log, durationMinutes, [key]: block, sourceSync: { ...sync, updated: update } };
  const m = log.manualMeasured;
  if (m && !m.strength && m.block === key) {
    // restoreManual puts back only what is in `values`. A field that this update replaces for the first time goes in
    // with its old value, or null when it was not there, so that putting back takes it away. What is in there already
    // was typed in by hand and stays.
    const values = { ...m.values };
    for (const c of changes) if (!(c.field in values)) values[c.field] = c.before ?? null;
    next.manualMeasured = { ...m, values };
  }
  return next;
}

// A fingerprint without any number says nothing and counts as missing.
const hasNumbers = (seen: SourceNumbers | undefined): seen is SourceNumbers => !!seen && SOURCE_FIELDS.some((f) => typeof seen[f] === 'number');

const bound = (sync: SourceSync, activity: ExternalActivity): SourceSync => ({ ...sync, externalId: activity.externalId });

/** Undefined when there is nothing to write; a second round without a change always ends here. */
export function correctionFor(log: SessionLog, activity: ExternalActivity, on: boolean, now: Date): CorrectionItem | undefined {
  if (!followsSource(log) || log.externalId !== activity.externalId || activity.kind === 'strength') return undefined;
  const current = sourceNumbers(activity);
  const sync = log.sourceSync;
  if (!sync || !hasNumbers(sync.seen) || (sync.externalId !== undefined && sync.externalId !== activity.externalId)) {
    // Without a usable fingerprint the numbers of now become the baseline and nothing is guessed. A fingerprint for
    // another activity says nothing about this one, so what was kept next to it goes too.
    const keep = sync && sync.externalId === undefined ? { ...(sync.updated ? { updated: sync.updated } : {}), ...(sync.offered ? { offered: sync.offered } : {}) } : {};
    return { log, activity, kind: 'baseline', changes: [], next: { ...log, sourceSync: bound({ seen: current, ...keep }, activity) } };
  }
  // When it is off the fingerprint stays where it was, so that what changes meanwhile is taken over once it is on
  // again.
  if (!on) return undefined;

  const changedNow = changedAtSource(sync.seen, current);
  const seen: SourceNumbers = { ...sync.seen, ...current };
  const id = activity.externalId;
  const cut = !!log.trim;
  // What was offered is taken over as soon as the cut is gone.
  const wanted: SourceNumbers = cut ? changedNow : { ...(sync.offered ?? {}), ...changedNow };
  const nothingNew = Object.keys(changedNow).length === 0;
  if (nothingNew && (cut || !sync.offered)) return undefined;

  if (cut) {
    // Only what differs from the log as it is cut: when the same stretch was cut at the source there is nothing to
    // offer and only the fingerprint moves.
    const offered: SourceNumbers = {};
    for (const c of differences(log, { ...(sync.offered ?? {}), ...changedNow }, activity.treadmill)) offered[c.field] = c.after;
    const { offered: _old, ...rest } = sync;
    void _old;
    if (Object.keys(offered).length === 0) {
      return { log, activity, kind: 'quiet', changes: [], next: { ...log, sourceSync: { ...rest, seen, externalId: id } } };
    }
    return { log, activity, kind: 'offer', changes: [], next: { ...log, sourceSync: { ...rest, seen, offered, externalId: id } } };
  }

  const changes = differences(log, wanted, activity.treadmill);
  if (changes.length === 0) {
    // The log says it already, or the climb is no altitude: only the fingerprint moves.
    return { log, activity, kind: 'quiet', changes, next: { ...log, sourceSync: { seen, externalId: id, ...(sync.updated ? { updated: sync.updated } : {}) } } };
  }
  return { log, activity, kind: 'update', changes, next: write(log, changes, { seen, externalId: id }, now) };
}

export interface CorrectionPlan {
  items: CorrectionItem[];
  updated: number;
}

/** An activity that is not in the list, deleted at the source or older than the fetch, leaves its log as it is. */
export function planCorrections(activities: ExternalActivity[], logs: SessionLog[], options: { on: boolean; now: Date }): CorrectionPlan {
  const byId = new Map(activities.map((a) => [a.externalId, a]));
  const items: CorrectionItem[] = [];
  for (const log of logs) {
    const activity = log.externalId ? byId.get(log.externalId) : undefined;
    if (!activity) continue;
    const item = correctionFor(log, activity, options.on, options.now);
    if (item) items.push(item);
  }
  return { items, updated: items.filter((i) => i.kind === 'update').length };
}

/** Not while a cut covers the update: "Inkorten ongedaan maken" goes first. */
export const canRestoreSourceUpdate = (log: SessionLog): boolean => !!log.sourceSync?.updated && !log.trim;

/** The fingerprint stays at what the source says now, so that the same correction is not written again. */
export function restoreSourceUpdate(log: SessionLog): SessionLog {
  const sync = log.sourceSync;
  const u = sync?.updated;
  if (!sync || !u || log.trim) return log;
  const next: SessionLog = { ...log };
  const block = { ...((log[u.block] as Block | undefined) ?? {}) } as unknown as Record<string, unknown>;
  for (const [field, value] of Object.entries(u.previous) as [SourceField, number | null][]) {
    if (field === 'durationMinutes') {
      if (typeof value === 'number') {
        next.durationMinutes = value;
        block.durationMinutes = u.blockDurationMinutes ?? value;
      }
    } else if (value === null) delete block[field];
    else block[field] = value;
  }
  (next as unknown as Record<string, unknown>)[u.block] = block;
  next.sourceSync = { seen: sync.seen, ...(sync.externalId ? { externalId: sync.externalId } : {}), ...(sync.offered ? { offered: sync.offered } : {}) };
  return next;
}

/** "Cijfers overnemen" on a cut log: the cut is undone first, then the offered numbers are written. */
export function takeOverOffered(log: SessionLog, now: Date): SessionLog | undefined {
  const sync = log.sourceSync;
  if (!sync?.offered || !log.trim) return undefined;
  const open = undoTrim(log);
  const changes = differences(open, sync.offered, false);
  if (changes.length === 0) {
    const { offered, ...rest } = sync;
    void offered;
    return { ...open, sourceSync: rest };
  }
  return write(open, changes, { seen: sync.seen, ...(sync.externalId ? { externalId: sync.externalId } : {}) }, now);
}

const TEXT: Record<SourceField, (n: number) => string> = {
  durationMinutes: (n) => durationLabel(n * 60),
  distanceKm: (n) => `${formatNumberNL(n, 1)} km`,
  elevationGainM: (n) => `${formatNumberNL(n, 0)} m D+`,
  elevationLossM: (n) => `${formatNumberNL(n, 0)} m D−`,
  avgHeartRate: (n) => `hartslag ${n}`,
  maxHeartRate: (n) => `hoogste hartslag ${n}`,
  cadence: (n) => `cadans ${n}`,
};

function numbersText(values: Partial<Record<SourceField, number | null | undefined>>): string[] {
  const parts: string[] = [];
  for (const field of SOURCE_FIELDS) {
    const v = values[field];
    if (typeof v === 'number') parts.push(TEXT[field](v));
  }
  return parts;
}

export function sourceUpdateLine(log: SessionLog): string | undefined {
  const u = log.sourceSync?.updated;
  if (!u) return undefined;
  return `Bijgewerkt uit intervals.icu op ${formatDateNL(localDateOf(u.at))}`;
}

export function sourceUpdatePreviousLine(log: SessionLog): string | undefined {
  const u = log.sourceSync?.updated;
  if (!u) return undefined;
  const parts = numbersText(u.previous);
  return parts.length > 0 ? `Eerder: ${parts.join(', ')}` : undefined;
}

export function sourceOfferLine(log: SessionLog): string | undefined {
  const o = log.sourceSync?.offered;
  if (!o || !log.trim) return undefined;
  const parts = numbersText(o);
  if (parts.length === 0) return undefined;
  return `In intervals.icu staat nu anders: ${parts.join(', ')}. Je ingekorte versie blijft staan. Neem je de cijfers over, dan vervalt de inkorting.`;
}
