// The best arrangement around a holiday. The repair of the week check is greedy and moves one training at a time, which
// gives double days beside empty ones. This looks at the whole stretch of weeks at once and scores each arrangement. It
// must stay deterministic: the search has a fixed order and takes only strict improvements, so a second run finds
// nothing better. It is a step of the planning run and stores nothing.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, mondayOfWeek, isoWeekday } from '../../utils/dates';
import { dayRules } from './dayRules';
import { lockLevel, validateWeeks, type CheckInput } from './weekValidator';
import type { Repair } from './weekRepair';
import { isHardRun, isHeavyBeforeTest, isLegHeavyTemplate, tooCloseBeforeTest } from '../planning/scheduler';
import { templateSport } from '../history/sports';
import { hasRole, idIsTestOrRace } from '../planning/templateRoles';
import { LEAVE_SPACING_ROLES } from './leaveSpacing';
import { dayIsOpen, tooEarlyFor } from './openDays';
import { patternSlotOf } from '../planning/programLayout';

export interface LeaveAroundInput {
  // The input of the week check, without the sessions.
  check: Omit<CheckInput, 'sessions'>;
  // True when a holiday is added, which is a proposal with Akkoord: the whole stretch is arranged again, also what an
  // earlier holiday moved. Absent in the daily run: only what stands on a holiday day gets another day or goes.
  reshuffle?: boolean;
  // The last day the arrangement may touch, so that a proposal shows the whole result. Absent means no limit.
  limit?: string;
  // The own day of each training on the plan before the holiday that is added now: its rows carry no mark yet.
  ownDays?: ReadonlyMap<string, string>;
}

export interface LeaveAroundResult {
  sessions: PlannedSession[];
  repairs: Repair[];
}

// The weights of the score. A finding of the week check, two heavy leg days next to each other and a second long run
// weigh most.
const W_FINDING = 1000;
const W_HEAVY_NEXT = 1000;
// Two hard runs on one day or on two days in a row, also when one of them is hills.
const W_HARD_NEXT = 1000;
const W_DROP = 100;
// The training that shapes the week (the long run, hills, a hard run, blocks) is let go last.
const W_DROP_KEY = 130;
// A training without a place of its own in the week goes before one that has a place.
const W_DROP_SPARE = 90;
// A second long run in the same week, or within five days of the previous one, also when that one is logged. It is let
// go before leg strength is.
const W_LONG_NEAR = 1000;
const LONG_GAP_DAYS = 5;
// When hills or intervals and a leg day do not both fit, the leg day goes first if the week before or after already has
// hills or intervals. Two weeks in a row without leg strength are avoided when possible.
const W_HARD_OVER_LEG = 50;
const W_LEGLESS_PAIR = 300;
const W_HARD_TWICE = 150;
const W_CROWD = 40;
// The same task two days apart or closer.
const CROWD_GAP_DAYS = 3;
const W_DOUBLE = 30;
// A third training on a day never: letting one go costs less.
const W_THIRD = 1000;
// One training more in a week than your week usually has is fine. Every next one costs more than letting it go.
const W_FULL_WEEK = 200;
const W_DAY = 1;
// ASCEND_HEURISTIC(SIX-IN-A-ROW): every training day after five in a row. Two trainings on one day cost less. Letting one go costs
// more than one such day and less than two. Someone whose usual week has six training days or more keeps them.
const W_SIXTH_DAY = 60;
const MAX_DAYS_IN_A_ROW = 5;
// Only a tie-break, together less than one point: of equal arrangements, the one closest to where things stand wins.
const W_STAY = 0.001;
const MAX_PASSES = 8;
// A bound on the work, counted and not timed, so the result is the same on a slow phone. After this many arrangements
// the search keeps the best it has.
const MAX_JUDGED = 2500;

// Neutral on purpose, because the deciding reason differs per training.
const MOVE_REASON = 'Past hier het best rond je vakantie.';
const DROP_REASON = 'Rond je vakantie is er geen dag meer waarop deze past.';

