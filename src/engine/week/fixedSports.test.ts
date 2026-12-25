import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';
import { addDays, daysBetween } from '../../utils/dates';
import { planPass, type PlanPassContext } from '../planning/planPass';
import { withCountingSports } from '../history/sportTemplate';
import { fixedInLeave, fixedKeptInNoGym, fixedLeaveNote, fixedNoGymNote, fixedSessionsForWeek, keptFixedNote, reconcileFixedSessions } from './fixedSports';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { lockLevel, validateWeeks, hardDayLimit } from './weekValidator';
import { raceBlocks } from '../running/raceBlock';
import { recentAdherence } from '../route/onCourse';
import { planLeaveChange } from './leaveProposal';
import { autoTickMatch } from '../core/autoTick';
import type { TrainingGoal } from '../../models/goals';
import type { SportHandlingMap } from '../history/sportRole';

const { templates: base } = buildDefaultProgramData();
const TODAY = '2026-11-02';
const football: SportHandlingMap = { football: { role: 'fixed', fixed: [{ day: 2, minutes: 60, intensity: 'moderate' }, { day: 6, minutes: 90, intensity: 'high' }] } };
const templates = withCountingSports(base, { sportHandling: football });
// Five training days of ASCEND, Wednesday to Sunday, rest on Monday, and football on Tuesday and Saturday.
const DAYS: [number, string][] = [[2, 'tpl_lower_a'], [3, 'tpl_upper_a'], [4, 'tpl_easy_run'], [5, 'tpl_hill_intervals'], [6, 'tpl_long_run']];
const week = (monday: string): PlannedSession[] => DAYS.map(([d, templateId], i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, d), weekStartDate: monday, status: 'planned', order: i }));
const sessions = [...week('2026-11-02'), ...week('2026-11-09'), ...week('2026-11-16')];
let n = 0;
const ctx = (over: Partial<PlanPassContext> = {}): PlanPassContext => ({
  today: TODAY, logs: [], templates, program: null, blocks: [], restDay: 1, until: '2026-11-22', newId: () => `new${++n}`, fixedSports: football, ...over,
});
const byId = new Map(templates.map((t) => [t.id, t]));

describe('the fixed rows', () => {
  it('a week with football on Tuesday and Saturday', () => {
    expect(fixedSessionsForWeek(TODAY, football).map((r) => [r.date, r.slot.intensity])).toEqual([['2026-11-03', 'moderate'], ['2026-11-07', 'high']]);
  });

  it('are added with a slot of yours, and a second time changes nothing', () => {
    const first = reconcileFixedSessions(sessions, football, { today: TODAY, until: '2026-11-22', logs: [], newId: () => `f${++n}` });
    expect(first.added).toHaveLength(6);
    const row = first.sessions.find((s) => s.fixed && s.scheduledDate === '2026-11-07')!;
    expect(row).toMatchObject({ templateId: 'sport_football', plannedMinutes: 90, fixed: { sport: 'football', day: 6, intensity: 'high' } });
    expect(lockLevel(row, new Set(), TODAY)).toBe(1);
    const second = reconcileFixedSessions(first.sessions, football, { today: TODAY, until: '2026-11-22', logs: [], newId: () => `f${++n}` });
    expect(second.added.length + second.removed.length + second.changed.length).toBe(0);
  });

  it('another role removes only the open rows; what is past or logged stays', () => {
    const first = reconcileFixedSessions(sessions, football, { today: '2026-11-01', until: '2026-11-22', logs: [], newId: () => `f${++n}` }).sessions;
    const tuesday = first.find((s) => s.fixed && s.scheduledDate === '2026-11-03')!;
    const log: SessionLog = { id: 'l1', plannedSessionId: tuesday.id, templateId: 'sport_football', type: 'cardio', countedSport: 'football', completedDate: '2026-11-03', completedAt: '2026-11-03T21:00:00Z', variant: 'custom', durationMinutes: 60, source: 'garmin' };
    const off = reconcileFixedSessions(first, { football: { role: 'count' } }, { today: '2026-11-05', until: '2026-11-22', logs: [log], newId: () => `f${++n}` });
    expect(off.sessions.some((s) => s.id === tuesday.id)).toBe(true);
    expect(off.sessions.filter((s) => s.fixed && s.scheduledDate >= '2026-11-05')).toEqual([]);
  });

  it('your own move replaces the fixed day for that week', () => {
    const first = reconcileFixedSessions(sessions, football, { today: TODAY, until: '2026-11-22', logs: [], newId: () => `f${++n}` }).sessions;
    const moved = first.map((s) => (s.fixed && s.scheduledDate === '2026-11-10' ? { ...s, scheduledDate: '2026-11-11', status: 'moved' as const } : s));
    const again = reconcileFixedSessions(moved, football, { today: TODAY, until: '2026-11-22', logs: [], newId: () => `f${++n}` });
    expect(again.added).toEqual([]);
    expect(again.sessions.some((s) => s.fixed && s.scheduledDate === '2026-11-11')).toBe(true);
  });
});

