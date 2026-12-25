import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { ForgeAddItem, PlannedSession, SessionLog } from '../../../models/training';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { painLoads, setLeftOutPain } from './leftOutPain';
import { heldBack, leftOutHoldsFor, leftOutMinutes, occupiedByForgeAdd, validForgeAdd } from '../../history/sessionMerge';
import { exerciseById } from '../../../data/exercises';
import { plannedThisWeek } from '../program/budgetShadow';
import { exerciseKey } from '../program/strengthHistory';
import { rampOn } from '../program/strengthRamp';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { TopUpContext } from './forgeShortfall';
import { forgeSlotsFor } from './forgeSlots';
import { comesBackIn } from './leftOutFacts';
import { forgeShown } from './forgeShown';
import { withStrengthStart } from '../../planning/strengthStart';
import { tightLegDaysOf } from './leftOutLegs';
import { setPlanningRegisters } from '../../../state/planningSync';
import type { AppSettings } from '../../../storage/settings/databaseSettings';
import { planLeftOut, withLeftOutItem, withoutLeftOutItem, type LeftOutInput, type LeftOutPlan, type LeftOutResult } from './leftOutExercise';

// Upper body A was done on Tuesday with one exercise left out; legs A is on Wednesday, upper body B on Friday.
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-11-02';
const d = (n: number) => addDays(MON, n);
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over,
});
const BENCH = 'ex1';
const LAT = 'ex4';
const RAISE = 'ex5';
const ALL = ['ex1', 'ex2', 'ex3', 'ex4', 'ex5', 'ex6', 'ex7'];

const logOf = (s: PlannedSession, without: readonly string[], date = s.scheduledDate): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual',
  strengthData: byId.get(s.templateId)!.exercises!.filter((e) => !without.includes(e.id)).map((e) => ({ exerciseId: e.id, exerciseName: e.exerciseName, sets: Array.from({ length: e.sets }, () => ({ reps: 8, weightKg: 20, rir: 2 })) })),
} as SessionLog);

const ua = ps('ua', 'tpl_upper_a', d(1));
const legs = ps('la', 'tpl_lower_a', d(2));
const ub = ps('ub', 'tpl_upper_b', d(4));
const setup = (slots: string[], o: { input?: Partial<LeftOutInput>; ctx?: Partial<TopUpContext>; sessions?: PlannedSession[] } = {}) => {
  const input: LeftOutInput = { source: ua, logId: 'l-ua', slots, painSpots: [], earlier: new Set(), ...o.input };
  const ctx: TopUpContext = { sessions: o.sessions ?? [ua, legs, ub], templates, logs: [logOf(ua, slots)], settings: {}, program: null, today: d(1), ...o.ctx };
  return { input, ctx, out: planLeftOut(input, ctx) };
};
const planOf = (r: LeftOutResult | undefined): LeftOutPlan => {
  if (r?.kind !== 'back') throw new Error(`expected back, got ${r?.kind}`);
  return r.plan;
};
const shownWith = (host: PlannedSession, ctx: TopUpContext) => forgeShown({
  template: byId.get(host.templateId)!, date: host.scheduledDate, program: null, settings: ctx.settings, logs: [...ctx.logs], row: host,
  week: { plannedSessionId: host.id, planned: ctx.sessions, templates, today: ctx.today },
}).capped.slots;

afterEach(() => vi.useRealTimers());

