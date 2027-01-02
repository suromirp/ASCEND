// The days you train on, changed later than at the start. The week keeps the trainings it has and moves as few of them as
// it can; fewer days means fewer trainings, and another day brings one back. This only works out the new week and the
// rows that go along. It always goes into a proposal with Akkoord (components/settings/groups/useTrainingDays.tsx).

import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Weekday } from '../../models/goalEngineConfig';
import { addDays, isoWeekday, mondayOfWeek } from '../../utils/dates';
import { DEFAULT_ENABLED_SPORTS, isTemplatePlannable, parseWeekShape, WEEK_SHAPE_TEMPLATE_IDS, type PatternSettings, type WeekShape } from '../history/sports';
import { patternDays } from '../planning/planPass';
import { patternSlotOf } from '../planning/programLayout';
import { marksOf } from '../planning/rowMarks';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { idIsTestOrRace } from '../planning/templateRoles';
import { dayRules } from './dayRules';
import { tooEarlyFor } from './openDays';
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
  const old = parseWeekShape(settings.weekShape);
  // Who trains less than the days allow chose that, so another day is then only more choice. After fewer days the days
  // back bring as many trainings as there were.
  const most = old?.usual !== undefined ? Math.max(old.usual, ids.length) : ids.length >= trainableDays(before) ? room : ids.length;
  const count = Math.min(most, room);
  const strength = ids.some(isStrengthTemplateId);
  const sports = { ...DEFAULT_ENABLED_SPORTS, ...settings.enabledSports };
  const has = (id: string) => templates.some((t) => t.id === id && isTemplatePlannable(t, sports));
  const wanted = (n: number) => keptFor({ goal, daysPerWeek: n, allowedDays: days, strength, ...(ids.includes('tpl_full_body') ? { wholeBody: true, strengthSessions: 1 } : {}) }, n, has);
  const keep = fitTo(ids, count, wanted);
  const week = chooseWeekShape(templates, { goal, daysPerWeek: keep.length, allowedDays: days, strength, keep: { ids: keep, now, restDay: settings.restDay ?? 1 } });
  if (week.count < MIN_DAYS) return undefined;
  const usual = Math.max(old?.usual ?? 0, ids.length);
  const heavyGap = (week: Record<string, number>) => dayGuide(week, templates).between ?? GUIDE.between;
  return {
    days, restDay: week.restDay, shape: { ...week.shape, ...(old?.thirdRunFor ? { thirdRunFor: old.thirdRunFor } : {}), ...(week.kept.length < usual ? { usual } : {}) },
    added: week.kept.filter((id) => !ids.includes(id)), removed: ids.filter((id) => !week.kept.includes(id)), tight: week.tight || (heavyGap(week.shape.days) < GUIDE.between && heavyGap(now) >= GUIDE.between),
  };
}

export type ChangeLine = 'goes' | 'comes' | 'oneLeft' | 'tight' | 'loose';

/** What the sheet says about other days, the most important first. */
export function changeLines(change: TrainingDaysChange, now: Record<string, number>): ChangeLine[] {
  const { days, added, removed, shape, tight } = change;
  const kept = Object.entries(now).every(([id, day]) => shape.days[id] === day);
  return [
    ...(removed.length > 0 ? ['goes' as const] : []),
    ...(added.length > 0 ? ['comes' as const] : []),
    ...(days.length === ALL.length && Object.keys(shape.days).filter((id) => id !== WALK).length === ALL.length - 1 ? ['oneLeft' as const] : []),
    ...(tight ? ['tight' as const] : []),
    ...(kept && added.length === 0 ? ['loose' as const] : []),
  ];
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
  templates: readonly SessionTemplate[];
  today: string;
  /** The first day something new may go on (engine/today/eveningBefore.ts). */
  placeFrom: string;
  /** The day of the main goal: nothing is laid out on it or after it. */
  anchor?: string;
  /** The training that is open in Forge. */
  openPlannedId?: string;
  leave?: readonly LeavePeriod[];
  illness?: readonly IllnessEpisode[];
  was: Record<string, number>;
  change: TrainingDaysChange;
  reason: { move: string; remove: string; added: string };
}

export interface DayItems {
  items: PlanChangeItem[];
  /** What stays on a day you switched off: your own choice, a test, a race or a training you have open. */
  stays: PlannedSession[];
  /** Weeks without a free day for a training that comes back. */
  noRoomWeeks: number;
}

// An easy run with strides stands on the day of the easy run.
const slotOf = (templateId: string) => (templateId === 'tpl_strides_run' ? 'tpl_easy_run' : patternSlotOf(templateId));

/**
 * The rows that go along, week by week, inside their own week. What you moved, fixed, skipped or did stays, and so do a
 * test, a race and what a holiday placed; their days are taken. The rest keeps its day when it can, else goes to the day
 * of its kind, else to the nearest free training day. Only what finds no day at all goes.
 */
