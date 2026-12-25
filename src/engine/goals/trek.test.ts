import { describe, it, expect } from 'vitest';
import { planPass, type PlanPassContext } from '../planning/planPass';
import { planLeaveChange, type LeavePlan } from '../week/leaveProposal';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { leaveDays, leaveLabelOn, lightDays, isLeavePeriod } from '../week/leave';
import { trekLightDaysBefore } from './trekTaper';
import {
  MAX_TREK_DAYS, nextTrek, parseTrekPlace, periodToTrekDraft, trekFacts, trekToPeriod, validateTrekDraft, whenText, type TrekDraft,
} from './trek';
import { migrateLeavePeriods } from '../../storage/core/migrations';
import { raceBlocks } from '../running/raceBlock';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { LeavePeriod } from '../../models/leave';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';

const { templates } = buildDefaultProgramData();
// A Wednesday.
const TODAY = '2026-10-07';
const GOAL_DAY = '2027-07-18';
// The weekly pattern with the rest day on Thursday, as in the leave tests.
const DAYS = ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
const week = (monday: string): PlannedSession[] => DAYS.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
const sid = (monday: string, i: number) => `${monday}-${i}`;

const RACE = {
  id: 'race', name: 'Hardloopwedstrijd', status: 'active', targetDate: '2027-03-06', createdAt: '', updatedAt: '',
  requirements: [
    { id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' },
    { id: 'r2', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 47, unit: 'min' }, discipline: 'running' },
  ],
} as TrainingGoal;
const BLOCKS = raceBlocks([RACE], 'gr5', GOAL_DAY, TODAY);

const draft = (over: Partial<TrekDraft> = {}): TrekDraft => ({ name: 'Sneeuwhike', startDate: '2026-10-31', days: 2, terrain: 'snow', packKg: 9, tent: true, importance: 'goal', ...over });

function context(leave: LeavePeriod[], over: Partial<PlanPassContext> = {}): PlanPassContext {
  let n = 0;
  return { today: TODAY, logs: [], templates, program: null, blocks: [], restDay: 4, goalDay: GOAL_DAY, newId: () => `new-${n++}`, leave, ...over };
}
const open = (list: PlannedSession[]) => list.filter((s) => s.status !== 'skipped');
const on = (list: PlannedSession[], date: string) => open(list).filter((s) => s.scheduledDate === date).map((s) => s.templateId).sort();

describe('the taper for a trek', () => {
  it('two days for a trek of one day, three for two or three days, four for longer', () => {
    expect([1, 2, 3, 4, 5, 9].map((d) => trekLightDaysBefore(d, 'goal'))).toEqual([2, 3, 3, 4, 4, 4]);
  });
  it('training under way: no taper, only the normal light day before', () => {
    expect([1, 3, 6].map((d) => trekLightDaysBefore(d, 'training'))).toEqual([1, 1, 1]);
    expect(trekLightDaysBefore(2, undefined)).toBe(1);
  });
  it('the light days are in the planning and on the day bar', () => {
    const goal = trekToPeriod(draft(), 'trek-a');
    const light = lightDays([goal]);
    expect([...light.keys()].sort()).toEqual(['2026-10-28', '2026-10-29', '2026-10-30', '2026-11-02']);
    expect(light.get('2026-11-02')?.side).toBe('after');
    expect(leaveLabelOn('2026-10-28', [goal])).toMatchObject({ kind: 'light', title: 'Drie dagen voor je tocht', note: 'Sneeuwhike' });
    expect(leaveLabelOn('2026-10-29', [goal])?.title).toBe('Twee dagen voor je tocht');
    expect(leaveLabelOn('2026-10-30', [goal])?.title).toBe('Dag voor je tocht');
    expect(leaveLabelOn('2026-11-02', [goal])?.title).toBe('Dag na je tocht');
    const training = trekToPeriod(draft({ importance: 'training' }), 'trek-b');
    expect([...lightDays([training]).keys()].sort()).toEqual(['2026-10-30', '2026-11-02']);
  });
  // The race day is not called "Dag voor je tocht".
  it('a race day never gets the title of a light day', () => {
    const goal = trekToPeriod(draft(), 'trek-a');
    expect(leaveLabelOn('2026-10-30', [goal], { races: ['2026-10-30'] })).toBeUndefined();
    expect(leaveLabelOn('2026-10-29', [goal], { races: ['2026-10-30'] })?.title).toBe('Twee dagen voor je tocht');
    // A day of the tocht itself stays one.
    expect(leaveLabelOn('2026-10-31', [goal], { races: ['2026-10-31'] })?.kind).toBe('trek');
  });
});

