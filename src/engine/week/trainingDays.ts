// The days you train on, changed later than at the start. The week keeps the trainings it has and moves as few of them as
// it can; fewer days means fewer trainings, and another day brings one back. This only works out the new week and the
// rows that go along. It always goes into a proposal with Akkoord (components/settings/groups/useTrainingDays.tsx).

import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Weekday } from '../../models/goalEngineConfig';
import { addDays, isoWeekday, mondayOfWeek } from '../../utils/dates';
import { parseWeekShape, WEEK_SHAPE_TEMPLATE_IDS, type PatternSettings, type WeekShape } from '../history/sports';
import { patternDays } from '../planning/planPass';
import { patternSlotOf } from '../planning/programLayout';
import { marksOf } from '../planning/rowMarks';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { chooseWeekShape, isStrengthTemplateId, keptFor, MIN_DAYS, trainableDays, type StartGoalKind } from './weekShape';

const SOURCE = ['engine/trainingDays.ts'];
const WALK = 'tpl_herstel';
const ALL = [1, 2, 3, 4, 5, 6, 7];
export const WEEKDAY_KEYS: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

interface DaySettings extends PatternSettings {
  restDay?: number;
}

/** The days as you chose them. Who never chose has every day but the rest day. */
export function trainingDaysNow(settings: DaySettings, allowedDays: readonly Weekday[]): number[] {
  const chosen = parseWeekShape(settings.weekShape)?.allowed;
  if (chosen?.length) return [...chosen];
  const open = allowedDays.length > 0 ? allowedDays.map((d) => WEEKDAY_KEYS.indexOf(d) + 1).sort((a, b) => a - b) : ALL;
  return open.length < ALL.length ? open : open.filter((d) => d !== (settings.restDay ?? 1));
}

/** The trainings of an ordinary week with the day each stands on. */
export function weekNow(templates: SessionTemplate[], settings: DaySettings): Record<string, number> {
  const days = patternDays(templates, settings, settings.restDay ?? 1);
  return Object.fromEntries([...days].filter(([id]) => WEEK_SHAPE_TEMPLATE_IDS.includes(id) && id !== WALK));
}

export interface TrainingDaysChange {
  days: number[];
  shape: WeekShape;
  restDay: number;
  added: string[];
  removed: string[];
  /** Two heavy trainings that stand too close, on these days. */
  tight: boolean;
}

export interface TrainingDaysInput {
  templates: SessionTemplate[];
  settings: DaySettings;
  allowedDays: readonly Weekday[];
  goal: StartGoalKind;
  days: readonly number[];
}

/** The week on other days. Undefined with fewer than two days, because no week fits on that. */
export function changeTrainingDays({ templates, settings, allowedDays, goal, days: picked }: TrainingDaysInput): TrainingDaysChange | undefined {
  const days = [...new Set(picked)].filter((d) => ALL.includes(d)).sort((a, b) => a - b);
  const room = trainableDays(days);
  if (days.length < MIN_DAYS || room < MIN_DAYS) return undefined;
  const now = weekNow(templates, settings);
  const ids = Object.keys(now);
  const before = trainingDaysNow(settings, allowedDays);
  // Who trains less than the days allow chose that, so another day is then only more choice.
  const count = ids.length >= trainableDays(before) ? room : Math.min(ids.length, room);
  const strength = ids.some(isStrengthTemplateId);
  const has = (id: string) => templates.some((t) => t.id === id);
  const wanted = (n: number) => keptFor({ goal, daysPerWeek: n, allowedDays: days, strength, wholeBody: ids.includes('tpl_full_body') }, n, has);
  const keep = fitTo(ids, count, wanted);
  const week = chooseWeekShape(templates, { goal, daysPerWeek: keep.length, allowedDays: days, strength, keep: { ids: keep, now, restDay: settings.restDay ?? 1 } });
  if (week.count < MIN_DAYS) return undefined;
  const old = parseWeekShape(settings.weekShape);
  return {
    days, restDay: week.restDay, shape: { ...week.shape, ...(old?.thirdRunFor ? { thirdRunFor: old.thirdRunFor } : {}) },
    added: week.kept.filter((id) => !ids.includes(id)), removed: ids.filter((id) => !week.kept.includes(id)), tight: week.tight,
  };
}

// What matters least for this goal goes first, and comes back last.
function fitTo(ids: string[], count: number, wanted: (n: number) => string[]): string[] {
  const keep = [...ids];
  for (let n = ids.length - 1; keep.length > count && n >= count; n--) {
    const gone = keep.findLastIndex((id) => !wanted(n).includes(id));
    keep.splice(gone, 1);
  }
  for (const id of count > keep.length ? wanted(count) : []) {
    // One training for the whole body stands in for the others.
    if (keep.length >= count) break;
    if (!keep.includes(id) && id !== 'tpl_full_body') keep.push(id);
  }
  return keep;
}

export interface DaysInput {
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  today: string;
  /** The first day something new may go on (engine/today/eveningBefore.ts). */
  placeFrom: string;
  /** The day of the main goal: nothing is laid out on it or after it. */
  anchor?: string;
  was: Record<string, number>;
  change: TrainingDaysChange;
  reason: { move: string; remove: string };
}