describe('the planning round with football on Tuesday and Saturday, five days', () => {
  const result = planPass(sessions, ctx());
  const fixedRows = result.sessions.filter((s) => s.fixed);

  it('the fixed rows are in front and stay on their day', () => {
    // `until` is the window of the week check. The fixed rows go eight weeks ahead of their own, as opening the app
    // places them.
    expect(fixedRows.filter((s) => s.scheduledDate <= '2026-11-22').map((s) => s.scheduledDate)).toEqual(['2026-11-03', '2026-11-07', '2026-11-10', '2026-11-14', '2026-11-17', '2026-11-21']);
    expect(fixedRows).toHaveLength(16);
    expect(result.repairs.filter((r) => r.rule === 'FIXED-SPORT' && r.added)).toHaveLength(16);
  });

  it('no heavy leg strength from ASCEND within 48 hours after Tuesday or 72 hours after Saturday', () => {
    for (const s of result.sessions) {
      const t = byId.get(s.templateId);
      if (!t || s.fixed || s.status === 'skipped' || t.type !== 'strength' || !isLegHeavyTemplate(t)) continue;
      for (const f of fixedRows) {
        const after = daysBetween(f.scheduledDate, s.scheduledDate);
        const rest = f.fixed!.intensity === 'high' ? 2 : 1;
        expect({ legs: s.scheduledDate, after: f.scheduledDate, ok: after < 0 || after > rest || (s.plannedMinutes !== undefined && s.plannedMinutes < t.durationVariants.full) }).toMatchObject({ ok: true });
      }
    }
  });

  it('no more hard days than the limit: the hard run beside the match becomes easy', () => {
    expect(hardDayLimit(5)).toBe(3);
    expect(validateWeeks({ sessions: result.sessions, logs: [], templates, today: TODAY, restDay: 1, until: '2026-11-22' }).filter((f) => f.rule === 'HARD-DAYS')).toEqual([]);
  });

  it('a second round changes nothing anymore', () => {
    const again = planPass(result.sessions, ctx());
    expect(again.repairs).toEqual([]);
  });

  it('without a fixed appointment the round is as it was', () => {
    const plain = planPass(sessions, { ...ctx(), templates: base, fixedSports: undefined });
    const none = planPass(sessions, { ...ctx(), templates: base, fixedSports: null });
    expect(JSON.stringify(none.sessions)).toBe(JSON.stringify(plain.sessions));
    expect(none.repairs).toEqual(plain.repairs);
  });
});

