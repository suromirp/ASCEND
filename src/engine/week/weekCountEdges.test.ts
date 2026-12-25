// Edges of counting a week: a log day in another week, Sunday to Monday, without a gym, and illness and holiday as
// Vervallen. Plus a random comparison between the rows of Week and the weekly review.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import { buildWeekReview } from './weekReview';
import { attentionLines, elsewhereNotes, shiftedProgress, weekCountLine, weekRestLines } from './weekGlance';
import { weekProgress, dayLoads } from './weekProfile';
import { missedInWeek, weekSoFarRow } from './weekList';
import { deriveSessionStatus } from '../history/sessionStatus';
import { doneOnOtherDay, rowExtra } from './weekRow';
import { caughtUpMap, catchUpEligibility } from './catchUp';
import { weekLoss } from './fullWeek';
import { MISSED_ADVICE, planMissed } from './missedTraining';
import { raceDatesOf } from '../goals/raceWindow';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { stripSessionsByDay } from './weekLogs';

const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const program: Program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: [{ id: 'phase_1', name: 'BASISFASE', order: 1, weekCount: 4 }, { id: 'phase_2', name: 'OPBOUW', order: 2, weekCount: 4 }] };
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over });
const log = (s: PlannedSession, date = s.scheduledDate, over: Partial<SessionLog> = {}): SessionLog => ({
  id: `l-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: byId.get(s.templateId)!.type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 45, source: 'manual', ...over,
});
const W = '2026-10-05';
const clock = (day: string) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${day}T12:00:00`)); };
afterEach(() => { vi.useRealTimers(); });

interface WeekState { plan: PlannedSession[]; logs: SessionLog[]; leave?: LeavePeriod[]; illness?: IllnessEpisode[]; openDraft?: string }
const reviewOf = (s: WeekState, asOf: string, weekStart = W) => buildWeekReview({ weekStart, plannedSessions: s.plan, logs: s.logs, templates, program, planChangeLog: [], asOf, leavePeriods: s.leave, illnessEpisodes: s.illness, openDraft: s.openDraft })!;
// The rows of Week with their status, as `Week` and `WeekPlanner` derive them.
const weekRows = (s: WeekState, weekStart = W) => {
  const moved = caughtUpMap(s.plan);
  const pause = { leave: s.leave, templates: byId, illness: s.illness, races: raceDatesOf(s.plan, byId), openDraft: s.openDraft };
  return s.plan
    .filter((x) => x.weekStartDate === weekStart)
    .filter((x) => !(x.status === 'skipped' && (byId.get(x.templateId)?.type === 'recovery' || x.leave?.role === 'dropped')))
    .filter((x) => !(x.status === 'skipped' && moved.has(x.id)))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .map((x) => ({ s: x, name: byId.get(x.templateId)!.name, status: deriveSessionStatus(x, s.logs, byId.get(x.templateId)?.type === 'recovery', pause).status }));
};
const namesWith = (rows: ReturnType<typeof weekRows>, status: string) => rows.filter((r) => r.status === status).map((r) => r.name);