/**
 * The rows that go along: what the system planned and what stood on a day you no longer train on. What you moved, fixed,
 * skipped or did stays, and so does what a holiday placed. `stays` are your own trainings on a day you switched off.
 */
export function trainingDayItems({ sessions, logs, today, placeFrom, anchor, was, change, reason }: DaysInput): { items: PlanChangeItem[]; stays: PlannedSession[] } {
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const items: PlanChangeItem[] = [];
  const stays: PlannedSession[] = [];
  const slots = change.shape.days;
  // Where each training stands once the rows before it have moved, so an extra one finds a day that is really free.
  const at = new Map(sessions.filter((s) => s.status !== 'skipped').map((s) => [s.id, s.scheduledDate]));
  const extras: PlannedSession[] = [];
  for (const s of sessions) {
    if (s.scheduledDate < placeFrom || s.scheduledDate < today || logged.has(s.id) || s.status === 'skipped' || s.leave) continue;
    if (anchor && s.scheduledDate >= anchor) continue;
    const day = isoWeekday(s.scheduledDate);
    const closed = !change.days.includes(day);
    if (s.status === 'moved' || s.lock?.by === 'user') {
      if (closed) stays.push(s);
      continue;
    }
    const slot = patternSlotOf(s.templateId);
    if (change.removed.includes(slot)) {
      if (!s.lock || closed) items.push({ plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, reason: reason.remove, generatedBy: SOURCE });
      if (!s.lock || closed) at.delete(s.id);
      continue;
    }
    const to = slots[slot];
    // The second one of a kind in a week has no day of its own either: the first one stands there.
    const second = sessions.some((o) => o.id !== s.id && at.has(o.id) && patternSlotOf(o.templateId) === slot && mondayOfWeek(o.scheduledDate) === mondayOfWeek(s.scheduledDate)
      && (o.scheduledDate < s.scheduledDate || (o.scheduledDate === s.scheduledDate && o.id < s.id)));
    if (closed && (second || !to) && WEEK_SHAPE_TEMPLATE_IDS.includes(slot) && slot !== WALK) {
      extras.push(s);
      continue;
    }
    // A training that an earlier proposal fixed only goes when its day is no training day any more.
    if (!to || to === day || !(closed || (!s.lock && was[slot] !== to))) continue;
    const date = addDays(mondayOfWeek(s.scheduledDate), to - 1);
    if (date < placeFrom || (anchor && date >= anchor)) continue;
    at.set(s.id, date);
    items.push(moveTo(s, date, reason.move));
  }
  // A training that is only there in some weeks has no day of its own: it goes to the nearest day that is free.
  for (const s of extras) {
    const monday = mondayOfWeek(s.scheduledDate);
    const taken = new Set(at.values());
    const free = change.days.map((d) => addDays(monday, d - 1)).filter((d) => d >= placeFrom && !(anchor && d >= anchor) && !taken.has(d) && isoWeekday(d) !== change.restDay);
    const day = isoWeekday(s.scheduledDate);
    const date = free.sort((a, b) => Math.abs(isoWeekday(a) - day) - Math.abs(isoWeekday(b) - day)).at(0);
    if (!date) continue;
    at.set(s.id, date);
    items.push(moveTo(s, date, reason.move));
  }
  return { items, stays };
}

function moveTo(s: PlannedSession, date: string, reason: string): PlanChangeItem {
  // A leg swap of the race block starts over: no mark, and the full length again.
  const { raceBlock: mark, ...fresh } = s;
  return {
    plannedSessionId: s.id, action: 'move', fromDate: s.scheduledDate, toDate: date, restore: true, marks: marksOf(fresh),
    ...(s.plannedMinutes !== undefined && !mark?.short ? { plannedMinutes: s.plannedMinutes } : {}), reason, generatedBy: SOURCE,
  };
}

export interface DayGuide {
  /** Days without a training in one week. */
  empty: number;
  /** The longest run of training days, over the edge of the week. */
  inRow: number;
  /** The fewest days between two trainings that are heavy for the legs. Undefined with one of them or none. */
  between?: number;
}

export const GUIDE = { empty: 2, inRow: 5, between: 1 } as const;

/** What the week means for your rest, for the three guidelines beside your days. */
export function dayGuide(days: Record<string, number>, templates: readonly SessionTemplate[]): DayGuide {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const rows = Object.entries(days).filter(([id]) => id !== WALK);
  const used = new Set(rows.map(([, d]) => d));
  let inRow = 0;
  for (let i = 0, n = 0; i < 14; i++) {
    n = used.has((i % 7) + 1) ? n + 1 : 0;
    inRow = Math.max(inRow, Math.min(n, 7));
  }
  const heavy = rows.filter(([id]) => { const t = byId.get(id); return !!t && isLegHeavyTemplate(t); }).map(([, d]) => d).sort((a, b) => a - b);
  const gaps = heavy.map((d, i) => (i + 1 < heavy.length ? heavy[i + 1] : heavy[0] + 7) - d - 1);
  return { empty: 7 - used.size, inRow, ...(heavy.length > 1 ? { between: Math.min(...gaps) } : {}) };
}