describe('a fixed row that you moved yourself stays yours (point 1)', () => {
  const opts = (today: string) => ({ today, until: '2026-11-22', logs: [], newId: () => `f${++n}` });
  const first = () => reconcileFixedSessions(sessions, football, opts(TODAY)).sessions;

  it('the row knows for which week it was set', () => {
    expect(first().find((s) => s.fixed && s.scheduledDate === '2026-11-10')?.fixed?.week).toBe('2026-11-09');
  });

  it('moved Tuesday to Thursday, the round on Wednesday: Thursday stays and nothing is added', () => {
    const moved = first().map((s) => (s.fixed && s.scheduledDate === '2026-11-10' ? { ...s, scheduledDate: '2026-11-12', status: 'moved' as const } : s));
    const again = reconcileFixedSessions(moved, football, opts('2026-11-11'));
    expect(again.removed).toEqual([]);
    expect(again.added).toEqual([]);
    expect(again.sessions.filter((s) => s.fixed && s.fixed.day === 2 && s.fixed.week === '2026-11-09').map((s) => s.scheduledDate)).toEqual(['2026-11-12']);
  });

  it('moved to another week: it stays, the old week gets no second one, the new week keeps its own row', () => {
    const moved = first().map((s) => (s.fixed && s.scheduledDate === '2026-11-10' ? { ...s, scheduledDate: '2026-11-18', weekStartDate: '2026-11-16', status: 'moved' as const } : s));
    const again = reconcileFixedSessions(moved, football, opts(TODAY));
    expect(again.removed).toEqual([]);
    expect(again.added).toEqual([]);
    const tuesdays = again.sessions.filter((s) => s.fixed?.day === 2);
    expect(tuesdays.map((s) => s.scheduledDate).sort()).toEqual(['2026-11-03', '2026-11-17', '2026-11-18']);
  });

  it('also when you no longer have the sport fixed: only the rows on their own day go', () => {
    const moved = first().map((s) => (s.fixed && s.scheduledDate === '2026-11-10' ? { ...s, scheduledDate: '2026-11-12', status: 'moved' as const } : s));
    const skipped = moved.map((s) => (s.fixed && s.scheduledDate === '2026-11-14' ? { ...s, status: 'skipped' as const } : s));
    const off = reconcileFixedSessions(skipped, { football: { role: 'count' } }, opts(TODAY));
    const left = off.sessions.filter((s) => s.fixed).map((s) => [s.scheduledDate, s.status]);
    expect(left).toEqual([['2026-11-12', 'moved'], ['2026-11-14', 'skipped']]);
  });

  it('the proposal from Vaste dag to Telt mee only says so when there are such rows', () => {
    expect(keptFixedNote(first(), 'football', TODAY)).toBeUndefined();
    const moved = first().map((s) => (s.fixed && s.scheduledDate === '2026-11-10' ? { ...s, scheduledDate: '2026-11-12', status: 'moved' as const } : s));
    expect(keptFixedNote(moved, 'football', TODAY)).toBe('Wat je verplaatste of oversloeg blijft staan.');
    const skipped = first().map((s) => (s.fixed && s.scheduledDate === '2026-11-14' ? { ...s, status: 'skipped' as const } : s));
    expect(keptFixedNote(skipped, 'football', TODAY)).toBe('Wat je verplaatste of oversloeg blijft staan.');
    // Another sport or something in the past does not count.
    expect(keptFixedNote(moved, 'padel', TODAY)).toBeUndefined();
    expect(keptFixedNote(moved, 'football', '2026-11-13')).toBeUndefined();
  });

  it('a row from before the field week reads its own week', () => {
    const legacy = first().map((s) => (s.fixed ? { ...s, fixed: { sport: s.fixed.sport, day: s.fixed.day, intensity: s.fixed.intensity } } : s));
    const again = reconcileFixedSessions(legacy, football, opts(TODAY));
    expect(again.added.length + again.removed.length + again.changed.length).toBe(0);
  });
});