describe('log day in another week', () => {
  // The long run was planned on Sunday the 11th and done on Monday the 12th, in the next week.
  const lr = ps('lr', 'tpl_long_run', '2026-10-11');
  const ua = ps('ua', 'tpl_upper_a', '2026-10-06');
  const nx = ps('nx', 'tpl_upper_a', '2026-10-13');
  const state: WeekState = { plan: [ua, lr, nx], logs: [log(ua), log(lr, '2026-10-12', { durationMinutes: 90 })] };

  it('the row stays on Sunday and says "gedaan ma 12"; the log and the planning are not touched', () => {
    const before = JSON.stringify(state);
    const doneOn = doneOnOtherDay(lr, state.logs[1]);
    expect(doneOn).toBe('ma 12');
    expect(rowExtra({ done: true, doneOn })?.text).toBe('gedaan ma 12');
    expect(JSON.stringify(state)).toBe(before);
    expect(lr.scheduledDate).toBe('2026-10-11');
  });

  // A training counts on the day of doing, in done, in "van n" and in the minutes, and both weeks say so.
  it('the count: done, "van n" and the minutes count in the week it was done, and the line says so', () => {
    const a = reviewOf(state, '2026-10-14');
    const b = reviewOf(state, '2026-10-14', '2026-10-12');
    expect(a.done).toBe(1);
    expect(a.planned).toBe(1);
    expect(a.missed).toEqual([]);
    expect(a.minutes).toBe(45);
    expect(a.doneElsewhere).toEqual({ count: 1, when: 'later' });
    expect(weekCountLine(a)).toBe('1 van 1 gedaan, 1 in de week erna · 45 min');
    expect(b.done).toBe(1);
    expect(b.planned).toBe(2);
    expect(b.minutes).toBe(90);
    // No loose training: it belongs to a planned one, a week earlier.
    expect(b.extraLogged).toBe(0);
    expect(b.fromElsewhere).toEqual({ count: 1, when: 'earlier' });
    expect(weekCountLine(b)).toBe('1 gedaan, 1 uit de week ervoor · 1:30 uur');
    expect(weekCountLine(reviewOf(state, '2026-10-19', '2026-10-12'))).toBe('1 van 2 gedaan, 1 uit de week ervoor · 1:30 uur');
    // Over the weeks together it counts once.
    expect(a.done + b.done).toBe(2);
    // The log and the planning are untouched.
    expect(lr.scheduledDate).toBe('2026-10-11');
    expect(state.logs[1].completedDate).toBe('2026-10-12');
  });

  it('the row Je week in Week says the same as the review (pages/Week.tsx: weekProgress, verschoven)', () => {
    const rowOf = (weekStart: string, current: boolean) => {
      const r = reviewOf(state, '2026-10-14', weekStart);
      const p = weekProgress(state.plan.filter((x) => x.weekStartDate === weekStart), state.logs, byId as never);
      const shifted = shiftedProgress(p, r);
      expect(shifted).toEqual({ done: r.done, total: r.planned });
      return weekSoFarRow({ current, ...shifted, doneMinutes: r.minutes, ...elsewhereNotes(r) }).sub;
    };
    expect(rowOf(W, false)).toBe('1 van 1 gedaan, 1 in de week erna · 0:45 uur');
    expect(rowOf('2026-10-12', true)).toBe('1 van 2 gedaan, 1 uit de week ervoor · 1:30 uur');
  });

  it('a log a week earlier: "in de week ervoor", further away "in een andere week"', () => {
    const mo = ps('mo', 'tpl_easy_run', '2026-10-05');
    const early = reviewOf({ plan: [mo], logs: [log(mo, '2026-10-04')] }, '2026-10-14');
    expect(weekCountLine(early)).toBe('1 gedaan in de week ervoor');
    const far = reviewOf({ plan: [mo], logs: [log(mo, '2026-11-06')] }, '2026-11-10');
    expect(weekCountLine(far)).toBe('1 gedaan in een andere week');
    expect(weekCountLine(reviewOf({ plan: [mo], logs: [log(mo, '2026-11-06')] }, '2026-11-06', '2026-11-02'))).toBe('1 gedaan, 1 uit een andere week · 45 min');
  });

  it('the week bar puts it on the day it was done: not on Sunday 11, but on Monday 12 of the week after', () => {
    const ids = (m: Map<string, PlannedSession[]>, day: string) => (m.get(day) ?? []).map((x) => x.id);
    const planned = stripSessionsByDay(state.plan, state.logs, W);
    expect(ids(planned, '2026-10-11')).toEqual([]);
    expect(ids(planned, '2026-10-06')).toEqual(['ua']);
    const next = stripSessionsByDay(state.plan, state.logs, '2026-10-12');
    expect(ids(next, '2026-10-12')).toEqual(['lr']);
    expect(ids(next, '2026-10-13')).toEqual(['nx']);
    // Without a log it stays on the planned day.
    expect(ids(stripSessionsByDay(state.plan, [], W), '2026-10-11')).toEqual(['lr']);
  });

  it('a log a week earlier (Sunday for the planned Monday) gives "gedaan zo 4"', () => {
    const mo = ps('mo', 'tpl_easy_run', '2026-10-05');
    expect(rowExtra({ done: true, doneOn: doneOnOtherDay(mo, log(mo, '2026-10-04')) })?.text).toBe('gedaan zo 4');
  });

  it('a log of a month earlier or later names the month with it', () => {
    const mo = ps('mo', 'tpl_easy_run', '2026-10-06');
    // Planned on Tuesday the 6th and linked afterwards to a log of Friday the 6th.
    const text = rowExtra({ done: true, doneOn: doneOnOtherDay(mo, log(mo, '2026-11-06')) })?.text;
    expect(text).toBe('gedaan vr 6 nov');
  });
});

