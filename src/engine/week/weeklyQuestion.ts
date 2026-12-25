// The question of the week is gone. The answers given before stay: the week review shows them (WeekReview.tsx), and a backup keeps and restores them.

import type { WeeklyIntention } from '../../models/checkIn';

export function intentionForWeek(list: WeeklyIntention[] | undefined, weekStart: string): WeeklyIntention | undefined {
  return list?.find((e) => e.weekStart === weekStart);
}

function sorted(list: WeeklyIntention[]): WeeklyIntention[] {
  return [...list].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}

/**
 * Restoring a backup never drops an answer that the device has, and an answer beats a week that was only postponed.
 * Otherwise the device's own record wins, as with the other history lists in the settings.
 */
export function mergeIntentions(incoming: WeeklyIntention[] | undefined, current: WeeklyIntention[] | undefined): WeeklyIntention[] | undefined {
  if (!incoming && !current) return undefined;
  const byWeek = new Map((incoming ?? []).map((e) => [e.weekStart, e]));
  for (const e of current ?? []) {
    const other = byWeek.get(e.weekStart);
    byWeek.set(e.weekStart, other?.answer && !e.answer ? other : e);
  }
  return sorted([...byWeek.values()]);
}

/**
 * Whether a record from a file can be trusted. Used on import, where a damaged line is dropped instead of reaching
 * the screen.
 */
export function isWeeklyIntention(v: unknown): v is WeeklyIntention {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const e = v as Record<string, unknown>;
  const optionalText = (x: unknown) => x === undefined || typeof x === 'string';
  return (
    typeof e.weekStart === 'string' && /^\d{4}-\d{2}-\d{2}/.test(e.weekStart)
    && typeof e.questionId === 'string' && e.questionId.length > 0
    && typeof e.question === 'string'
    && optionalText(e.answer) && optionalText(e.answeredAt) && optionalText(e.laterOn)
  );
}
