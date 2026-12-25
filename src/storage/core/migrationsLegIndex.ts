// Reads `legAnswers`, `legFactorLog` and `legIndexLearning`. A file without them means "not in this backup", so the
// device keeps its own; with nothing at all the factor is 1, the standard index. A damaged row is dropped and
// counted, and these steps never throw.

import type { LegAnswer, LegFactorEntry, LegFactorSource } from '../../models/legIndex';
import { ISO_DAY, isObj, fin } from './migrationsShared';

const LEGS: readonly LegAnswer['legs'][] = ['fris', 'stijf', 'spierpijn', 'flink', 'goed'];
const SOURCES: readonly LegFactorSource[] = ['akkoord', 'liever-niet', 'standaard', 'uit'];
// Far above what the app keeps itself, so that a damaged file cannot grow without limit.
export const MAX_LEG_ANSWERS = 400;
export const MAX_LEG_FACTOR_LOG = 200;

export function migrateLegAnswers(raw: unknown): { list: LegAnswer[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const byDate = new Map<string, LegAnswer>();
  let skipped = 0;
  for (const item of raw) {
    if (!isObj(item) || typeof item.date !== 'string' || !ISO_DAY.test(item.date) || !LEGS.includes(item.legs as LegAnswer['legs'])) {
      skipped++;
      continue;
    }
    // One row per date. The first one stays, because a row is never rewritten.
    if (byDate.has(item.date)) continue;
    const legs = item.legs as LegAnswer['legs'];
    byDate.set(item.date, {
      date: item.date, legs,
      ...(item.upper === true && (legs === 'spierpijn' || legs === 'flink') ? { upper: true as const } : {}),
      ...(item.from === 'voorstel' || item.from === 'zelf' ? { from: item.from } : {}),
    });
  }
  return { list: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_LEG_ANSWERS), skipped };
}

// Only the form the app writes with `toISOString`, in UTC and with milliseconds. Only that form sorts as text in
// order of time, which `currentLegFactor` relies on, so any other time is dropped and counted.
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
function isIsoInstant(value: string): boolean {
  if (!ISO_INSTANT.test(value)) return false;
  const t = Date.parse(value);
  return !Number.isNaN(t) && new Date(t).toISOString() === value;
}

export function migrateLegFactorLog(raw: unknown): { list: LegFactorEntry[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const list: LegFactorEntry[] = [];
  let skipped = 0;
  for (const item of raw) {
    if (!isObj(item) || typeof item.at !== 'string' || !isIsoInstant(item.at) || !SOURCES.includes(item.source as LegFactorSource) || !fin(item.factor)) {
      skipped++;
      continue;
    }
    // The app reads a factor outside the band as the limit; the stored number stays as it is.
    list.push({ at: item.at, factor: item.factor, source: item.source as LegFactorSource });
  }
  return { list: list.sort((a, b) => a.at.localeCompare(b.at)).slice(-MAX_LEG_FACTOR_LOG), skipped };
}