describe('which training and how many sets', () => {
  it('the bench press of Tuesday comes back on Friday with 3 sets: the chest then stands at its 10 of that training', () => {
    const { out } = setup([BENCH]);
    const plan = planOf(out[0]);
    expect(plan.host.id).toBe('ub');
    expect(plan.sets).toBe(3);
    expect(plan.item).toEqual({ slot: BENCH, templateId: 'tpl_upper_a', sets: 3, fromId: 'l-ua', minutes: plan.minutes });
    expect(plan.minutes).toBeGreaterThan(0);
  });

  it('Forge shows it with its own reps, behind the main lifts and before the rest', () => {
    const { out, ctx } = setup([BENCH]);
    const plan = planOf(out[0]);
    const slots = shownWith(withLeftOutItem(plan.host, plan.item, { id: 'c', at: 'now' }), ctx);
    const i = slots.findIndex((s) => s.id === `inhaal:${BENCH}`);
    expect(slots[i]).toMatchObject({ exerciseName: 'Barbell Bench Press', reps: '6-8', sets: 3, priority: 'core' });
    expect(slots.slice(0, i).every((s) => s.priority === 'core')).toBe(true);
    expect(slots.slice(i + 1).some((s) => s.priority === 'core')).toBe(false);
  });

  it('only when no training with the same muscles fits, another one gets it', () => {
    expect(planOf(setup([BENCH], { sessions: [ua, legs] }).out[0]).host.id).toBe('la');
  });

  it('an exercise that is already in the later training gets sets there, no second card', () => {
    const { out, ctx } = setup([RAISE]);
    const plan = planOf(out[0]);
    expect(plan.item).toEqual({ slot: 'ex18', plus: plan.sets, fromId: 'l-ua', minutes: plan.minutes });
    const slots = shownWith(withLeftOutItem(plan.host, plan.item, { id: 'c', at: 'now' }), ctx);
    expect(slots.filter((s) => s.exerciseName === 'Standing Dumbbell Lateral Raise')).toHaveLength(1);
  });

  it('the week reaches its goal without it: nothing by itself, but it can still be asked for', () => {
    const { out } = setup([LAT]);
    expect(out[0]).toMatchObject({ kind: 'enough', aim: 10 });
    expect(out[0].kind === 'enough' && out[0].plan?.host.id).toBe('ub');
  });

  it('a training broken off gives back at most two, the main lifts first, and within the 20 percent together', () => {
    const { out } = setup(ALL);
    const back = out.filter((r) => r.kind === 'back');
    expect(back.length).toBeGreaterThan(0);
    expect(back.length).toBeLessThanOrEqual(2);
    expect(back[0].slot).toBe(BENCH);
    // 20 percent of the 23 sets of Friday and of the 22 of Wednesday.
    for (const id of ['la', 'ub']) expect(back.filter((r) => planOf(r).host.id === id).reduce((n, r) => n + planOf(r).sets, 0)).toBeLessThanOrEqual(4);
  });

  it('with the aim Kracht only main lifts count', () => {
    const strengthModel = { ...resolveStrengthSettings(undefined), strengthAim: 'kracht' as const };
    expect(setup([RAISE], { ctx: { settings: { strengthModel } } }).out).toEqual([]);
  });

  it('the extra sets follow the setting, and one loose set is not worth it', () => {
    const strengthModel = { ...resolveStrengthSettings(undefined), topUpExtra: 10 as const };
    expect(planOf(setup([BENCH], { ctx: { settings: { strengthModel } } }).out[0]).sets).toBe(2);
  });

  it('a time limit that would cut anything gives no room', () => {
    expect(setup([BENCH], { ctx: { settings: { forgeCapStrength: 45, forgeCapLegs: 45 } } }).out[0].kind).toBe('no_room');
    const wide = planOf(setup([BENCH], { ctx: { settings: { forgeCapStrength: 90, forgeCapLegs: 90 } } }).out[0]);
    expect(wide.minutes).toBeLessThanOrEqual(15);
    // Your own estimate already fills the limit, also when the template does not.
    const own = { forgeCapStrength: 90 as const, forgeCapLegs: 90 as const, sessionDurationEstimates: { tpl_upper_b: 90 } };
    expect(setup([BENCH], { ctx: { settings: own }, sessions: [ua, ub] }).out[0].kind).toBe('no_room');
    // So does the length learned from logs without sets.
    const long = ['a', 'b', 'c'].map((id, i) => ({ ...logOf(ps(id, 'tpl_upper_b', d(-7 * (i + 1))), []), strengthData: undefined, durationMinutes: 85 }) as SessionLog);
    const learned = setup([BENCH], { ctx: { settings: { forgeCapStrength: 90, forgeCapLegs: 90 }, logs: [logOf(ua, [BENCH]), ...long] }, sessions: [ua, ub] }).out[0];
    expect(learned.kind === 'back' ? 85 + learned.plan.minutes : 0).toBeLessThanOrEqual(90);
    expect(setup([BENCH], { sessions: [ua, { ...ub, plannedMinutes: 40 }] }).out[0].kind).toBe('no_room');
  });
});