// A moved or caught-up training counts on the day of doing, also across the week boundary.
describe('moved or caught up, on the day it was done', () => {
  const ua = ps('ua', 'tpl_upper_a', '2026-10-06');
  it('moved to Monday and done on Monday: counts in the week after, the old week does not see it anymore', () => {
    const lr = ps('lr', 'tpl_long_run', '2026-10-12', { status: 'moved', movedFromDate: '2026-10-11', lock: { by: 'user', at: '2026-10-10T08:00:00Z' } });
    const state: WeekState = { plan: [ua, lr], logs: [log(ua), log(lr)] };
    expect(reviewOf(state, '2026-10-14')).toMatchObject({ done: 1, planned: 1 });
    expect(reviewOf(state, '2026-10-14').doneElsewhere).toBeUndefined();
    expect(reviewOf(state, '2026-10-14', '2026-10-12')).toMatchObject({ done: 1, minutes: 45 });
    expect(reviewOf(state, '2026-10-14', '2026-10-12').fromElsewhere).toBeUndefined();
  });

  it('moved to Tuesday but done on Sunday already: counts on Sunday, in the week before', () => {
    const lr = ps('lr', 'tpl_long_run', '2026-10-13', { status: 'moved', movedFromDate: '2026-10-11', lock: { by: 'user', at: '2026-10-10T08:00:00Z' } });
    const state: WeekState = { plan: [ua, lr], logs: [log(ua), log(lr, '2026-10-11', { durationMinutes: 90 })] };
    const prev = reviewOf(state, '2026-10-14');
    expect(prev).toMatchObject({ done: 2, planned: 2, minutes: 135, fromElsewhere: { count: 1, when: 'later' } });
    expect(weekCountLine(prev)).toBe('2 van 2 gedaan, 1 uit de week erna · 2:15 uur');
    const next = reviewOf(state, '2026-10-19', '2026-10-12');
    expect(next).toMatchObject({ done: 0, planned: 0, minutes: 0, doneElsewhere: { count: 1, when: 'earlier' } });
    expect(weekCountLine(next)).toBe('1 gedaan in de week ervoor');
  });

  it('a catch-up in the week after, done there: counts there, the skipped old row counts nowhere', () => {
    const old = ps('old', 'tpl_long_run', '2026-10-09', { status: 'skipped', lock: { by: 'user', at: '2026-10-10T08:00:00Z' } });
    const catchUp = ps('cu', 'tpl_long_run', '2026-10-13', { lock: { by: 'user', at: '2026-10-10T08:00:00Z' }, catchUp: { fromId: 'old', fromDate: '2026-10-09' } });
    const state: WeekState = { plan: [ua, old, catchUp], logs: [log(ua), log(catchUp, '2026-10-14')] };
    expect(reviewOf(state, '2026-10-19')).toMatchObject({ done: 1, planned: 1, missed: [] });
    expect(reviewOf(state, '2026-10-19', '2026-10-12')).toMatchObject({ done: 1, planned: 1, minutes: 45 });
  });
});