describe('a trek as a period', () => {
  it('makes a trek period with the data on it, and the other way round', () => {
    const p = trekToPeriod(draft({ name: '  Sneeuwhike ' }), 'trek-a');
    expect(p).toEqual({ id: 'trek-a', kind: 'trek', startDate: '2026-10-31', endDate: '2026-11-01', trek: { name: 'Sneeuwhike', terrain: 'snow', packKg: 9, tent: true, importance: 'goal' } });
    expect(isLeavePeriod(p)).toBe(true);
    expect(periodToTrekDraft(p)).toEqual(draft());
    expect(leaveDays([p]).get('2026-11-01')?.kind).toBe('trek');
    expect(trekFacts(p)).toBe('Sneeuw, 2 dagen, rugzak 9 kg, met tent');
  });
  it('checks what you fill in', () => {
    expect(validateTrekDraft(draft(), TODAY)).toBeUndefined();
    expect(validateTrekDraft(draft({ name: ' ' }), TODAY)).toMatch(/naam/);
    expect(validateTrekDraft(draft({ days: 0 }), TODAY)).toMatch(/minstens/);
    expect(validateTrekDraft(draft({ days: MAX_TREK_DAYS + 1 }), TODAY)).toMatch(/Langer/);
    expect(validateTrekDraft(draft({ startDate: '2026-09-17', days: 2 }), TODAY)).toMatch(/voorbij/);
    expect(validateTrekDraft(draft({ packKg: 80 }), TODAY)).toMatch(/kg/);
  });
});

describe('the next trek', () => {
  const a = trekToPeriod(draft({ startDate: '2026-12-06', name: 'Later' }), 'a');
  const b = trekToPeriod(draft({ startDate: '2026-10-31', name: 'Eerst' }), 'b');
  const plain: LeavePeriod = { id: 'c', kind: 'trek', startDate: '2026-10-09', endDate: '2026-10-10' };
  const after = trekToPeriod(draft({ startDate: '2027-08-18', name: 'Na de GR5' }), 'd');

  it('picks the earliest that is not past yet; a normal trek period does not count as trek', () => {
    const next = nextTrek([a, b, plain], TODAY, GOAL_DAY)!;
    expect(next.trek.name).toBe('Eerst');
    expect(next.daysUntil).toBe(24);
    expect(whenText(next)).toBe('over 24 dagen');
  });
  it('a trek after the day of the GR5 is not "eerder"; a running trek stays the next one', () => {
    expect(nextTrek([after], TODAY, GOAL_DAY)).toBeUndefined();
    expect(nextTrek([], TODAY, GOAL_DAY)).toBeUndefined();
    const underway = nextTrek([b], '2026-11-01', GOAL_DAY)!;
    expect(underway.underway).toBe(true);
    expect(whenText(underway)).toBe('bezig');
    expect(nextTrek([b], '2026-11-02', GOAL_DAY)).toBeUndefined();
    expect(whenText({ daysUntil: 0, underway: false })).toBe('vandaag');
    expect(whenText({ daysUntil: 1, underway: false })).toBe('morgen');
  });
});