describe('never', () => {
  it('with pain on a spot the exercise loads', () => {
    expect(setup([BENCH], { input: { painSpots: ['Schouder links'] } }).out[0].kind).toBe('pain');
    expect(setup([BENCH], { input: { painSpots: ['Knie rechts'] } }).out[0].kind).toBe('back');
  });

  it('with pain on a spot the app does not know the muscles of', () => {
    expect(setup([BENCH], { input: { painSpots: ['Ergens anders'] } }).out[0].kind).toBe('pain');
    expect(painLoads(exerciseById('bench-press')!, 'Elleboog')).toBe(true);
  });

  it('stricter than the hint in Forge: also a joint that only helps along', () => {
    const loads = (id: string, spot: string) => painLoads(exerciseById(id)!, spot);
    for (const id of ['bench-press', 'push-up', 'overhead-press']) expect(loads(id, 'Pols links'), id).toBe(true);
    for (const id of ['back-squat', 'barbell-row']) expect(loads(id, 'Onderrug'), id).toBe(true);
    for (const id of ['back-squat', 'romanian-deadlift', 'walking-lunge', 'standing-calf-raise']) expect(loads(id, 'Pols'), id).toBe(true);
    expect(loads('leg-extension', 'Pols')).toBe(false);
    expect(loads('bench-press', 'Enkel')).toBe(false);
  });

  it('while a new block builds up its volume', () => {
    const building = { strengthModel: { forgePlan: { s: { ramp: { from: d(-7), start: { chest: 4 }, full: { chest: 14 }, at: `${d(-7)}T10:00:00.000Z` } } } } };
    expect(rampOn({ program: undefined, model: building.strengthModel as never, strategyId: 's', logs: [], date: d(4) })).toBeDefined();
    expect(setup([BENCH], { ctx: { settings: building as never, slimOf: () => ({ strategyId: 's' }) } }).out).toEqual([]);
  });

  it('a second time in the same week', () => {
    const earlier = new Set([exerciseKey(BENCH, 'Barbell Bench Press').key]);
    expect(setup([BENCH], { input: { earlier } }).out[0].kind).toBe('not_again');
  });

  it('a day after or before the same muscle works', () => {
    const near = [ua, ps('ub', 'tpl_upper_b', d(2))];
    expect(setup([RAISE], { sessions: near }).out[0].kind).toBe('no_room');
    const twice = [ua, ps('ub', 'tpl_upper_b', d(4)), ps('uc', 'tpl_upper_a', d(5))];
    expect(setup([BENCH], { sessions: twice }).out[0].kind).not.toBe('back');
  });

  it('across the week, in a training that is past, skipped, done, open in Forge or already gets something', () => {
    const no = (host: PlannedSession, ctx: Partial<TopUpContext> = {}) => expect(setup([BENCH], { sessions: [ua, host], ctx }).out[0].kind).toBe('no_room');
    no(ps('ub', 'tpl_upper_b', d(8)));
    no({ ...ub, status: 'skipped' });
    no(ub, { openDraft: 'ub' });
    no({ ...ub, forgeAdd: { kind: 'topup', proposalId: 'p', at: 'x', from: ['z'], add: [{ slot: 'ex18', plus: 1 }] } });
    no(ps('ub', 'tpl_upper_b', d(3)), { today: d(4) });
  });

  it('as another exercise, when this log moves the light start with strength a step on', () => {
    const light = (n: number) => {
      const before = Array.from({ length: n }, (_, i) => logOf(ps(`v${i}`, 'tpl_upper_a', d(-7 * (i + 1))), []));
      const logs = [{ ...logOf(ua, [BENCH]), leftOut: [{ slot: BENCH, name: 'Machine Chest Press' }] } as SessionLog, ...before];
      const now = withStrengthStart(templates, { from: d(-60) }, logs);
      const { out } = setup([BENCH], { ctx: { logs, templates: now }, sessions: [ua, ub] });
      return { name: now.find((t) => t.id === 'tpl_upper_a')?.exercises?.[0].exerciseName, out: out.map((r) => r.name) };
    };
    const [same, next] = [light(1), light(3)];
    expect(same.out).toEqual([same.name]);
    expect(next.name).toMatch(/Dumbbell/);
    expect(next.out).toEqual([]);
  });

  it('in a break you reported', () => {
    const pause = { leave: [{ id: 'v', kind: 'no_training' as const, startDate: d(3), endDate: d(5) }], templates: byId };
    expect(setup([BENCH], { sessions: [ua, ub], input: { pause } }).out[0].kind).toBe('no_room');
  });

  it('heavy leg sets close to a long run or a race', () => {
    const lower = ps('la', 'tpl_lower_a', d(0));
    const lowerB = ps('lb', 'tpl_lower_b', d(3));
    const run = (extra: PlannedSession[]) => setup(['ex9', 'ex10'], { input: { source: lower, logId: 'l-la' }, sessions: [lower, lowerB, ...extra], ctx: { today: d(0), logs: [logOf(lower, ['ex9', 'ex10'])] } }).out[0];
    expect(run([]).kind).toBe('back');
    expect(run([ps('hi', 'tpl_hill_intervals', d(4))]).kind).toBe('no_room');
    expect(run([ps('ra', 'tpl_race', d(6))]).kind).toBe('no_room');
    // A skipped run neither holds it back nor hides the next one.
    const skipped = ps('hs', 'tpl_hill_intervals', d(5), { status: 'skipped' });
    expect(run([skipped]).kind).toBe('back');
    expect(run([skipped, ps('hi', 'tpl_hill_intervals', d(4))]).kind).toBe('no_room');
  });
});