describe('Sunday and Monday', () => {
  const plan = [ps('ub', 'tpl_upper_b', '2026-10-07'), ps('lr', 'tpl_long_run', '2026-10-11')];
  it('Sunday: the training of today is not missed, the week runs and Gemist refers to Week opnieuw plannen', () => {
    const r = reviewOf({ plan, logs: [] }, '2026-10-11');
    expect(r.missed).toEqual(['Bovenlichaam B']);
    expect(r.replan).toBe(true);
    clock('2026-10-11');
    expect(missedInWeek(plan, [], byId, { leave: undefined, templates: byId })).toBe(1);
    expect(attentionLines(r).find((a) => a.key === 'missed')!.value).toContain('Week opnieuw plannen');
  });
  it('Monday: the past week counts Sunday as missed and refers nowhere anymore', () => {
    const r = reviewOf({ plan, logs: [] }, '2026-10-12');
    expect(r.missed).toEqual(['Bovenlichaam B', 'Lange duurloop']);
    expect(r.replan).toBe(false);
    expect(attentionLines(r).find((a) => a.key === 'missed')!.value).not.toContain('Week opnieuw plannen');
  });
});

describe('without a gym', () => {
  const leave: LeavePeriod[] = [{ id: 'g', kind: 'no_gym', startDate: '2026-10-06', endDate: '2026-10-09' }];
  const plan = [ps('er', 'tpl_easy_run', '2026-10-06'), ps('la', 'tpl_lower_a', '2026-10-07'), ps('ub', 'tpl_upper_b', '2026-10-08'), ps('ua', 'tpl_upper_a', '2026-10-09', { status: 'skipped' })];
  it('a run stays missed, strength lapses, logged strength is done, skipped strength does not count', () => {
    const state: WeekState = { plan, logs: [log(plan[2])], leave };
    const r = reviewOf(state, '2026-10-13');
    clock('2026-10-13');
    const rows = weekRows(state);
    expect(r.missed).toEqual(namesWith(rows, 'missed'));
    expect(r.lapsed).toEqual(namesWith(rows, 'away'));
    expect([...(r.skipped ?? []), ...(r.skippedOff ?? [])]).toEqual(namesWith(rows, 'skipped'));
    expect(r.missed).toEqual(['Rustige duurloop']);
    expect(r.lapsed).toEqual(['Benen A (zwaar)']);
    expect(r.done).toBe(1);
    expect(r.planned).toBe(2);
    expect(r.skippedOff).toEqual(['Bovenlichaam A']);
  });
});