describe('the whole planning round with a trek', () => {
  const logs: SessionLog[] = [{ id: 'l1', plannedSessionId: sid('2026-10-05', 2), templateId: 'tpl_lower_a', type: 'strength', completedDate: '2026-10-07', completedAt: '2026-10-07T09:00:00.000Z', variant: 'full', durationMinutes: 60, source: 'manual' }];
  // The race block puts a real test on Monday, and you locked the long run of the Sunday before it. The tocht is on
  // Wednesday and Thursday, so the three days before it hold both.
  const settled = planPass(['2026-10-05', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'].flatMap(week), context([], { blocks: BLOCKS, logs })).sessions;
  const mine = settled.find((s) => s.scheduledDate === '2026-12-27')!.id;
  const test = settled.find((s) => s.templateId === 'tpl_test_run' && s.scheduledDate === '2026-12-28')!.id;
  const base: PlannedSession[] = settled.map((s) => (s.id === mine ? { ...s, lock: { by: 'user' as const, at: '2026-10-08T08:00:00.000Z' } } : s));
  const trek = trekToPeriod(draft({ startDate: '2026-12-30' }), 'trek-a');

  it('history, own fixed sessions and the test do not move, and a second round changes nothing', () => {
    const first = planPass(base, context([trek], { logs, blocks: BLOCKS }));
    const again = planPass(first.sessions, context([trek], { logs, blocks: BLOCKS }));
    expect(again.repairs).toEqual([]);
    expect(again.sessions).toEqual(first.sessions);

    const same = (list: PlannedSession[], ids: string[]) => ids.map((i) => list.find((s) => s.id === i));
    // The logged one, the past week, the one you locked and the test.
    const past = base.filter((s) => s.scheduledDate < TODAY).map((s) => s.id);
    expect(same(first.sessions, [...past, sid('2026-10-05', 2), mine, test])).toEqual(same(base, [...past, sid('2026-10-05', 2), mine, test]));
    // Both days of the tocht have their walk. The days before are light: the planner puts nothing hard, long or heavy
    // for the legs there.
    expect(on(first.sessions, '2026-12-30')).toEqual(['tpl_mountain_hike']);
    expect(on(first.sessions, '2026-12-31')).toEqual(['tpl_mountain_hike']);
    for (const d of ['2026-12-27', '2026-12-28', '2026-12-29']) {
      const names = open(first.sessions).filter((s) => s.scheduledDate === d && s.id !== mine && s.id !== test).map((s) => s.templateId);
      expect(names.filter((t) => ['tpl_lower_a', 'tpl_lower_b', 'tpl_hill_intervals', 'tpl_long_run', 'tpl_intervals'].includes(t))).toEqual([]);
    }
  });

  it('the proposal leaves own sessions and the test as note, and Akkoord gives exactly what it shows', () => {
    let accepted = 0;
    const plan: LeavePlan = planLeaveChange({
      mode: 'add', period: trek, existing: [], sessions: base, logs, templates, today: TODAY,
      context: (periods) => context(periods, { logs, blocks: BLOCKS, newId: () => `draft-${accepted++}` }),
    });
    expect(plan.proposal.issue).toBe('Tocht Sneeuwhike, 30 tot 31 dec');
    expect(plan.proposal.changes.some((c) => c.plannedSessionId === mine || c.plannedSessionId === test)).toBe(false);
    expect(plan.notes.join(' ')).toMatch(/vastgezet/);
    expect(plan.proposal.changes.filter((c) => c.action === 'add').every((c) => c.leave?.periodId === 'trek-a')).toBe(true);
    const applied = applyPlanChangeItems(plan.proposal.changes, base, () => `acc-${accepted++}`, { by: 'proposal', proposalId: plan.proposal.id, at: '2026-10-08T08:00:00.000Z' });
    expect(applied.unsupported).toEqual([]);
    const next = planPass(applied.sessions, context(plan.periodsAfter, { logs, blocks: BLOCKS }));
    expect(next.repairs).toEqual([]);
  });

  it('changing a trek takes the old days along: no loose walk left behind, and deleting puts everything back', () => {
    let n = 0;
    const input = (mode: 'add' | 'remove', period: LeavePeriod, existing: LeavePeriod[], sessions: PlannedSession[], replaces?: LeavePeriod) =>
      planLeaveChange({ mode, period, replaces, existing, sessions, logs, templates, today: TODAY, context: (periods) => context(periods, { logs, blocks: BLOCKS, newId: () => `d-${n++}` }) });
    const accept = (p: LeavePlan, sessions: PlannedSession[]) =>
      applyPlanChangeItems(p.proposal.changes, sessions, () => `acc-${n++}`, { by: 'proposal', proposalId: p.proposal.id, at: '2026-10-08T08:00:00.000Z' }).sessions;

    const added = accept(input('add', trek, [], base), base);
    expect(on(added, '2026-12-30')).toEqual(['tpl_mountain_hike']);

    // One week later, one day longer, and now only training on the way.
    const moved = trekToPeriod(draft({ startDate: '2027-01-06', days: 3, importance: 'training' }), 'trek-a');
    const change = input('add', moved, [trek], added, trek);
    expect(change.proposal.issue).toContain('gewijzigd');
    const after = accept(change, added);
    expect(on(after, '2026-12-30')).not.toContain('tpl_mountain_hike');
    expect(on(after, '2026-12-31')).not.toContain('tpl_mountain_hike');
    for (const d of ['2027-01-06', '2027-01-07', '2027-01-08']) expect(on(after, d)).toEqual(['tpl_mountain_hike']);
    expect(planPass(after, context([moved], { logs, blocks: BLOCKS })).repairs).toEqual([]);
    // Logged and past rows stay the same.
    expect(after.filter((s) => s.scheduledDate < TODAY)).toEqual(base.filter((s) => s.scheduledDate < TODAY));
    expect(after.find((s) => s.id === mine)).toEqual(base.find((s) => s.id === mine));
    expect(after.find((s) => s.id === test)).toEqual(base.find((s) => s.id === test));

    // After removing it no walk of the tocht is left, and the week is as it was.
    const gone = accept(input('remove', moved, [moved], after), after);
    expect(open(gone).some((s) => s.leave?.role === 'placed' && s.leave.periodId === 'trek-a')).toBe(false);
    expect(open(gone).filter((s) => s.templateId === 'tpl_mountain_hike').length).toBe(0);
    expect(planPass(gone, context([], { logs, blocks: BLOCKS })).repairs).toEqual([]);
  });
});

describe('changing a trek several times', () => {
  const weeks = ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'];
  const start = planPass(weeks.flatMap(week), context([])).sessions;
  const t1 = trekToPeriod(draft({ startDate: '2026-11-01' }), 't1');
  // The same id: the same tocht, changed.
  const t2 = trekToPeriod(draft({ startDate: '2026-11-22' }), 't1');
  let n = 0;
  const plan = (mode: 'add' | 'remove', period: LeavePeriod, existing: LeavePeriod[], sessions: PlannedSession[], replaces?: LeavePeriod) =>
    planLeaveChange({ mode, period, replaces, existing, sessions, logs: [], templates, today: TODAY, context: (periods) => context(periods, { newId: () => `d-${n++}` }) });
  const accept = (p: LeavePlan, sessions: PlannedSession[]) =>
    applyPlanChangeItems(p.proposal.changes, sessions, () => `acc-${n++}`, { by: 'proposal', proposalId: p.proposal.id, at: '2026-10-08T08:00:00.000Z' }).sessions;
  const shape = (list: PlannedSession[]) => open(list).map((s) => `${s.scheduledDate} ${s.templateId}`).sort();
  const calm = (list: PlannedSession[], periods: LeavePeriod[]) => expect(planPass(list, context(periods)).repairs).toEqual([]);

  it('create, change, delete: the open planning is the starting planning again, without duplicates', () => {
    const s1 = accept(plan('add', t1, [], start), start);
    calm(s1, [t1]);
    const s2 = accept(plan('add', t2, [t1], s1, t1), s1);
    calm(s2, [t2]);
    const s3 = accept(plan('remove', t2, [t2], s2), s2);
    expect(shape(s3)).toEqual(shape(start));
    // Also the length: a leg day that the tocht made short is as long as before.
    expect(s3.filter((x) => x.status !== 'skipped').map((x) => x.plannedMinutes ?? 0).every((m) => m === 0 || m >= 70)).toBe(true);
    calm(s3, []);
  });

  it('create, change, change back, delete: then too exactly the starting planning', () => {
    const s1 = accept(plan('add', t1, [], start), start);
    const s2 = accept(plan('add', t2, [t1], s1, t1), s1);
    const s3 = accept(plan('add', t1, [t2], s2, t2), s2);
    expect(shape(s3)).toEqual(shape(s1));
    calm(s3, [t1]);
    const s4 = accept(plan('remove', t1, [t1], s3), s3);
    expect(shape(s4)).toEqual(shape(start));
    expect(new Set(shape(s4)).size).toBe(shape(s4).length);
    calm(s4, []);
  });

  it('what a trek made lapse returns on its own row, without mark, and with the right reason', () => {
    const s1 = accept(plan('add', t1, [], start), start);
    const dropped = s1.filter((s) => s.status === 'skipped' && s.leave?.periodId === 't1' && s.leave.role === 'dropped');
    expect(dropped.length).toBeGreaterThan(0);
    const change = plan('add', t2, [t1], s1, t1);
    const back = change.proposal.changes.filter((c) => c.action === 'add' && c.plannedSessionId);
    expect(back.length).toBeGreaterThan(0);
    for (const c of back) {
      expect(c.reason).toMatch(/^Terug naar .*, de tocht ligt nu anders\.$/);
      expect(c.reason).not.toMatch(/Vrije dag/);
    }
    const s2 = accept(change, s1);
    for (const d of dropped.filter((x) => back.some((c) => c.plannedSessionId === x.id))) {
      const row = s2.find((s) => s.id === d.id)!;
      expect(row.status).toBe('planned');
      expect(row.leave).toBeUndefined();
    }
    expect(s2.length).toBeLessThanOrEqual(s1.length + 6);
  });

  it('undo puts the old rows back as they were', () => {
    const s1 = accept(plan('add', t1, [], start), start);
    const change = plan('add', t2, [t1], s1, t1);
    const s2 = accept(change, s1);
    // The same undo as the app: the touched rows as they were (also a day of the tocht that went off the plan comes
    // back), and the added ones gone.
    const touched = new Set(change.proposal.changes.map((c) => c.plannedSessionId).filter(Boolean));
    const now = new Map(s2.map((s) => [s.id, s]));
    const undone = s1.map((o) => (touched.has(o.id) ? o : now.get(o.id)!));
    expect(undone).toEqual(s1);
  });
});

describe('the terrain of a trek chooses the walk', () => {
  const walks = (terrain: TrekDraft['terrain']) => {
    const period = trekToPeriod(draft({ terrain, startDate: '2026-10-31', days: 2 }), 'trek-t');
    const run = planPass(['2026-10-26', '2026-11-02'].flatMap(week), context([period]));
    return [on(run.sessions, '2026-10-31'), on(run.sessions, '2026-11-01'), run] as const;
  };
  it('flat a backpack walk, hills, mountains and snow the mountain hike', () => {
    expect(walks('flat_trail').slice(0, 2)).toEqual([['tpl_ruck_walk'], ['tpl_ruck_walk']]);
    expect(walks('uneven_trail').slice(0, 2)).toEqual([['tpl_mountain_hike'], ['tpl_mountain_hike']]);
    expect(walks('mountain').slice(0, 2)).toEqual([['tpl_mountain_hike'], ['tpl_mountain_hike']]);
    expect(walks('snow').slice(0, 2)).toEqual([['tpl_mountain_hike'], ['tpl_mountain_hike']]);
  });
  it('a second round changes nothing, not with a backpack walk either', () => {
    const [, , run] = walks('flat_trail');
    const period = trekToPeriod(draft({ terrain: 'flat_trail', startDate: '2026-10-31', days: 2 }), 'trek-t');
    expect(planPass(run.sessions, context([period])).repairs).toEqual([]);
  });
});

describe('a heavy leg day shortly after a trek', () => {
  // The tocht is on Saturday and Sunday. Benen A stands on the Tuesday, two days after: too close (72 hours
  // after a mountain hike). Wednesday has Boven A, and Friday to Sunday are taken.
  const monday = '2026-11-02';
  const plan7 = (['tpl_herstel', 'tpl_lower_a', 'tpl_upper_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run']).map((templateId, i): PlannedSession => ({ id: `w-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
  const trekWeekend = trekToPeriod(draft({ startDate: '2026-10-31', importance: 'training' }), 'trek-w');
  const legDay = 'w-1';
  const budget = (minutes: number) => Object.fromEntries(['wed'].map((d) => [d, { preferredMinutes: minutes, softFlexMinutes: 0 }])) as PlanPassContext['dailyTimeBudget'];

  it('strict and without a day that fits: it drops, with a concrete reason in the proposal', () => {
    const base = planPass(plan7, context([])).sessions;
    const change = planLeaveChange({ mode: 'add', period: trekWeekend, existing: [], sessions: base, logs: [], templates, today: TODAY, context: (p) => context(p, { trekRest: 'strict' }) });
    const item = change.proposal.changes.find((c) => c.plannedSessionId === legDay);
    expect(item?.action).toBe('remove');
    expect(item?.reason).toBe('Te dicht na je tocht: na een bergtocht zit er 72 uur tot de volgende beendag, en deze week is er geen dag voor.');
  });

  it('flexible (default): the short version stays 48 hours after the trek, with a sentence that explains it', () => {
    const base = planPass(plan7, context([])).sessions;
    const change = planLeaveChange({ mode: 'add', period: trekWeekend, existing: [], sessions: base, logs: [], templates, today: TODAY, context: (p) => context(p) });
    const item = change.proposal.changes.find((c) => c.plannedSessionId === legDay);
    expect(item).toMatchObject({ action: 'move', fromDate: '2026-11-03', toDate: '2026-11-03', plannedMinutes: 45, reason: 'Iets eerder dan gewenst na je tocht, daarom de korte versie.' });
    const applied = applyPlanChangeItems(change.proposal.changes, base, () => 'x', { by: 'proposal', proposalId: change.proposal.id, at: '2026-10-08T08:00:00.000Z' }).sessions;
    expect(applied.find((s) => s.id === legDay)).toMatchObject({ scheduledDate: '2026-11-03', plannedMinutes: 45 });
    expect(planPass(applied, context(change.periodsAfter)).repairs).toEqual([]);
  });

  it('flexible changes nothing for the full version or outside a trek', () => {
    // 24 hours after the tocht nothing is soft: the day goes, also with the soft setting.
    // Sunday 15 and Monday 16.
    const near = trekToPeriod(draft({ startDate: '2026-11-01', days: 2, importance: 'training' }), 'trek-n');
    const run = planPass(plan7, context([near]));
    // The leg day goes, because the day after a tocht stays light. It is not made short.
    expect(run.repairs.find((r) => r.sessionId === legDay)).toMatchObject({ removed: true, rule: 'LEAVE-LIGHT' });
    expect(run.sessions.find((s) => s.id === legDay)).toBeUndefined();
    // Without a tocht the same week is left alone.
    expect(planPass(plan7, context([])).repairs).toEqual([]);
  });

  it('if the short version fits on another day of the week, it goes there instead of lapsing', () => {
    // Wednesday holds 120 minutes; the other days have no limit but are taken. The full Benen A (75) does not fit
    // next to another training, the short one (45) does.
    const ctx = (periods: LeavePeriod[]) => context(periods, { dailyTimeBudget: budget(120) });
    const run = planPass(plan7, ctx([trekWeekend]));
    const repair = run.repairs.find((r) => r.sessionId === legDay);
    expect(repair).toMatchObject({ rule: 'LEG-SPACING', from: '2026-11-03', to: '2026-11-04', plannedMinutes: 45 });
    expect(repair?.removed).toBeUndefined();
    expect(run.sessions.some((s) => s.id === legDay)).toBe(true);
  });

  it('outside treks nothing changes: the same week without trek stays as it was', () => {
    const base = planPass(plan7, context([])).sessions;
    expect(base.map((s) => `${s.scheduledDate} ${s.templateId} ${s.plannedMinutes ?? ''}`)).toEqual(plan7.map((s) => `${s.scheduledDate} ${s.templateId} `));
  });
});

describe('old back-ups and the stored shape', () => {
  it('a back-up from before the treks (no trek on the period) imports as before', () => {
    const old = [{ id: 'p1', kind: 'trek', startDate: '2026-10-31', endDate: '2026-11-01', note: 'Weekend' }, { id: 'p2', kind: 'no_training', startDate: '2026-12-10', endDate: '2026-12-17' }];
    expect(migrateLeavePeriods(old)).toEqual({ periods: old, skipped: 0 });
    expect(migrateLeavePeriods(undefined)).toEqual({ periods: undefined, skipped: 0 });
  });
  it('a trek travels along and comes out the same', () => {
    const p = trekToPeriod(draft(), 'trek-a');
    expect(migrateLeavePeriods(JSON.parse(JSON.stringify([p])))).toEqual({ periods: [p], skipped: 0 });
  });
  it('the highest point travels along; a wrong or loose highest point drops out and the trek stays', () => {
    const p = trekToPeriod(draft({ terrain: 'mountain', highestM: 2512.4 }), 'trek-h');
    expect(p.trek?.highestM).toBe(2512);
    expect(migrateLeavePeriods(JSON.parse(JSON.stringify([p])))).toEqual({ periods: [p], skipped: 0 });
    const wrong = { ...p, trek: { ...p.trek!, highestM: 99999 } };
    expect(migrateLeavePeriods([wrong]).periods?.[0].trek).toEqual({ name: p.trek!.name, terrain: 'mountain', packKg: 9, tent: true, importance: 'goal' });
    expect(migrateLeavePeriods([wrong]).skipped).toBe(1);
    const flat = { ...p, trek: { ...p.trek!, terrain: 'flat_trail' } };
    expect(migrateLeavePeriods([flat]).periods?.[0].trek).not.toHaveProperty('highestM');
    expect(migrateLeavePeriods([flat]).skipped).toBe(1);
    expect(migrateLeavePeriods([{ ...p, trek: { ...p.trek!, highestM: 'hoog' } }]).skipped).toBe(1);
  });
  it('the highest point belongs to mountains and snow, within what Open-Meteo can calculate', () => {
    expect(validateTrekDraft(draft({ terrain: 'mountain', highestM: 2500 }), TODAY)).toBeUndefined();
    expect(validateTrekDraft(draft({ terrain: 'mountain', highestM: 9000 }), TODAY)).toMatch(/hoogste punt/);
    // On flat ground it does not count and is not stored.
    expect(validateTrekDraft(draft({ terrain: 'flat_trail', highestM: 9000 }), TODAY)).toBeUndefined();
    expect(trekToPeriod(draft({ terrain: 'flat_trail', highestM: 2500 }), 'x').trek).not.toHaveProperty('highestM');
    expect(periodToTrekDraft(trekToPeriod(draft({ terrain: 'snow', highestM: 1800 }), 'x'))?.highestM).toBe(1800);
    expect(trekFacts(trekToPeriod(draft({ terrain: 'snow', highestM: 1800 }), 'x'))).toContain('tot 1.800 m');
  });
  it('an own place for the mountain weather travels along, rounded; a broken or loose one drops out and the trek stays', () => {
    const place = { name: ' Bergdorp ', lat: 45.12345, lon: 6.98765 };
    const p = trekToPeriod(draft({ terrain: 'mountain', highestM: 2500, place }), 'trek-p');
    expect(p.trek?.place).toEqual({ name: 'Bergdorp', lat: 45.12, lon: 6.99 });
    expect(migrateLeavePeriods(JSON.parse(JSON.stringify([p])))).toEqual({ periods: [p], skipped: 0 });
    expect(periodToTrekDraft(p)?.place).toEqual({ name: 'Bergdorp', lat: 45.12, lon: 6.99 });
    // An old backup without a place stays as it was.
    const old = trekToPeriod(draft({ terrain: 'mountain', highestM: 2500 }), 'trek-o');
    expect(old.trek).not.toHaveProperty('place');
    expect(migrateLeavePeriods([old])).toEqual({ periods: [old], skipped: 0 });
    // Broken: the place falls away and is counted, the tocht and its highest point stay.
    const broken = { ...p, trek: { ...p.trek!, place: { name: 'x', lat: 'hoog', lon: 6 } } };
    const read = migrateLeavePeriods([broken]);
    expect(read.skipped).toBe(1);
    expect(read.periods?.[0].trek).not.toHaveProperty('place');
    expect(read.periods?.[0].trek?.highestM).toBe(2500);
    // Flat ground has no mountain weather, so no place either.
    expect(trekToPeriod(draft({ terrain: 'flat_trail', place }), 'x').trek).not.toHaveProperty('place');
    expect(parseTrekPlace({ name: 'x', lat: 91, lon: 0 })).toBeUndefined();
    expect(parseTrekPlace({ name: '  ', lat: 1, lon: 1 })).toBeUndefined();
    expect(parseTrekPlace(null)).toBeUndefined();
  });
  it('damaged trek data: the period stays, only the data lapses, and that is counted', () => {
    const bad = [{ id: 'p1', kind: 'trek', startDate: '2026-10-31', endDate: '2026-11-01', trek: { name: 'X', terrain: 'lava', tent: true, importance: 'goal' } }];
    expect(migrateLeavePeriods(bad)).toEqual({ periods: [{ id: 'p1', kind: 'trek', startDate: '2026-10-31', endDate: '2026-11-01' }], skipped: 1 });
  });
});