export function planAroundLeave(all: PlannedSession[], input: LeaveAroundInput): LeaveAroundResult {
  const none = { sessions: all, repairs: [] };
  // A period without a gym is arranged around as well, but its own days keep what that period put there.
  const periods = (input.check.leave ?? []).filter((p) => p.kind === 'no_training' || p.kind === 'no_gym');
  if (periods.length === 0) return none;
  const { today, goalDay, templates, logs, restDay } = input.check;
  const rules = dayRules({ today, leave: input.check.leave });
  const kindOn = (date: string) => rules.leaveDay(date)?.kind;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const raceDays = new Set(input.check.raceDays ?? []);
  const until = [goalDay ? addDays(goalDay, -1) : addDays(today, 365), input.check.until, input.limit].filter((d): d is string => !!d).sort()[0];
  const offSet = new Set<string>();
  for (const p of periods) {
    for (let d = p.startDate > today ? p.startDate : today; d <= p.endDate && d <= until; d = addDays(d, 1)) {
      if (kindOn(d) === 'off' || rules.noGymPeriod(d)) offSet.add(d);
    }
  }
  const off = [...offSet].sort();
  const fixedDay = (date: string) => !!rules.noGymPeriod(date);
  if (off.length === 0) return none;

  // The weeks that hold a holiday day, joined when at most one week lies between them.
  const weekSet = new Set(off.map(mondayOfWeek));
  const sortedWeeks = [...weekSet].sort();
  const clusters: string[][] = [];
  for (const w of sortedWeeks) {
    const last = clusters[clusters.length - 1];
    if (last && daysBetween(last[last.length - 1], w) <= 14) {
      for (let m = addDays(last[last.length - 1], 7); m <= w; m = addDays(m, 7)) last.push(m);
    } else clusters.push([w]);
  }

  const from = input.check.placeFrom ?? today;
  let sessions = all;
  const repairs: Repair[] = [];
  for (const weeks of clusters) {
    const one = arrange(sessions, weeks);
    sessions = one.sessions;
    repairs.push(...one.repairs);
  }
  return repairs.length === 0 ? none : { sessions, repairs };

  function arrange(list: PlannedSession[], weeks: string[]): LeaveAroundResult {
    const first = weeks[0];
    const last = weeks[weeks.length - 1];
    const inCluster = (date: string) => date >= first && date <= addDays(last, 6);
    // Around a period without a gym alone, what stands before its first day stays: until then you can train as planned.
    const clusterDays = off.filter(inCluster);
    const onlyNoGym = clusterDays.length > 0 && clusterDays.every(fixedDay);
    const keepBefore = (date: string) => onlyNoGym && date < clusterDays[0];
    const markedByHoliday = (s: PlannedSession) =>
      !!input.reshuffle && s.lock?.by === 'proposal' && !!s.leave && s.leave.role !== 'placed' && periods.some((p) => p.id === s.leave!.periodId);
    const revivable = (s: PlannedSession) => markedByHoliday(s) && s.leave!.role === 'dropped' && s.status === 'skipped';
    // The trainings of the system itself in these weeks and, when a holiday is added, those that an earlier holiday
    // placed.
    const mine = (s: PlannedSession) => {
      if (!inCluster(s.scheduledDate) || s.scheduledDate < today || logged.has(s.id) || s.raceBlock || fixedDay(s.scheduledDate) || keepBefore(s.scheduledDate)) return false;
      if (s.status === 'skipped' ? !revivable(s) : false) return false;
      if (s.leave?.role === 'placed') return false;
      // In the evening what stands today stays, unless today is a day off.
      if (s.scheduledDate < from && kindOn(s.scheduledDate) !== 'off') return false;
      const t = byId.get(s.templateId);
      if (!t || t.type === 'recovery' || (t.type === 'hiking' && templateSport(t) === 'hiking') || idIsTestOrRace(s.templateId, byId)) return false;
      if (s.status === 'skipped') return true;
      // The daily run has no proposal to show, so it only finds a day for what stands on a holiday day.
      if (!input.reshuffle && kindOn(s.scheduledDate) !== 'off') return false;
      return lockLevel(s, logged, today) === 3 || (lockLevel(s, logged, today) === 1 && markedByHoliday(s));
    };
    const keyTask = (t: SessionTemplate | undefined) => !!t && LEAVE_SPACING_ROLES.some((r) => hasRole(t, r));
    // The weekday a training has in the week, or its default weekday when it has no place there.
    const slotOf = (s: PlannedSession): number => {
      const t = byId.get(s.templateId);
      return input.check.slotDays?.get(s.templateId) ?? input.check.slotDays?.get(patternSlotOf(s.templateId)) ?? t?.defaultDayOfWeek ?? 4;
    };
    const hasOwnPlace = (s: PlannedSession) => {
      const t = byId.get(s.templateId);
      return !!(input.check.slotDays?.get(s.templateId) ?? input.check.slotDays?.get(patternSlotOf(s.templateId)) ?? t?.defaultDayOfWeek);
    };
    // The key tasks first, then by their place in the week. Where things stood before only breaks a tie.
    const parts = list.filter(mine).sort((a, b) =>
      Number(keyTask(byId.get(b.templateId))) - Number(keyTask(byId.get(a.templateId))) || slotOf(a) - slotOf(b) || a.templateId.localeCompare(b.templateId) || a.scheduledDate.localeCompare(b.scheduledDate) || a.id.localeCompare(b.id));
    if (parts.length === 0) return { sessions: list, repairs: [] };
    const partIds = new Set(parts.map((s) => s.id));
    const others = list.filter((s) => !partIds.has(s.id));

    const sameTask = (a: PlannedSession, b: PlannedSession) => {
      const ta = byId.get(a.templateId);
      const tb = byId.get(b.templateId);
      if (a.templateId === b.templateId) return a.scheduledDate !== b.scheduledDate;
      return !!ta && !!tb && LEAVE_SPACING_ROLES.some((r) => hasRole(ta, r) && hasRole(tb, r));
    };
    const legHeavy = (t: SessionTemplate | undefined) => !!t && (isLegHeavyTemplate(t) || hasRole(t, 'long'));
    const openOthers = others.filter((s) => s.status !== 'skipped' && byId.get(s.templateId)?.type !== 'recovery');
    // The days a training may take: the weeks of the stretch, and an empty day of the week on each side.
    const windowStart = addDays(first, -7) < today ? today : addDays(first, -7);
    const windowEnd = addDays(last, 13);
    const empty = (date: string) => !openOthers.some((s) => s.scheduledDate === date);
    const candidateDays = Array.from({ length: daysBetween(windowStart, windowEnd) + 1 }, (_, i) => addDays(windowStart, i))
      .filter((d) => d >= from && d <= until && !(goalDay && d >= goalDay) && !raceDays.has(d) && kindOn(d) !== 'off' && kindOn(d) !== 'trek' && !fixedDay(d) && !keepBefore(d) && dayIsOpen(d) && !(restDay && isoWeekday(d) === restDay))
      .filter((d) => inCluster(d) || empty(d))
      .filter((d) => !others.some((s) => s.scheduledDate === d && (logged.has(s.id) || idIsTestOrRace(s.templateId, byId))));

    // The state holds the day of each training, or null when it is let go.
    const placed = (s: PlannedSession, date: string): PlannedSession => ({ ...s, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned' });
    const build = (state: Map<string, string | null>) =>
      [...others, ...parts.filter((s) => state.get(s.id)).map((s) => placed(s, state.get(s.id)!))];

    // The score looks at the stretch and a few days around it, never at the whole plan.
    const scoreFrom = addDays(windowStart, -4);
    const scoreTo = addDays(windowEnd, 4);
    const checkWeeks = new Set(Array.from({ length: weeks.length + 2 }, (_, i) => addDays(first, (i - 1) * 7)));
    const cache = new Map<string, number>();
    // How many trainings a week holds, and the most your weeks usually hold: each training on its own day, never where a
    // holiday put it, or the next holiday would take a week that was filled up as the usual one.
    const perWeek = (rows: PlannedSession[], dayOf: (s: PlannedSession) => string | undefined) => {
      const count = new Map<string, number>();
      for (const s of rows) {
        const day = dayOf(s);
        const monday = day && mondayOfWeek(day);
        if (!monday || byId.get(s.templateId)?.type === 'recovery' || monday < addDays(first, -28) || monday > addDays(last, 28)) continue;
        count.set(monday, (count.get(monday) ?? 0) + 1);
      }
      return [...count.values()];
    };
    const ownDay = (s: PlannedSession) => {
      if (s.leave?.role === 'placed') return undefined;
      const own = input.ownDays?.get(s.id) ?? s.leave?.from;
      return own ?? (s.status === 'skipped' ? undefined : s.scheduledDate);
    };
    // Two holidays that move the same training leave no trace of its first day, so after an earlier one the fullest week
    // can be a filled one.
    const [fullest = 0, second = 0] = perWeek(list, ownDay).sort((a, b) => b - a);
    const usual = list.some((s) => !!s.leave) && second > 0 ? second : fullest;
    // The training days of your usual week: more than half of the weeks ahead that hold no holiday, because the ones that
    // do are arranged here. One full week, for example with a training caught up, says nothing about your choice.
    const daysInWeek = new Map<string, Set<string>>();
    for (const s of list) {
      const day = ownDay(s);
      const t = byId.get(s.templateId);
      if (!day || !t || t.type === 'recovery' || mondayOfWeek(day) < mondayOfWeek(today) || weekSet.has(mondayOfWeek(day)) || day > addDays(last, 34)) continue;
      const monday = mondayOfWeek(day);
      daysInWeek.set(monday, (daysInWeek.get(monday) ?? new Set()).add(day));
    }
    const usuallyMany = [...daysInWeek.values()].filter((days) => days.size > MAX_DAYS_IN_A_ROW).length * 2 > daysInWeek.size;
    // A day behind you counts when something was done on it. Counted from before the stretch until after it, or a row
    // that begins or ends outside would not show.
    const rowFrom = addDays(windowStart, -MAX_DAYS_IN_A_ROW);
    const rowTo = addDays(windowEnd, MAX_DAYS_IN_A_ROW);
    const trains = (templateId: string) => { const t = byId.get(templateId); return !!t && t.type !== 'recovery'; };
    const fixedBusy = [
      ...others.filter((s) => s.status !== 'skipped' && !logged.has(s.id) && s.scheduledDate >= today && trains(s.templateId)).map((s) => s.scheduledDate),
      ...logs.filter((l) => trains(l.templateId)).map((l) => l.completedDate),
    ];
    // Nothing heavy goes to a day while you are ill or just after it. What stands there is not moved by this.
    const tooEarly = (state: Map<string, string | null>) => parts.some((s) => {
      const d = state.get(s.id);
      return !!d && (d !== s.scheduledDate || s.status === 'skipped') && tooEarlyFor(d, byId.get(s.templateId));
    });
    const score = (state: Map<string, string | null>): number => {
      if (tooEarly(state)) return Infinity;
      const keyOf = parts.map((s) => `${s.id}=${state.get(s.id) ?? '-'}`).join('|');
      const hit = cache.get(keyOf);
      if (hit !== undefined) return hit;
      if (cache.size >= MAX_JUDGED) return Infinity;
      const built = build(state);
      const list2 = built.filter((s) => s.scheduledDate >= scoreFrom && s.scheduledDate <= scoreTo);
      let total = 0;
      total += validateWeeks({ ...input.check, sessions: list2 }, checkWeeks).length * W_FINDING;
      // Heavy leg days need 48 hours between them, also across the weekend pairing and after a logged long run.
      const heavy = list2.filter((s) => s.status !== 'skipped' && legHeavy(byId.get(s.templateId)) && s.scheduledDate >= addDays(today, -3));
      for (let i = 0; i < heavy.length; i++) {
        for (let j = i + 1; j < heavy.length; j++) {
          if (!partIds.has(heavy[i].id) && !partIds.has(heavy[j].id)) continue;
          if (Math.abs(daysBetween(heavy[i].scheduledDate, heavy[j].scheduledDate)) < 2) total += W_HEAVY_NEXT;
        }
      }
      // Nothing heavy or hard goes to the days before a test or race, or to the day after: with quiet weeks before it the
      // leg index alone would allow that.
      const live = list2.filter((s) => s.status !== 'skipped');
      const taxing = live.filter((s) => { const t = byId.get(s.templateId); return partIds.has(s.id) && !!t && (isHeavyBeforeTest(t) || isHardRun(t)); });
      for (const test of live.filter((s) => idIsTestOrRace(s.templateId, byId))) {
        total += taxing.filter((s) => tooCloseBeforeTest(s.scheduledDate, test.scheduledDate) || s.scheduledDate === addDays(test.scheduledDate, 1)).length * W_HEAVY_NEXT;
      }
      const hard = live.filter((s) => { const t = byId.get(s.templateId); return !!t && isHardRun(t); });
      for (let i = 0; i < hard.length; i++) {
        for (let j = i + 1; j < hard.length; j++) {
          if ((partIds.has(hard[i].id) || partIds.has(hard[j].id)) && Math.abs(daysBetween(hard[i].scheduledDate, hard[j].scheduledDate)) < 2) total += W_HARD_NEXT;
        }
      }
      // Only the long run itself counts here: not a mountain hike, which has the same role, not a short version and not
      // a day in a trek. This matches ONE-LONG.
      const isLongRun = (s: PlannedSession) => {
        const t = byId.get(s.templateId);
        return !!t && hasRole(t, 'long') && templateSport(t) !== 'hiking' && !s.plannedMinutes && kindOn(s.scheduledDate) !== 'trek';
      };
      const longRuns = built.filter((s) => s.status !== 'skipped' && s.scheduledDate >= addDays(windowStart, -7) && s.scheduledDate <= addDays(windowEnd, 7) && isLongRun(s));
      for (let i = 0; i < longRuns.length; i++) {
        for (let j = i + 1; j < longRuns.length; j++) {
          if (!partIds.has(longRuns[i].id) && !partIds.has(longRuns[j].id)) continue;
          const a = longRuns[i].scheduledDate;
          const b = longRuns[j].scheduledDate;
          if (Math.abs(daysBetween(a, b)) <= LONG_GAP_DAYS || mondayOfWeek(a) === mondayOfWeek(b)) total += W_LONG_NEAR;
        }
      }
      // Leg strength goes before a second week of hills or intervals, and no two weeks in a row go without leg
      // strength.
      const weekHas = (monday: string, pick: (t: SessionTemplate) => boolean) =>
        built.some((s) => s.status !== 'skipped' && mondayOfWeek(s.scheduledDate) === monday && !!byId.get(s.templateId) && pick(byId.get(s.templateId)!));
      const legStrength = (t: SessionTemplate) => t.type === 'strength' && isLegHeavyTemplate(t) && !hasRole(t, 'long');
      const hardWeek = (t: SessionTemplate) => hasRole(t, 'hills') || hasRole(t, 'hard_run');
      const thisMonday = mondayOfWeek(today);
      const scored = [addDays(first, -7), ...weeks, addDays(last, 7)].filter((m) => m >= thisMonday);
      const legless = (m: string) => !weekHas(m, legStrength);
      for (let i = 0; i + 1 < scored.length; i++) if (legless(scored[i]) && legless(scored[i + 1])) total += W_LEGLESS_PAIR;
      for (const m of weeks) {
        if (weekHas(m, hardWeek) && legless(m) && (weekHas(addDays(m, -7), hardWeek) || weekHas(addDays(m, 7), hardWeek))) total += W_HARD_OVER_LEG;
      }
      // Twice hills, or twice a hard run, in one calendar week: the one that does not fit goes.
      for (const role of ['hills', 'hard_run'] as const) {
        const same = built.filter((s) => s.status !== 'skipped' && s.scheduledDate >= scoreFrom && s.scheduledDate <= scoreTo && !!byId.get(s.templateId) && hasRole(byId.get(s.templateId)!, role));
        for (let i = 0; i < same.length; i++) {
          for (let j = i + 1; j < same.length; j++) {
            if (!partIds.has(same[i].id) && !partIds.has(same[j].id)) continue;
            if (mondayOfWeek(same[i].scheduledDate) === mondayOfWeek(same[j].scheduledDate)) total += W_HARD_TWICE;
          }
        }
      }
      // Dropped trainings, double days and shifting.
      const perDay = new Map<string, number>();
      for (const s of list2) {
        if (s.status === 'skipped' || byId.get(s.templateId)?.type === 'recovery' || s.scheduledDate < today) continue;
        perDay.set(s.scheduledDate, (perDay.get(s.scheduledDate) ?? 0) + 1);
      }
      for (const n of perDay.values()) if (n > 1) total += (n - 1) * W_DOUBLE + (n - 2) * W_THIRD;
      if (!usuallyMany) {
        const busy = new Set([...fixedBusy, ...parts.flatMap((s) => state.get(s.id) ?? [])]);
        let row = 0;
        for (let d = rowFrom; d <= rowTo; d = addDays(d, 1)) {
          row = busy.has(d) ? row + 1 : 0;
          if (row > MAX_DAYS_IN_A_ROW) total += W_SIXTH_DAY;
        }
      }
      for (const n of perWeek(built, (s) => (s.status === 'skipped' ? undefined : s.scheduledDate))) if (n > usual + 1) total += (n - usual - 1) * W_FULL_WEEK;
      for (const s of parts) {
        const d = state.get(s.id);
        if (!d) { total += keyTask(byId.get(s.templateId)) ? W_DROP_KEY : hasOwnPlace(s) ? W_DROP : W_DROP_SPARE; continue; }
        // Weekdays are counted around the week, so Sunday and Monday are one day apart. Every day away from where it
        // stood adds the tie-break.
        const away = Math.abs(isoWeekday(d) - slotOf(s));
        total += Math.min(away, 7 - away) * W_DAY + Math.abs(daysBetween(s.scheduledDate, d)) * W_STAY;
      }
      // The same task within two days of each other. Hills and the long run in one weekend are different tasks.
      if (input.check.leaveCrowding !== 'shift') {
        const ahead = live.filter((s) => s.scheduledDate >= today);
        for (let i = 0; i < ahead.length; i++) {
          for (let j = i + 1; j < ahead.length; j++) {
            if (!partIds.has(ahead[i].id) && !partIds.has(ahead[j].id)) continue;
            if (Math.abs(daysBetween(ahead[i].scheduledDate, ahead[j].scheduledDate)) < CROWD_GAP_DAYS && sameTask(ahead[i], ahead[j])) total += W_CROWD;
          }
        }
      }
      cache.set(keyOf, total);
      return total;
    };

    // Local search. First one training to another day or let go, then two that exchange days, and then two that move
    // together: one takes the day and the one that stood there makes room.
    let state = new Map<string, string | null>();
    let best = 0;
    const daysOf = (st: Map<string, string | null>) => {
      const count = new Map<string, number>();
      for (const s of parts) { const d = st.get(s.id); if (d) count.set(d, (count.get(d) ?? 0) + 1); }
      return count;
    };
    const single = (): boolean => {
      let improved = false;
      for (const s of parts) {
        const here = state.get(s.id) ?? null;
        let pick: string | null | undefined;
        let pickScore = best;
        for (const d of [...candidateDays, null]) {
          if (d === here) continue;
          const trial = new Map(state);
          trial.set(s.id, d);
          const sc = score(trial);
          if (sc < pickScore) { pickScore = sc; pick = d; }
        }
        if (pick !== undefined) { state.set(s.id, pick); best = pickScore; improved = true; }
      }
      return improved;
    };
    const swaps = (): boolean => {
      let improved = false;
      for (let i = 0; i < parts.length; i++) {
        for (let j = i + 1; j < parts.length; j++) {
          const a = state.get(parts[i].id) ?? null;
          const b = state.get(parts[j].id) ?? null;
          if (!a || !b || a === b) continue;
          const trial = new Map(state);
          trial.set(parts[i].id, b);
          trial.set(parts[j].id, a);
          const sc = score(trial);
          if (sc < best) { state = trial; best = sc; improved = true; }
        }
      }
      return improved;
    };
    const pairs = (): boolean => {
      let improved = false;
      for (const p of parts) {
        const count = daysOf(state);
        const here = state.get(p.id) ?? null;
        if (here && (count.get(here) ?? 0) < 2) continue;
        let pick: [string, string, string | null] | undefined;
        let pickScore = best;
        for (const d of candidateDays) {
          if (d === here) continue;
          for (const q of parts) {
            const qHere = state.get(q.id) ?? null;
            if (q.id === p.id || !qHere || Math.abs(daysBetween(qHere, d)) > 1) continue;
            for (const d2 of [...candidateDays, null]) {
              if (d2 === qHere) continue;
              const trial = new Map(state);
              trial.set(p.id, d);
              trial.set(q.id, d2);
              const sc = score(trial);
              if (sc < pickScore) { pickScore = sc; pick = [d, q.id, d2]; }
            }
          }
        }
        if (pick) { state.set(p.id, pick[0]); state.set(pick[1], pick[2]); best = pickScore; improved = true; }
      }
      return improved;
    };
    const search = (from: Map<string, string | null>): { state: Map<string, string | null>; score: number } => {
      state = new Map(from);
      best = score(state);
      for (let pass = 0; pass < MAX_PASSES; pass++) {
        const moved = single() || swaps();
        if (moved) continue;
        if (!pairs()) break;
      }
      return { state, score: best };
    };
    // What stands is kept unless the new arrangement is better by a whole point, so a plan that is already good is not
    // shuffled again.
    const standing = new Map<string, string | null>(parts.map((s) => [s.id, s.status !== 'skipped' && candidateDays.includes(s.scheduledDate) ? s.scheduledDate : null]));
    const asIs = { state: standing, score: score(standing) };
    const worked = search(standing);
    // The search from an empty start is only worth its time in a proposal.
    const candidatesToJudge = input.reshuffle ? [worked, search(new Map(parts.map((s) => [s.id, null])))] : [worked];
    let chosen = asIs;
    for (const c of candidatesToJudge) if (c.score < chosen.score - 0.5) chosen = c;
    state = chosen.state;

    // Only a difference from what stands becomes a repair.
    const repairs: Repair[] = [];
    const out: PlannedSession[] = [];
    for (const s of list) {
      if (!partIds.has(s.id)) { out.push(s); continue; }
      const to = state.get(s.id) ?? null;
      if (s.status === 'skipped') {
        if (!to) { out.push(s); continue; }
        out.push(placed(s, to));
        repairs.push({ sessionId: s.id, rule: 'LEAVE-AROUND', from: s.scheduledDate, to, reason: MOVE_REASON });
        continue;
      }
      if (!to) {
        repairs.push({ sessionId: s.id, rule: 'LEAVE-AROUND', from: s.scheduledDate, to: s.scheduledDate, removed: true, reason: DROP_REASON });
        continue;
      }
      if (to === s.scheduledDate) { out.push(s); continue; }
      out.push(placed(s, to));
      repairs.push({ sessionId: s.id, rule: 'LEAVE-AROUND', from: s.scheduledDate, to, reason: MOVE_REASON });
    }
    return { sessions: out, repairs };
  }
}