describe('sick and vacation', () => {
  it('sick from Wednesday: Tuesday stays missed, Wednesday up to the day of reporting better lapses, the day after is missed again', () => {
    const illness: IllnessEpisode[] = [{ id: 'i', kind: 'below_neck', startDate: '2026-10-07', endDate: '2026-10-09' }];
    const plan = [ps('a', 'tpl_upper_a', '2026-10-06'), ps('b', 'tpl_easy_run', '2026-10-07'), ps('c', 'tpl_upper_b', '2026-10-09'), ps('d', 'tpl_long_run', '2026-10-10')];
    const state: WeekState = { plan, logs: [], illness };
    const r = reviewOf(state, '2026-10-13');
    clock('2026-10-13');
    const rows = weekRows(state);
    expect(r.missed).toEqual(['Bovenlichaam A', 'Lange duurloop']);
    expect(r.lapsed).toEqual(['Rustige duurloop', 'Bovenlichaam B']);
    expect(r.missed).toEqual(namesWith(rows, 'missed'));
    expect(r.lapsed).toEqual(namesWith(rows, 'away'));
    expect(r.planned).toBe(2);
    expect(weekRestLines(r, { missedShown: true })).toEqual(['Vervallen: Rustige duurloop en Bovenlichaam B, telt niet mee']);
  });

  it('sick and logged anyway: done, not lapsed', () => {
    const illness: IllnessEpisode[] = [{ id: 'i', kind: 'above_neck', startDate: '2026-10-06' }];
    const plan = [ps('a', 'tpl_easy_run', '2026-10-06'), ps('b', 'tpl_upper_b', '2026-10-07')];
    const r = reviewOf({ plan, logs: [log(plan[0])], illness }, '2026-10-08');
    expect(r.done).toBe(1);
    expect(r.lapsed).toEqual(['Bovenlichaam B']);
    expect(r.planned).toBe(1);
  });

  it('vacation in a running week: past lapses, what is still to come is nowhere and does not count', () => {
    const leave: LeavePeriod[] = [{ id: 'v', kind: 'no_training', startDate: '2026-10-07', endDate: '2026-10-10' }];
    const plan = [ps('a', 'tpl_upper_a', '2026-10-06'), ps('b', 'tpl_easy_run', '2026-10-07'), ps('c', 'tpl_upper_b', '2026-10-09'), ps('d', 'tpl_long_run', '2026-10-11')];
    const state: WeekState = { plan, logs: [log(plan[0])], leave };
    const r = reviewOf(state, '2026-10-08');
    clock('2026-10-08');
    const rows = weekRows(state);
    expect(r.lapsed).toEqual(['Rustige duurloop']);
    expect(r.lapsed).toEqual(namesWith(rows, 'away'));
    expect(r.planned).toBe(2);
    expect(r.missed).toEqual([]);
  });
});

describe('taper for a race and the start of the programme', () => {
  it('after race day what was not done in the taper lapses, as in Week; the race itself stays missed', () => {
    const plan = [ps('a', 'tpl_easy_run', '2026-10-07'), ps('r', 'tpl_race', '2026-10-10')];
    const state: WeekState = { plan, logs: [] };
    const r = reviewOf(state, '2026-10-12');
    clock('2026-10-12');
    const rows = weekRows(state);
    expect(r.lapsed).toEqual(['Rustige duurloop']);
    expect(r.lapsed).toEqual(namesWith(rows, 'away'));
    expect(r.missed).toEqual(namesWith(rows, 'missed'));
  });
  it('before the start of the programme nothing lapses in the review', () => {
    const late: Program = { ...program, startDate: '2026-10-08' };
    const leave: LeavePeriod[] = [{ id: 'v', kind: 'no_training', startDate: '2026-10-06', endDate: '2026-10-09' }];
    const plan = [ps('a', 'tpl_upper_a', '2026-10-06'), ps('b', 'tpl_easy_run', '2026-10-09')];
    const r = buildWeekReview({ weekStart: W, plannedSessions: plan, logs: [], templates, program: late, planChangeLog: [], asOf: '2026-10-12', leavePeriods: leave })!;
    expect(r.lapsed).toEqual(['Rustige duurloop']);
  });
});