describe('HARD-DAYS', () => {
  const hardWeek: PlannedSession[] = [[1, 'tpl_tempo_run'], [3, 'tpl_intervals'], [4, 'tpl_hill_intervals']].map(([d, templateId], i) => ({
    id: `h${i}`, templateId: templateId as string, scheduledDate: addDays('2026-11-09', d as number), weekStartDate: '2026-11-09', status: 'planned', order: i,
  }));
  const onlySat: SportHandlingMap = { football: { role: 'fixed', fixed: [{ day: 6, minutes: 90, intensity: 'high' }] } };
  const tpls = withCountingSports(base, { sportHandling: onlySat });

  it('with Duur aanpassen after a sport on Vanzelf the last hard run of ASCEND becomes easy, reported', () => {
    const result = planPass(hardWeek, ctx({ templates: tpls, fixedSports: onlySat, sportChange: 'auto' }));
    const changed = result.repairs.filter((r) => r.rule === 'HARD-DAYS');
    expect(changed.length).toBeGreaterThan(0);
    expect(result.sessions.find((s) => s.id === changed[0].sessionId)?.templateId).toBe('tpl_easy_run');
    expect(changed[0].templateId).toBe('tpl_easy_run');
    expect(changed[0].reason).toContain('voetbal');
    // A second run changes nothing.
    expect(planPass(result.sessions, ctx({ templates: tpls, fixedSports: onlySat, sportChange: 'auto' })).repairs).toEqual([]);
  });

  it('on Eerst een voorstel (the advice, also without a setting) the hard run stays, with the sport in the finding', () => {
    // Without a sport: what the run does apart from it, because the week pattern outside a block already converts tempo
    // and intervals.
    const without = planPass(hardWeek, ctx({ templates: tpls, fixedSports: {} })).sessions.map((s) => s.templateId);
    for (const sportChange of [undefined, 'propose' as const]) {
      const result = planPass(hardWeek, ctx({ templates: tpls, fixedSports: onlySat, sportChange }));
      expect(result.repairs.filter((r) => r.rule === 'HARD-DAYS')).toEqual([]);
      expect(result.sessions.filter((s) => !s.fixed).map((s) => s.templateId)).toEqual(without);
      const finding = result.remaining.find((f) => f.rule === 'HARD-DAYS');
      expect(finding?.sport).toEqual({ name: 'Voetbal', date: '2026-11-14' });
      expect(finding?.hardDays?.count).toBeGreaterThan(finding?.hardDays?.limit ?? Infinity);
      // A second run changes nothing.
      expect(planPass(result.sessions, ctx({ templates: tpls, fixedSports: onlySat, sportChange })).repairs).toEqual([]);
    }
  });

  it('a logged heavy sport counts as a hard day, recognised by the profile of the sport day (point 9)', () => {
    const rows = reconcileFixedSessions(hardWeek, onlySat, { today: '2026-11-10', logs: [], newId: () => `f${++n}` }).sessions;
    const match: SessionLog = { id: 'lf', templateId: 'sport_football', type: 'cardio', countedSport: 'football', completedDate: '2026-11-09', completedAt: '2026-11-09T20:00:00Z', variant: 'custom', durationMinutes: 90, rpe: 8, source: 'garmin' };
    const msg = (logs: SessionLog[]) => validateWeeks({ sessions: rows, logs, templates: tpls, today: '2026-11-10', restDay: 7 }).find((f) => f.rule === 'HARD-DAYS')?.message ?? '';
    expect(msg([])).toContain('4 harde dagen');
    expect(msg([match])).toContain('5 harde dagen');
  });

  it('without a heavy sport of your own the rule does nothing', () => {
    expect(validateWeeks({ sessions: hardWeek, logs: [], templates: base, today: TODAY, restDay: 1 }).filter((f) => f.rule === 'HARD-DAYS')).toEqual([]);
  });
});

describe('a trek in the same week', () => {
  const trek: LeavePeriod = { id: 'trek1', kind: 'trek', startDate: '2026-11-13', endDate: '2026-11-15' };

  it('the race on a day of the trek lapses, with a note', () => {
    expect(fixedSessionsForWeek('2026-11-09', football, [trek]).map((r) => r.date)).toEqual(['2026-11-10']);
    const items = fixedInLeave(TODAY, '2026-11-22', football, [trek]);
    expect(items.map((i) => i.date)).toEqual(['2026-11-14']);
    expect(fixedLeaveNote(items[0])).toBe('Voetbal op zaterdag 14 november valt op je tocht en vervalt.');
    const result = planPass(sessions, ctx({ leave: [trek] }));
    expect(result.sessions.some((s) => s.fixed && s.scheduledDate === '2026-11-14')).toBe(false);
    expect(result.sessions.some((s) => s.fixed && s.scheduledDate === '2026-11-10')).toBe(true);
  });

  it('the proposal for the trek says which appointment lapses, and only removes it with Akkoord', () => {
    const rows = planPass(sessions, ctx()).sessions;
    const plan = planLeaveChange({ mode: 'add', period: trek, existing: [], sessions: rows, logs: [], templates, today: TODAY, context: (periods) => ctx({ leave: periods }) });
    expect(plan.notes).toContain('Voetbal op zaterdag 14 november valt op je tocht en vervalt.');
    const sat = rows.find((s) => s.fixed && s.scheduledDate === '2026-11-14')!;
    expect(plan.proposal.changes.some((c) => c.plannedSessionId === sat.id && c.action === 'remove')).toBe(true);
    // Nothing is stored yet, so the row is still there.
    expect(rows.some((s) => s.id === sat.id)).toBe(true);
  });
});

