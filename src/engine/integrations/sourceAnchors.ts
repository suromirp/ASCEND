// The numbers of a source are only a start for the maximum of someone without runs of their own: the threshold of a source is
// never taken over, because the estimate of a watch can be far off per person, and a maximum of the source follows that
// same source upwards until your own runs say something. The resting heart rate is the middle of your mornings. Every change is a line in the history (models/heartAnchor.ts);
// nothing is erased.

import type { AnchorEntry, AnchorSource } from '../../models/heartAnchor';
import type { RecoveryMetric } from '../../models/metrics';
import type { SourceHeartAnchors } from '../../models/sourceAnchors';
import type { ZoneAnswer } from '../../models/zoneAnswer';
import { addDays, toISODate } from '../../utils/dates';
import { backAnchor, currentAnchor, trimAnchors, typeAnchor, type AnchorPatch } from '../body/heartAnchors';
import { heartIsAuto } from '../body/heartMode';
import type { HeartRateSettings } from '../body/heartRateZones';
import { heartRateProblem } from '../forge/session/inputLimits';
import { orderBySource } from './sourcePrecedence';

/** These numbers are an estimate and not measured. */
export const SOURCE_ANCHOR_RULES = {
  // The maximum moves only when the source is at least this many beats higher.
  maxMinRise: 3,
  // Resting heart rate: the window in days, and how many of those need a number.
  restWindowDays: 28,
  restMinDays: 14,
  // The number moves only at this many beats of difference.
  restMinShift: 2,
  // A number you once typed or put back gives way only when the mornings moved this many beats since then.
  restManualShift: 3,
} as const;

interface Settings {
  heartRate?: HeartRateSettings;
  heartRateHistory?: AnchorEntry[];
  zoneAnswers?: ZoneAnswer[];
  sourceAnchors?: unknown;
  ownMaxHr?: unknown;
  sourceMaxApplied?: unknown;
}

// Every source other than intervals.icu counts as the watch.
function anchorSourceOf(source: string): AnchorSource {
  return source === 'intervals.icu' ? 'intervals.icu' : 'horloge';
}

const dayOf = (iso: string | undefined): string | undefined => {
  if (!iso) return undefined;
  const t = new Date(iso);
  return Number.isFinite(t.getTime()) ? toISODate(t) : undefined;
};

const withEntries = (settings: Settings, entries: AnchorEntry[]): AnchorEntry[] => trimAnchors([...(settings.heartRateHistory ?? []), ...entries]);

function markLast(patch: AnchorPatch, mark: Partial<AnchorEntry>): AnchorPatch {
  const list = patch.heartRateHistory;
  if (list.length === 0) return patch;
  return { ...patch, heartRateHistory: [...list.slice(0, -1), { ...list[list.length - 1], ...mark }] };
}

/** Whether the maximum still waits for a number, or has the one of a source: only then the source counts. */
export function maxFollowsSource(settings: Settings): boolean {
  if (!heartIsAuto(settings, 'maxHr')) return false;
  if (settings.heartRate?.maxHr === undefined) return true;
  const top = currentAnchor(settings, 'maxHr');
  return top?.source === 'intervals.icu' || top?.source === 'horloge';
}

/** Undefined when nothing changes. Not for someone whose own runs say what the maximum is: the caller checks that. */
export function sourceMaxPatch(settings: Settings, src: SourceHeartAnchors | undefined, today: string): (AnchorPatch & { sourceMaxApplied: Record<string, number> }) | undefined {
  if (!maxFollowsSource(settings) || !src || src.failed || src.maxHr === undefined) return undefined;
  const hr = settings.heartRate ?? {};
  const now = hr.maxHr;
  const value = Math.round(src.maxHr);
  // Only upwards, and only from a difference that matters.
  if (now !== undefined && value - now < SOURCE_ANCHOR_RULES.maxMinRise) return undefined;
  if (heartRateProblem('maxHr', value, hr)) return undefined;
  const source = anchorSourceOf(src.source);
  // The same value of the same source comes only once, so that a number you put back or typed over it stays. The memory
  // for that is a field of its own (`sourceMaxApplied`), because the history is cut off at a maximum number of lines.
  const applied = readApplied(settings.sourceMaxApplied);
  if (takenOver(settings, source, value)) return undefined;
  const patch = typeAnchor(settings, 'maxHr', value, today, source, dayOf(src.readAt) ?? today);
  return patch ? { ...markLast(patch, { auto: true }), sourceMaxApplied: { ...applied, [source]: value } } : undefined;
}

// In `sourceMaxApplied` a number below zero went with a restored back-up while nobody refused it: that one may come again,
// also when the history still has its line.
/** This number of the source was taken over before. The history answers for settings from before `sourceMaxApplied`. */
export function takenOver(settings: { sourceMaxApplied?: unknown; heartRateHistory?: AnchorEntry[] }, source: AnchorSource, value: number): boolean {
  const last = readApplied(settings.sourceMaxApplied)[source];
  if (last === -value) return false;
  return last === value || (settings.heartRateHistory ?? []).some((e) => e.field === 'maxHr' && e.source === source && e.value === value && !!e.auto);
}

/**
 * `sourceMaxApplied` after a restore. What the device took over stays known, so a number you put back yourself stays
 * refused. Only a number that was the maximum and went with the restore may come again.
 */