export function trainingDayItems(input: DaysInput): DayItems {
  const { sessions, logs, templates, today, placeFrom, anchor, openPlannedId, was, change, reason } = input;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const rules = dayRules({ today, leave: input.leave, illness: input.illness });
  const out: DayItems = { items: [], stays: [], noRoomWeeks: 0 };
  const open = (date: string) => change.days.includes(isoWeekday(date));
  const takes = (date: string, templateId: string) => {
    if (date < placeFrom || (anchor && date >= anchor) || !open(date) || rules.leaveDay(date) || rules.ill(date)) return false;
    const template = byId.get(templateId);
    return !(rules.holds(date, 'light') && template && isLegHeavyTemplate(template)) && !tooEarlyFor(date, template);
  };
  const weeks = new Map<string, PlannedSession[]>();
  const skipped = new Set<string>();
  for (const s of sessions) {
    const monday = mondayOfWeek(s.scheduledDate);
    if (addDays(monday, 6) < placeFrom) continue;
    // What you skipped does not come back in its week. What the planning or a period let go may.
    if (s.status === 'skipped') {
      if (s.lock?.by === 'user') skipped.add(`${monday} ${slotOf(s.templateId)}`);
      continue;
    }
    weeks.set(monday, [...(weeks.get(monday) ?? []), s]);
  }
  for (const [monday, rows] of [...weeks].sort(([a], [b]) => a.localeCompare(b))) {
    const taken = new Set<string>();
    const arrived = new Set<string>();
    const movers: { s: PlannedSession; to: string }[] = [];
    const later: PlannedSession[] = [];
    const present = new Set<string>();
    const go = (s: PlannedSession, date: string) => {
      taken.add(date);
      arrived.add(date);
      if (date !== s.scheduledDate) out.items.push(moveTo(s, date, reason.move));
    };
    const drop = (s: PlannedSession) => out.items.push({ plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, restore: true, discard: true, reason: reason.remove, generatedBy: SOURCE });
    const nearest = (templateId: string, day: number) => change.days.map((d) => addDays(monday, d - 1)).filter((d) => !taken.has(d) && takes(d, templateId))
      .sort((a, b) => Math.abs(isoWeekday(a) - day) - Math.abs(isoWeekday(b) - day)).at(0);

    for (const s of [...rows].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order)) {
      const slot = slotOf(s.templateId);
      const day = isoWeekday(s.scheduledDate);
      const yours = s.status === 'moved' || s.lock?.by === 'user' || s.id === openPlannedId || idIsTestOrRace(s.templateId, byId);
      const past = logged.has(s.id) || s.scheduledDate < placeFrom || (!!anchor && s.scheduledDate >= anchor);
      if (slot === WALK) {
        // The rest row goes along to the new rest day, or goes when that day is over. It takes no day from a training.
        const rest = addDays(monday, change.restDay - 1);
        if (!past && !yours && !s.lock && !s.leave && rest !== s.scheduledDate) {
          if (rest >= placeFrom && !(anchor && rest >= anchor)) out.items.push(moveTo(s, rest, reason.move));
          else drop(s);
        }
        continue;
      }
      const ours = !past && !yours && !s.leave && WEEK_SHAPE_TEMPLATE_IDS.includes(slot);
      if (!ours) {
        if (byId.get(s.templateId)?.type !== 'recovery') taken.add(s.scheduledDate);
        if (!past && yours && !s.leave && !open(s.scheduledDate)) out.stays.push(s);
        present.add(slot);
      } else if (change.removed.includes(slot)) drop(s);
      else if (present.has(slot) || !change.shape.days[slot]) later.push(s);
      else {
        present.add(slot);
        const to = change.shape.days[slot];
        // What the planning or an Akkoord put on another day than that of its kind stays there while you train that day.
        const follows = !open(s.scheduledDate) || (was[slot] !== to && (!s.lock || day === was[slot]));
        if (follows && to !== day) movers.push({ s, to: addDays(monday, to - 1) });
        else taken.add(s.scheduledDate);
      }
    }
    const stranded: PlannedSession[] = [];
    for (const { s, to } of movers) {
      if (!taken.has(to) && takes(to, s.templateId)) go(s, to);
      else stranded.push(s);
    }
    // A training that is only there in some weeks, or the second of its kind, has no day of its own.
    for (const s of [...stranded, ...later]) {
      if (open(s.scheduledDate) && !(later.includes(s) ? arrived : taken).has(s.scheduledDate)) {
        taken.add(s.scheduledDate);
        continue;
      }
      const date = nearest(s.templateId, isoWeekday(s.scheduledDate));
      if (date) go(s, date);
      else drop(s);
    }
    let short = false;
    for (const slot of change.added.filter((id) => !present.has(id) && !skipped.has(`${monday} ${id}`))) {
      const day = change.shape.days[slot];
      const own = addDays(monday, day - 1);
      // In a week that has begun only on its own day, so nothing piles up in the days that are left.
      const begun = monday < placeFrom;
      const date = !taken.has(own) && takes(own, slot) ? own : begun ? undefined : nearest(slot, day);
      if (!date) {
        short ||= !begun;
        continue;
      }
      taken.add(date);
      // Without a lock, so the planning run gives it the form of its phase and the week check may still move it.
      out.items.push({ action: 'add', newSessionDraft: { templateId: slot, scheduledDate: date, weekStartDate: monday }, restore: true, reason: reason.added, generatedBy: SOURCE });
    }
    if (short) out.noRoomWeeks++;
  }
  return out;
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
