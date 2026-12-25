import { cleanSportCounting, parseSportHandling, type SportCounting, type SportHandlingMap } from '../../engine/history/sportRole';
import { COUNTED_SPORTS } from '../../data/sports';
import { TRAINING_KINDS, type KindAmountMap } from '../../data/trainingKinds';
import { parseKindAmounts } from '../../engine/history/kindAmount';
import { parseCustomSports, type CustomSport } from '../../engine/history/customSport';
import type { PlannedSession, SessionLog } from '../../models/training';
import { parseSportRestOffers, type SportRestOffer } from '../../engine/history/sportRestOffer';

// Only known sports stay, with a role they can have and real fixed appointments.
export function migrateSportHandling(raw: unknown): { value: SportHandlingMap | undefined; skipped: number } {
  return parseSportHandling(raw);
}

// Only the known choices stay.
export function migrateSportCounting(raw: unknown): { value: Partial<SportCounting> | undefined; skipped: number } {
  return cleanSportCounting(raw);
}

// `countedSport` stays only as a known sport. Without it the log is a normal training.
export function migrateLogCountedSport(log: SessionLog): SessionLog {
  if (!('countedSport' in log)) return log;
  const value = (log as { countedSport?: unknown }).countedSport;
  if (COUNTED_SPORTS.some((s) => s.id === value)) return log;
  const { countedSport: _wrong, ...rest } = log as SessionLog & { countedSport?: unknown };
  void _wrong;
  return rest as SessionLog;
}

// `fixed`, a fixed appointment, stays only with a known sport, a day of 1 to 7 and a known intensity; the row itself
// stays as it was.
export function migratePlannedFixed(s: PlannedSession): PlannedSession {
  if (!('fixed' in s)) return s;
  const f = (s as { fixed?: unknown }).fixed as Record<string, unknown> | undefined;
  const ok = !!f && typeof f === 'object' && COUNTED_SPORTS.some((c) => c.id === f.sport)
    && typeof f.day === 'number' && Number.isInteger(f.day) && f.day >= 1 && f.day <= 7
    && (f.intensity === 'low' || f.intensity === 'moderate' || f.intensity === 'high');
  if (ok) {
    // The week is optional: a damaged one is dropped, and the row then reads its own week.
    if ('week' in f! && !(typeof f!.week === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f!.week))) {
      const { week: _w, ...fixed } = f!;
      void _w;
      return { ...s, fixed: fixed as PlannedSession['fixed'] };
    }
    return s;
  }
  const { fixed: _wrong, ...rest } = s as PlannedSession & { fixed?: unknown };
  void _wrong;
  return rest as PlannedSession;
}

// Only known kinds stay, with less or more.
export function migrateKindAmount(raw: unknown): { value: KindAmountMap | undefined; skipped: number } {
  return parseKindAmounts(raw);
}

// `amount` stays only with a known kind and a known change; the row itself stays as it was.
export function migratePlannedAmount(s: PlannedSession): PlannedSession {
  if (!('amount' in s)) return s;
  const a = (s as { amount?: unknown }).amount as Record<string, unknown> | undefined;
  if (a && typeof a === 'object' && TRAINING_KINDS.some((k) => k.id === a.kind) && (a.change === 'extra' || a.change === 'left_out')) return s;
  const { amount: _wrong, ...rest } = s as PlannedSession & { amount?: unknown };
  void _wrong;
  return rest as PlannedSession;
}

// A sport of your own has a type, a place where you feel it and a role; at most twenty.
export function migrateCustomSports(raw: unknown): { value: CustomSport[] | undefined; skipped: number } {
  return parseCustomSports(raw);
}

// `customSport` stays only as an id of a sport of your own.
export function migrateLogCustomSport(log: SessionLog): SessionLog {
  if (!('customSport' in log)) return log;
  const v = (log as { customSport?: unknown }).customSport;
  if (typeof v === 'string' && /^custom_[a-z0-9_]{1,60}$/.test(v)) return log;
  const { customSport: _wrong, ...rest } = log as SessionLog & { customSport?: unknown };
  void _wrong;
  return rest as SessionLog;
}

// Only `true` stays.
export function migrateLogRpeAssumed(log: SessionLog): SessionLog {
  if (!('rpeAssumed' in log) || (log as { rpeAssumed?: unknown }).rpeAssumed === true) return log;
  const { rpeAssumed: _wrong, ...rest } = log as SessionLog & { rpeAssumed?: unknown };
  void _wrong;
  return rest as SessionLog;
}

// Reads `sportRestOffers`. No key leaves the list on the device alone. A damaged line is dropped and counted. The
// order stays, because the last line per id holds. What is older than 30 days only goes when the app reads the list.
export function migrateSportRestOffers(raw: unknown): { list: SportRestOffer[] | undefined; skipped: number } {
  return parseSportRestOffers(raw);
}

// An unknown value is dropped, and the advice then holds.
export function migrateSportRestKeep(raw: unknown): { value: 'blijft' | 'vanzelf' | undefined; skipped: number } {
  if (raw === undefined) return { value: undefined, skipped: 0 };
  return raw === 'blijft' || raw === 'vanzelf' ? { value: raw, skipped: 0 } : { value: undefined, skipped: 1 };
}