describe('a row from before the start of the programme', () => {
  const late: Program = { ...program, startDate: '2026-10-08' };
  const plan = [ps('a', 'tpl_upper_a', '2026-10-06'), ps('b', 'tpl_easy_run', '2026-10-09')];
  const pause = { leave: undefined, templates: byId, programStart: late.startDate };

  it('Week and the card follow the review: not missed, a state of its own, a row after the start stays missed', () => {
    const r = buildWeekReview({ weekStart: W, plannedSessions: plan, logs: [], templates, program: late, planChangeLog: [], asOf: '2026-10-10' })!;
    clock('2026-10-10');
    expect(r.missed).toEqual(['Rustige duurloop']);
    expect(r.lapsed ?? []).toEqual([]);
    expect(missedInWeek(plan, [], byId, pause)).toBe(1);
    expect(deriveSessionStatus(plan[0], [], false, pause).status).toBe('before');
    expect(deriveSessionStatus(plan[1], [], false, pause).status).toBe('missed');
  });

  it('the row says "voor de start", not lapsed', () => {
    expect(rowExtra({ before: true } as Parameters<typeof rowExtra>[0])?.text).toBe('voor de start');
  });

  it('no Inhalen, but there is for a row after the start', () => {
    clock('2026-10-10');
    const a = catchUpEligibility(plan[0], templates.find((t) => t.id === 'tpl_upper_a')!, { logged: false, today: '2026-10-10', caughtUp: false, pause });
    const b = catchUpEligibility(plan[1], templates.find((t) => t.id === 'tpl_easy_run')!, { logged: false, today: '2026-10-10', caughtUp: false, pause });
    expect(a).toEqual({ ok: false, reason: 'before' });
    expect(b.ok).toBe(true);
  });

  it('weekLoss does not count it, but does a row after the start', () => {
    clock('2026-10-10');
    const sessions = [ps('a', 'tpl_upper_a', '2026-10-06'), ps('b', 'tpl_upper_b', '2026-10-09')];
    const inp = { today: '2026-10-10', sessions, logs: [], templates };
    expect(weekLoss({ ...inp, programStart: late.startDate }).map((l) => l.name)).toEqual(['Bovenlichaam B']);
    expect(weekLoss(inp)).toHaveLength(2);
  });

  it('Niet gedaan? does not ask about it, but does about a row after the start', () => {
    const sessions = [ps('a', 'tpl_easy_run', '2026-10-07'), ps('b', 'tpl_long_run', '2026-10-08')];
    const mi = { plannedSessions: sessions, logs: [], templates, today: '2026-10-10', settings: MISSED_ADVICE, memory: {} };
    expect(planMissed({ ...mi, programStart: late.startDate }).item).toMatchObject({ session: { id: 'b' } });
    expect(planMissed({ ...mi, plannedSessions: [sessions[0]], programStart: late.startDate }).item).toBeUndefined();
  });
});

describe('a catch-up that was skipped itself', () => {
  it('the old and the new row are both listed as skipped in Week; the review names the name once, with 2 keer', () => {
    const old = ps('old', 'tpl_long_run', '2026-10-06', { status: 'skipped' });
    const nw = ps('new', 'tpl_long_run', '2026-10-08', { status: 'skipped', catchUp: { fromId: 'old', fromDate: '2026-10-06' } });
    const state: WeekState = { plan: [old, nw], logs: [] };
    const r = reviewOf(state, '2026-10-13');
    clock('2026-10-13');
    expect(namesWith(weekRows(state), 'skipped')).toEqual(['Lange duurloop', 'Lange duurloop']);
    expect(weekRestLines(r, { missedShown: true })).toEqual(['Overgeslagen: Lange duurloop (2 keer)']);
    expect(r.planned).toBe(2);
  });
});