export function appliedAfterRestore(before: { sourceMaxApplied?: unknown; heartRate?: HeartRateSettings }, file: unknown, maxHr: number | undefined): Record<string, number> | undefined {
  const out = readApplied(file);
  const was = before.heartRate?.maxHr;
  for (const [source, value] of Object.entries(readApplied(before.sourceMaxApplied))) {
    if (value > 0 && (was === maxHr || value !== was)) out[source] = value;
    else if (out[source] !== Math.abs(value)) out[source] = -Math.abs(value);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** The numbers of a source that were taken over here and then replaced, by going back or typing another one, not by the app itself. */
export function refusedApplied(settings: { sourceMaxApplied?: unknown; heartRateHistory?: AnchorEntry[] }): Record<string, number> {
  const lines = (settings.heartRateHistory ?? []).filter((e) => e.field === 'maxHr');
  const refused = ([source, value]: [string, number]) => lines.some((e, i) => !!e.auto && e.source === source && e.value === value && i < lines.length - 1 && !(lines[i + 1].auto && !lines[i + 1].back));
  return Object.fromEntries(Object.entries(readApplied(settings.sourceMaxApplied)).filter(refused));
}

/** The last value taken over per source. */
export function readApplied(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v);
  return out;
}

export interface MorningRest {
  /** Days in the window with a number. */
  days: number;
  /** Undefined below the minimum number of days. */
  value?: number;
  lastDay?: string;
}

/**
 * One number per day; with two sources the first in the fixed order of sources. The median and not the mean, so that
 * one outlier does not move it.
 */
export function restFromMornings(metrics: readonly RecoveryMetric[], today: string): MorningRest {
  const from = addDays(today, -SOURCE_ANCHOR_RULES.restWindowDays);
  const perDay = new Map<string, number>();
  for (const m of orderBySource(metrics)) {
    const v = m.restingHeartRate;
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) continue;
    if (m.date <= from || m.date > today || perDay.has(m.date)) continue;
    perDay.set(m.date, v);
  }
  const days = perDay.size;
  if (days === 0) return { days };
  const lastDay = [...perDay.keys()].sort().at(-1);
  if (days < SOURCE_ANCHOR_RULES.restMinDays) return { days, lastDay };
  const sorted = [...perDay.values()].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = Math.round(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
  return heartRateProblem('restingHr', value, {}) ? { days, lastDay } : { days, value, lastDay };
}

type RestState = { kind: 'empty' } | { kind: 'auto' | 'legacy'; value: number } | { kind: 'manual'; value: number; ref: number };

/** `manual` is a number you typed or put back; `ref` is what the mornings said at that moment. */
export function restState(settings: Settings): RestState {
  const value = settings.heartRate?.restingHr;
  if (value === undefined) return { kind: 'empty' };
  const last = (settings.heartRateHistory ?? []).filter((e) => e.field === 'restingHr').at(-1);
  if (!last || last.value !== value) return { kind: 'legacy', value };
  if (last.auto && !last.back) return { kind: 'auto', value };
  return { kind: 'manual', value, ref: last.against ?? value };
}

function autoRestEntry(settings: Settings, value: number, rest: MorningRest, today: string): AnchorPatch {
  const hr = settings.heartRate ?? {};
  const entries: AnchorEntry[] = [];
  // A number without a line gets one first, so that one tap back gives that number.
  if (hr.restingHr !== undefined && !currentAnchor(settings, 'restingHr')) entries.push({ field: 'restingHr', value: hr.restingHr, source: 'zelf', changedOn: today, baseline: true });
  entries.push({ field: 'restingHr', value, source: 'ochtenden', ...(rest.lastDay ? { measuredOn: rest.lastDay } : {}), changedOn: today, auto: true });
  return { heartRate: { ...hr, restingHr: value }, heartRateHistory: withEntries(settings, entries) };
}

/** Undefined when nothing changes. */
export function restPatch(settings: Settings, rest: MorningRest, today: string): AnchorPatch | undefined {
  if (!heartIsAuto(settings, 'restingHr') || rest.value === undefined) return undefined;
  if (heartRateProblem('restingHr', rest.value, settings.heartRate ?? {})) return undefined;
  const state = restState(settings);
  if (state.kind === 'manual') {
    if (Math.abs(rest.value - state.ref) < SOURCE_ANCHOR_RULES.restManualShift || rest.value === state.value) return undefined;
  } else if (state.kind !== 'empty' && Math.abs(rest.value - state.value) < SOURCE_ANCHOR_RULES.restMinShift) {
    return undefined;
  }
  return autoRestEntry(settings, rest.value, rest, today);
}

/** The line remembers what the mornings said at that moment. Clearing the field puts it back on automatic. */
export function typeRest(settings: Settings, value: number | undefined, rest: MorningRest, today: string): AnchorPatch | undefined {
  const patch = typeAnchor(settings, 'restingHr', value, today);
  if (!patch || value === undefined || rest.value === undefined) return patch;
  return markLast(patch, { against: rest.value });
}

/** Going back is a choice of your own too and holds until the mornings move. */
export function backRest(settings: Settings, rest: MorningRest, today: string): AnchorPatch | undefined {
  const patch = backAnchor(settings, 'restingHr', today);
  if (!patch || rest.value === undefined) return patch;
  return markLast(patch, { against: rest.value });
}

export function restToAuto(settings: Settings, rest: MorningRest, today: string): AnchorPatch | undefined {
  if (rest.value === undefined || restState(settings).kind !== 'manual') return undefined;
  if (heartRateProblem('restingHr', rest.value, settings.heartRate ?? {})) return undefined;
  return autoRestEntry(settings, rest.value, rest, today);
}