describe('the stored row', () => {
  const add = (h: PlannedSession, slot: string, fromId: string) => withLeftOutItem(h, { slot, templateId: 'tpl_upper_a', sets: 2, fromId }, { id: 'c', at: 'now' });

  it('is valid, and Ongedaan maken takes only its own exercise away', () => {
    const two = add(add(ub, BENCH, 'l-ua'), LAT, 'ux');
    expect(validForgeAdd(two.forgeAdd)).toBe(true);
    const one = withoutLeftOutItem(two, { slot: BENCH, fromId: 'l-ua' });
    expect(one.forgeAdd).toMatchObject({ from: ['ux'], add: [{ slot: LAT }] });
    expect(withoutLeftOutItem(one, { slot: LAT, fromId: 'ux' })).toEqual(ub);
    expect(withoutLeftOutItem(ub, { slot: LAT, fromId: 'ux' })).toBe(ub);
  });

  it('a damaged one is refused: without the training it comes from', () => {
    expect(validForgeAdd({ kind: 'catchup', proposalId: 'p', at: 'x', from: ['ua'], add: [{ slot: BENCH, templateId: 'tpl_upper_a', sets: 3 }] })).toBe(false);
    expect(validForgeAdd({ kind: 'catchup', proposalId: 'p', at: 'x', from: ['ua'], add: [{ slot: BENCH, templateId: 'tpl_upper_a', sets: 3, fromId: 'other' }] })).toBe(false);
  });

  it('Week per spier and Forge count it the same', () => {
    const { ctx } = setup([BENCH]);
    const chest = (h: PlannedSession) => plannedThisWeek({ planned: [ua, h], templates, model: {}, date: d(1), today: d(1), logs: ctx.logs }).chest;
    expect(chest(add(ub, BENCH, 'l-ua')) - chest(ub)).toBe(2);
  });

  it('waits while you have pain there, reported after it was put on, and is back once that is over', () => {
    const { ctx } = setup([BENCH]);
    const logs = ctx.logs.map((l) => (l.id === 'l-ua' ? { ...l, leftOut: [{ slot: BENCH, name: 'Barbell Bench Press' }] } : l));
    const host = add(ub, BENCH, 'l-ua');
    const has = () => shownWith(host, { ...ctx, logs, sessions: [ua, legs, host] }).some((s) => s.id === `inhaal:${BENCH}`);
    const pain = (bodyPart: string) => setLeftOutPain([{ id: 'n', date: d(2), bodyPart, severity: 'ernstig' }], d(2));
    expect(has()).toBe(true);
    pain('Schouder links');
    expect(has()).toBe(false);
    pain('Enkel');
    expect(has()).toBe(true);
    setLeftOutPain([], d(2));
  });

  it('leg sets wait on a day too close to a hard run, also when the planning moved the training there', () => {
    vi.useFakeTimers({ now: new Date(`${d(1)}T12:00:00`) });
    const lower = ps('la', 'tpl_lower_a', d(0));
    const squat = { slot: 'ex8', name: 'Barbell Back Squat' };
    const log = { ...logOf(lower, []), leftOut: [squat] } as SessionLog;
    const on = (date: string, over: Partial<PlannedSession> = {}) => withLeftOutItem(ps('ub', 'tpl_upper_b', date, over), { slot: squat.slot, templateId: 'tpl_lower_a', sets: 4, fromId: log.id, minutes: 10 }, { id: 'c', at: 'now' });
    const hill = (over: Partial<PlannedSession> = {}) => ps('hi', 'tpl_hill_intervals', d(5), over);
    const holds = (host: PlannedSession, run: PlannedSession, logs = [log]) => {
      const sessions = [lower, host, run];
      setPlanningRegisters(null, templates, sessions, logs, {} as AppSettings, [], []);
      return { holds: leftOutHoldsFor(sessions, logs)({ slot: squat.slot, fromId: log.id }, host.scheduledDate), why: heldBack(host, sessions, logs).map((h) => h.why), minutes: leftOutMinutes(sessions, logs).length };
    };
    expect(holds(on(d(2)), hill())).toEqual({ holds: true, why: [], minutes: 1 });
    expect(holds(on(d(4)), hill())).toEqual({ holds: false, why: ['legs'], minutes: 0 });
    expect(holds(on(d(4)), hill({ status: 'skipped' })).holds).toBe(true);
    // What you did stays done.
    expect(holds(on(d(4)), hill(), [log, logOf(on(d(4)), [])]).holds).toBe(true);
    holds(ps('ub', 'tpl_upper_b', d(4)), hill());
    expect(tightLegDaysOf([on(d(4)), hill()], templates, [log])).toEqual(new Set([d(4)]));
  });

  it('lapses when your Akkoord on heavier puts another exercise in its place', () => {
    vi.useFakeTimers({ now: new Date(`${d(1)}T12:00:00`) });
    const shows = (source: string, hostId: string, fact: { slot: string; name: string }, item: ForgeAddItem) => (heavier?: string) => {
      const from = ps('src', source, d(0));
      const logs = [{ ...logOf(from, []), leftOut: [fact] } as SessionLog];
      const host = withLeftOutItem(ps('h', hostId, d(3)), { ...item, fromId: logs[0].id, minutes: 6 } as ForgeAddItem, { id: 'c', at: 'now' });
      const now = withStrengthStart(templates, { from: d(-60), ...(heavier ? { heavier } : {}) }, logs);
      const sessions = [from, host];
      setPlanningRegisters(null, now, sessions, logs, {} as AppSettings, [], []);
      const slots = (row?: PlannedSession) => forgeSlotsFor(now.find((t) => t.id === hostId)!, undefined, d(3), { row, templateOf: (id) => now.find((t) => t.id === id), leftOutHolds: leftOutHoldsFor(sessions, logs) }).map((s) => `${s.id} ${s.sets}`);
      return { changed: slots(host).join() !== slots().join(), minutes: leftOutMinutes(sessions, logs).length, rows: comesBackIn(host, { sessions, logs, templates: now, model: undefined }).length };
    };
    const legPress = shows('tpl_lower_b', 'tpl_lower_a', { slot: 'ex21', name: 'Leg Press' }, { slot: 'ex8', plus: 2 });
    const bridge = shows('tpl_lower_a', 'tpl_upper_a', { slot: 'ex9', name: 'Glute Bridge' }, { slot: 'ex9', templateId: 'tpl_lower_a', sets: 2 });
    for (const run of [legPress, bridge]) {
      expect(run()).toEqual({ changed: true, minutes: 1, rows: 1 });
      expect(run(d(1))).toEqual({ changed: false, minutes: 0, rows: 0 });
    }
  });

  it('locks nothing, and one that lapsed keeps no other addition out', () => {
    const { ctx } = setup([BENCH]);
    const host = add(ub, BENCH, 'l-ua');
    expect(host.lock).toBeUndefined();
    expect(occupiedByForgeAdd(host, [ua, host], ctx.logs)).toBe(true);
    expect(occupiedByForgeAdd(host, [ua, host], [])).toBe(false);
    expect(occupiedByForgeAdd(ub, [ua, ub], ctx.logs)).toBe(false);
  });

  it('lapses when the finished training loses its log, or the receiver leaves the week', () => {
    const { ctx } = setup([BENCH]);
    const host = add(ub, BENCH, 'l-ua');
    const has = (h: PlannedSession, logs = ctx.logs) => shownWith(h, { ...ctx, logs, sessions: [ua, legs, h] }).some((s) => s.id === `inhaal:${BENCH}`);
    expect(has(host)).toBe(true);
    expect(has(host, [])).toBe(false);
    expect(has({ ...host, scheduledDate: d(8) })).toBe(false);
    expect(leftOutHoldsFor([ua], ctx.logs)({ slot: BENCH, fromId: 'gone' }, d(4))).toBe(false);
  });
});
