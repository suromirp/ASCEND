// The trainings that only get another length when a proposal is accepted, over the whole plan. The first two weeks by
// date; after that per kind of training, so that a change far ahead is named without a list of months. Pure.

import type { Program } from '../../models/program';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { inDutch } from '../../text/language';
import { weekText } from '../../text/week';
import { addDays, formatDateNL, weekdayInTextNL } from '../../utils/dates';
import { NEAR_DAYS, type LengthRow } from './changeCounts';
import { plannedMinutesOf, withDurationScope, withFixedMinutesOf, type DurationScope } from './substitutions';

const NEAR_NAMED = 8;

interface LengthSide {
  sessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  program: Program | null | undefined;
  /** The duration registers of this side. Absent: those of now. */
  scope?: DurationScope;
}

const dayNL = (iso: string) => `${weekdayInTextNL(iso)} ${formatDateNL(iso)}`;

// As the screens show them.
function minutesOf({ sessions, templates, program, scope }: LengthSide, today: string): Map<string, number> {
  const byId = new Map(templates.map((t) => [t.id, t]));
  return withFixedMinutesOf(sessions, () => withDurationScope(scope, () => new Map(sessions.flatMap((s): [string, number][] => {
    const t = byId.get(s.templateId);
    return !t || s.status === 'skipped' || s.scheduledDate < today || t.type === 'recovery' ? [] : [[s.id, plannedMinutesOf(s, t, program)]];
  }))));
}

interface LengthOptions {
  today: string;
  /** The last day whose changed rows the proposal lists one by one: a fixed length that comes or goes stands there. */
  listedUntil: string;
  /** Trainings that are done keep their length. */
  logged?: ReadonlySet<string | undefined>;
  /** The templates a sentence elsewhere in the proposal already covers past the first two weeks. */
  told?: ReadonlySet<string>;
  /** The rows that have a line of their own already. */
  named?: ReadonlySet<string>;
}

/**
 * `count` is the number of trainings behind the lines, and `rows` are all of them, also those another sentence covers.
 * The minutes that Week shows are compared and not the stored field, because a fixed length that goes changes them too. A training that becomes another one has its own line.
 */
export function lengthChanges(was: LengthSide, now: LengthSide, { today, listedUntil, logged = new Set(), told = new Set(), named = new Set() }: LengthOptions): { lines: string[]; count: number; rows: LengthRow[] } {
  const [before, after] = [minutesOf(was, today), minutesOf(now, today)];
  const rows = new Map(was.sessions.map((s) => [s.id, s]));
  const names = new Map(now.templates.map((t) => [t.id, t.name]));
  const until = addDays(today, NEAR_DAYS);
  const all = [...now.sessions].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)).flatMap((s) => {
    const [row, old, next] = [rows.get(s.id), before.get(s.id), after.get(s.id)];
    if (!row || old === undefined || next === undefined || old === next || row.templateId !== s.templateId || logged.has(s.id)) return [];
    if (row.plannedMinutes !== s.plannedMinutes && row.scheduledDate <= listedUntil) return [];
    return [{ row: s.id, id: s.templateId, date: s.scheduledDate, old, next }];
  });
  const changed = all.filter((c) => !named.has(c.row) && (c.date <= until || !told.has(c.id)));
  // With more than this by date, the first two weeks go per kind as well.
  const byDate = changed.filter((c) => c.date <= until).length <= NEAR_NAMED;
  const near = byDate ? changed.filter((c) => c.date <= until) : [];
  const later = new Map<string, typeof changed>();
  for (const c of changed) if (!near.includes(c)) later.set(c.id, [...(later.get(c.id) ?? []), c]);
  return inDutch(() => {
    const one = (c: (typeof changed)[number]) => weekText.lengths.one(names.get(c.id) ?? 'Training', dayNL(c.date), c.old, c.next);
    const grouped = [...later].map(([id, list]) => {
      if (list.length === 1) return one(list[0]);
      const longer = list.filter((l) => l.next > l.old).length;
      return weekText.lengths.many(names.get(id) ?? 'Training', dayNL(list[0].date), longer, list.length - longer, Math.max(...list.map((l) => Math.abs(l.next - l.old))));
    });
    return { lines: [...near.map(one), ...grouped], count: changed.length, rows: all.map((c) => ({ id: c.row, date: c.date })) };
  });
}