describe('a period without a gym', () => {
  const away: LeavePeriod = { id: 'weg', kind: 'no_gym', startDate: '2026-11-09', endDate: '2026-11-15', noGym: { amount: 'light', strength: 'bodyweight', hills: false } };

  it('the fixed appointments stay and the period does its work otherwise', () => {
    expect(fixedSessionsForWeek('2026-11-09', football, [away]).map((r) => r.date)).toEqual(['2026-11-10', '2026-11-14']);
    expect(fixedInLeave(TODAY, '2026-11-15', football, [away])).toEqual([]);
    const result = planPass(sessions, ctx({ leave: [away] }));
    const inWeek = result.sessions.filter((s) => s.status !== 'skipped' && s.scheduledDate >= away.startDate && s.scheduledDate <= away.endDate);
    for (const d of ['2026-11-10', '2026-11-14']) expect(inWeek.some((s) => s.fixed && s.scheduledDate === d), d).toBe(true);
    // Without a gym there is no gym strength but bodyweight, and at most two runs.
    expect(inWeek.some((s) => s.templateId === 'tpl_lower_a' || s.templateId === 'tpl_upper_a')).toBe(false);
    expect(inWeek.filter((s) => byId.get(s.templateId)?.type === 'cardio' && !s.fixed).length).toBeLessThanOrEqual(2);
    // A second run changes nothing.
    expect(planPass(result.sessions, ctx({ leave: [away] })).repairs).toEqual([]);
  });

  it('the proposal says which appointment stays; a vacation on that day wins', () => {
    const items = fixedKeptInNoGym(TODAY, '2026-11-15', football, [away]);
    expect(items.map((i) => i.date)).toEqual(['2026-11-10', '2026-11-14']);
    expect(fixedNoGymNote(items[0])).toBe('Voetbal op dinsdag 10 november blijft staan. Ben je er niet, sla hem dan over in Week.');
    const holiday: LeavePeriod = { id: 'vak', kind: 'no_training', startDate: '2026-11-14', endDate: '2026-11-14' };
    expect(fixedKeptInNoGym(TODAY, '2026-11-15', football, [away, holiday]).map((i) => i.date)).toEqual(['2026-11-10']);
    const rows = planPass(sessions, ctx()).sessions;
    const plan = planLeaveChange({ mode: 'add', period: away, existing: [], sessions: rows, logs: [], templates, today: TODAY, context: (periods) => ctx({ leave: periods }) });
    expect(plan.notes).toContain('Voetbal op zaterdag 14 november blijft staan. Ben je er niet, sla hem dan over in Week.');
    // The proposal does not touch the appointments themselves.
    const fixedIds = new Set(rows.filter((s) => s.fixed && s.scheduledDate >= away.startDate && s.scheduledDate <= away.endDate).map((s) => s.id));
    expect(plan.proposal.changes.some((c) => 'plannedSessionId' in c && fixedIds.has(c.plannedSessionId as string))).toBe(false);
  });
});

describe('a Top race in two weeks', () => {
  const race = { id: 'race', name: 'Wedstrijd', status: 'active', targetDate: '2026-11-15', createdAt: '', updatedAt: '', priority: 'top', priorityChosen: true,
    requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }] } as unknown as TrainingGoal;

  it('the fixed appointments stay: the race block does not touch what is yours', () => {
    const result = planPass(sessions, ctx({ blocks: raceBlocks([race], 'gr5', '2027-08-01', TODAY) }));
    for (const d of ['2026-11-03', '2026-11-07', '2026-11-10', '2026-11-14']) expect(result.sessions.some((s) => s.fixed && s.scheduledDate === d && s.status !== 'skipped'), d).toBe(true);
  });
});

describe('checking off and Volgehouden', () => {
  it('the logged football of that day checks off the fixed row', () => {
    const rows = planPass(sessions, ctx()).sessions;
    const match = { externalId: 'test:fb', source: 'garmin' as const, start: '2026-11-07T15:00:00', kind: 'other' as const, durationSec: 95 * 60, treadmill: false, countedSport: 'football' as const };
    expect(autoTickMatch(match, rows, templates, [], '2026-11-08')?.session.fixed?.day).toBe(6);
  });

  it('a fixed appointment does not count in Volgehouden', () => {
    const past = planPass(sessions, ctx()).sessions;
    const a = recentAdherence({ today: '2026-11-23', program: null, plannedSessions: past, logs: [], templates, planChangeLog: [] });
    const b = recentAdherence({ today: '2026-11-23', program: null, plannedSessions: past.filter((s) => !s.fixed), logs: [], templates, planChangeLog: [] });
    expect(a.planned).toBe(b.planned);
  });
});
