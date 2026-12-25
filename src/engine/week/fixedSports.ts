// A fixed appointment for a sport that ASCEND does not plan becomes a fixed row in the week, and the rest is planned
// around it. The row carries your lock, so the planning never moves it. This step runs first in the planning run, so
// that the race block, the free days and the week check work around it. A past or logged row always stays.

import { COUNTED_SPORTS, anySportDefinition, type CountedSportId } from '../../data/sports';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { parseSportHandling, type FixedSlot, type SportHandlingMap } from '../history/sportRole';
import { sportTemplateId } from '../history/sportTemplate';
import { dayRules } from './dayRules';

// How far ahead the fixed rows stand; the daily run adds the weeks after that.
const FIXED_WEEKS_AHEAD = 8;

export interface FixedRow {
  sport: CountedSportId;
  date: string;
  slot: FixedSlot;
}

// On a day of a holiday without training or of a trek, a fixed appointment lapses.
function leaveBlocks(date: string, leave: readonly LeavePeriod[] | undefined): LeavePeriod | undefined {
  return (leave ?? []).find((p) => (p.kind === 'no_training' || p.kind === 'trek') && date >= p.startDate && date <= p.endDate);
}

/** The fixed rows of one week: per sport with the role "Vaste dag", per chosen day. */
export function fixedSessionsForWeek(weekStart: string, handling: SportHandlingMap | undefined, leave?: readonly LeavePeriod[]): FixedRow[] {
  const monday = mondayOfWeek(weekStart);
  const rows: FixedRow[] = [];
  const read = parseSportHandling(handling).value ?? {};
  for (const s of COUNTED_SPORTS) {
    const h = read[s.id];
    if (h?.role !== 'fixed') continue;
    for (const slot of h.fixed ?? []) {
      const date = addDays(monday, slot.day - 1);
      if (leaveBlocks(date, leave)) continue;
      rows.push({ sport: s.id, date, slot });
    }
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

/** The fixed appointments that fall in a holiday or trek and lapse, for a note in the proposal. */
export function fixedInLeave(from: string, until: string, handling: SportHandlingMap | undefined, leave: readonly LeavePeriod[] | undefined): { sport: CountedSportId; date: string; period: LeavePeriod }[] {
  return fixedOnDays(from, until, handling, leave, leaveBlocks);
}

/**
 * The fixed appointments that fall in a period without a gym and stay, for a note in the proposal, so you see them
 * before Akkoord. A club sport needs no gym, and ASCEND does not know whether you will be there. The first period
 * that covers the day counts.
 */
export function fixedKeptInNoGym(from: string, until: string, handling: SportHandlingMap | undefined, leave: readonly LeavePeriod[] | undefined): { sport: CountedSportId; date: string; period: LeavePeriod }[] {
  const rules = dayRules({ today: from, leave });
  const noGymKeeps = (date: string) => (rules.noGymPeriod(date) ? (leave ?? []).find((p) => p.kind === 'no_gym' && date >= p.startDate && date <= p.endDate) : undefined);
  return fixedOnDays(from, until, handling, leave, noGymKeeps);
}

function fixedOnDays(from: string, until: string, handling: SportHandlingMap | undefined, leave: readonly LeavePeriod[] | undefined, pick: (date: string, leave: readonly LeavePeriod[] | undefined) => LeavePeriod | undefined): { sport: CountedSportId; date: string; period: LeavePeriod }[] {
  const out: { sport: CountedSportId; date: string; period: LeavePeriod }[] = [];
  const read = parseSportHandling(handling).value ?? {};
  for (let w = mondayOfWeek(from); w <= until; w = addDays(w, 7)) {
    for (const s of COUNTED_SPORTS) {
      const h = read[s.id];
      if (h?.role !== 'fixed') continue;
      for (const slot of h.fixed ?? []) {
        const date = addDays(w, slot.day - 1);
        const period = date >= from && date <= until ? pick(date, leave) : undefined;
        if (period) out.push({ sport: s.id, date, period });
      }
    }
  }
  return out;
}

export interface FixedReconcile {
  sessions: PlannedSession[];
  added: string[];
  removed: string[];
  changed: string[];
}

// Older rows have no `week` of their own and use the week they stand in.
function fixedWeekOf(s: PlannedSession): string {
  return s.fixed?.week ?? s.weekStartDate;
}

/**
 * Whether the row still stands as ASCEND put it: planned, on its own day of its own week. This step may remove or
 * change only such a row. What you moved, skipped or caught up stays yours.
 */
export function isUntouchedFixed(s: PlannedSession): boolean {
  return !!s.fixed && s.status === 'planned' && s.scheduledDate === addDays(fixedWeekOf(s), s.fixed.day - 1);
}

/**
 * Brings the fixed rows in line with your choice. Only open rows from today on, on their own day and without a log,
 * change. A row you moved or skipped stays untouched and counts as the one of its week, so no second one is added.
 */
export function reconcileFixedSessions(
  all: readonly PlannedSession[],
  handling: SportHandlingMap | undefined,
  ctx: { today: string; until?: string; leave?: readonly LeavePeriod[]; logs: readonly SessionLog[]; newId: () => string; now?: string },
): FixedReconcile {
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const open = (s: PlannedSession) => s.scheduledDate >= ctx.today && !logged.has(s.id);
  const last = [addDays(mondayOfWeek(ctx.today), 7 * FIXED_WEEKS_AHEAD - 1), ctx.until].filter((d): d is string => !!d).sort()[0];
  const wanted = new Map<string, FixedRow>();
  for (let w = mondayOfWeek(ctx.today); w <= last; w = addDays(w, 7)) {
    for (const row of fixedSessionsForWeek(w, handling, ctx.leave)) {
      if (row.date < ctx.today || row.date > last) continue;
      wanted.set(`${row.sport}|${mondayOfWeek(row.date)}|${row.slot.day}`, row);
    }
  }
  const keyOf = (s: PlannedSession) => (s.fixed ? `${s.fixed.sport}|${fixedWeekOf(s)}|${s.fixed.day}` : '');
  const seen = new Set<string>();
  const out: PlannedSession[] = [];
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  for (const s of all) {
    if (!s.fixed) { out.push(s); continue; }
    const key = keyOf(s);
    const row = wanted.get(key);
    if (!open(s) || !isUntouchedFixed(s)) { out.push(s); seen.add(key); continue; }
    if (!row || seen.has(key)) { removed.push(s.id); continue; }
    seen.add(key);
    if (s.plannedMinutes !== row.slot.minutes || s.fixed.intensity !== row.slot.intensity) {
      out.push({ ...s, plannedMinutes: row.slot.minutes, fixed: { ...s.fixed, intensity: row.slot.intensity } });
      changed.push(s.id);
    } else out.push(s);
  }
  for (const [key, row] of wanted) {
    if (seen.has(key)) continue;
    const id = ctx.newId();
    out.push({
      id,
      templateId: sportTemplateId(row.sport),
      scheduledDate: row.date,
      weekStartDate: mondayOfWeek(row.date),
      status: 'planned',
      order: 0,
      plannedMinutes: row.slot.minutes,
      lock: { by: 'user', at: ctx.now ?? `${ctx.today}T00:00:00.000Z` },
      fixed: { sport: row.sport, day: row.slot.day, intensity: row.slot.intensity, week: mondayOfWeek(row.date) },
    });
    added.push(id);
  }
  return { sessions: out, added, removed, changed };
}

/**
 * For the change from "Vaste dag" to "Telt mee" or "Negeren": the proposal says it when rows stay that you moved or
 * skipped.
 */
export function keptFixedNote(sessions: readonly PlannedSession[], sport: CountedSportId, today: string): string | undefined {
  const kept = sessions.some((s) => s.fixed?.sport === sport && s.scheduledDate >= today && !isUntouchedFixed(s));
  return kept ? 'Wat je verplaatste of oversloeg blijft staan.' : undefined;
}

/** For example "Voetbal op dinsdag valt in je vakantie en vervalt." */
export function fixedLeaveNote(item: { sport: CountedSportId; date: string; period: LeavePeriod }): string {
  const day = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'][(new Date(`${item.date}T00:00:00Z`).getUTCDay() + 6) % 7];
  const where = item.period.kind === 'trek' ? 'op je tocht' : 'in je vakantie';
  return `${anySportDefinition(item.sport).label} op ${day} ${Number(item.date.slice(8, 10))} ${MONTHS[Number(item.date.slice(5, 7)) - 1]} valt ${where} en vervalt.`;
}

export function fixedNoGymNote(item: { sport: CountedSportId; date: string }): string {
  const day = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'][(new Date(`${item.date}T00:00:00Z`).getUTCDay() + 6) % 7];
  return `${anySportDefinition(item.sport).label} op ${day} ${Number(item.date.slice(8, 10))} ${MONTHS[Number(item.date.slice(5, 7)) - 1]} blijft staan. Ben je er niet, sla hem dan over in Week.`;
}

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