// Random states: what the review calls missed, skipped and lapsed is what the rows in Week say, and the sum closes. The
// seed is fixed, so a failure can be found again.
describe('random: review against the rows of Week', () => {
  const pool = ['tpl_upper_a', 'tpl_upper_b', 'tpl_lower_a', 'tpl_easy_run', 'tpl_long_run', 'tpl_herstel'].filter((id) => byId.has(id));
  let seed = 20261115;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

  it('400 states over every day of the week and the Monday after', () => {
    const errors: string[] = [];
    const seen = { lapsed: 0, skipped: 0, notCounted: 0, missed: 0, caughtUp: 0 };
    for (let n = 0; n < 400; n++) {
      const plan: PlannedSession[] = [];
      const logs: SessionLog[] = [];
      for (let d = 0; d < 7; d++) {
        if (rnd() < 0.25) continue;
        const date = addDays(W, d);
        const s = ps(`s${d}`, pick(pool), date, rnd() < 0.25 ? { status: 'skipped' } : {});
        if (s.status === 'skipped' && rnd() < 0.2) s.leave = { role: 'dropped' } as PlannedSession['leave'];
        plan.push(s);
        // A catch-up: a later row that points at a skipped earlier row.
        const earlier = plan.find((x) => x.status === 'skipped' && x.id !== s.id && !x.leave);
        if (earlier && rnd() < 0.3) s.catchUp = { fromId: earlier.id, fromDate: earlier.scheduledDate };
        if (rnd() < 0.3) logs.push(log(s, addDays(date, pick([-1, 0, 0, 0, 1, 2]))));
      }
      const start = addDays(W, Math.floor(rnd() * 7));
      const leave: LeavePeriod[] | undefined = rnd() < 0.5 ? [{ id: 'p', kind: pick(['no_gym', 'no_training', 'trek', 'free_days'] as const), startDate: start, endDate: addDays(start, Math.floor(rnd() * 3)) }] : undefined;
      const iStart = addDays(W, Math.floor(rnd() * 7));
      const illness: IllnessEpisode[] | undefined = rnd() < 0.4 ? [{ id: 'i', kind: 'below_neck', startDate: iStart, endDate: rnd() < 0.5 ? addDays(iStart, Math.floor(rnd() * 3)) : undefined }] : undefined;
      const asOf = addDays(W, Math.floor(rnd() * 9));
      const open = rnd() < 0.2 && plan.length ? pick(plan) : undefined;
      const openDraft = open && !logs.some((l) => l.plannedSessionId === open.id) ? open.id : undefined;
      const state: WeekState = { plan, logs, leave, illness, openDraft };
      clock(asOf);
      const r = reviewOf(state, asOf);
      const rows = weekRows(state);
      const upcoming = rows.filter((x) => x.status === 'today' || x.status === 'planned' || x.status === 'moved');
      const say = (what: string, got: string[], want: string[]) => { if (JSON.stringify(got) !== JSON.stringify(want)) errors.push(`stand ${n} (${asOf}) ${what}: terugblik ${JSON.stringify(got)}, Week ${JSON.stringify(want)}\n  ${JSON.stringify(state)}`); };
      say('gemist', r.missed, namesWith(rows, 'missed'));
      say('vervallen', r.lapsed ?? [], namesWith(rows, 'away'));
      say('overgeslagen', [...(r.skipped ?? []), ...(r.skippedOff ?? [])].sort(), namesWith(rows, 'skipped').sort());
      seen.lapsed += r.lapsed?.length ?? 0; seen.skipped += r.skipped?.length ?? 0; seen.notCounted += r.skippedOff?.length ?? 0; seen.missed += r.missed.length; seen.caughtUp += caughtUpMap(plan).size;
      // The sum: done, missed, skipped and what still comes and counts together make "van n".
      const left = r.planned - r.done - r.missed.length - (r.skipped?.length ?? 0);
      if (left < 0 || left > upcoming.length) errors.push(`stand ${n} (${asOf}) som: van ${r.planned}, gedaan ${r.done}, gemist ${r.missed.length}, overgeslagen ${r.skipped?.length}, komt nog ${upcoming.length}\n  ${JSON.stringify(state)}`);
      vi.useRealTimers();
    }
    expect(errors.slice(0, 5)).toEqual([]);
    // Not silently empty: every kind occurred.
    for (const [kind, count] of Object.entries(seen)) expect(count, kind).toBeGreaterThan(20);
  });
});

describe('load and leg day with a log on another day', () => {
  it('Benen A planned on Monday, done on Tuesday: the load and the leg day are on Tuesday, the row on Monday', () => {
    const la = ps('la', 'tpl_lower_a', '2026-10-05');
    const days = dayLoads({ weekStart: W, logs: [log(la, '2026-10-06')], plannedSessions: [la], templates, today: '2026-10-08' });
    const mon = days.find((d) => d.date === '2026-10-05')!;
    const tue = days.find((d) => d.date === '2026-10-06')!;
    expect(mon.load).toBe(0);
    expect(mon.legTemplate).toBeUndefined();
    expect(tue.load).toBeGreaterThan(0);
    expect(tue.legTemplate?.id).toBe('tpl_lower_a');
    expect(la.scheduledDate).toBe('2026-10-05');
  });
});
