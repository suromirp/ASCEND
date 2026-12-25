import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { bestTopUp, lossOf, planTopUp, setsBack, topUpForgeAdd, type TopUpContext, type TopUpPlan } from './forgeShortfall';
import { forgeSlotsFor } from './forgeSlots';
import { planMerge, type MergeContext } from '../../history/mergeSessions';
import { prescribedSets, setsOf } from '../program/prescribedSets';
import { topUpSetsOf, validForgeAdd, caughtUpFromIds, topUpLapsedFor, toppedUpIds } from '../../history/sessionMerge';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../program/strengthSettings/strengthSettingsShape';
import { topUpAdvice, topUpItems, topUpNoteFor, topUpText } from '../program/topUpProposal';
import { sessionValue } from '../muscles/muscleBudget';
import { catchUpEligibility, catchUpPause, qualifiesForCatchUp } from '../../week/catchUp';
import { reentryCatchUp } from '../../body/reentry';

// Today is Wednesday. Upper body A of Monday was missed; legs A is on Thursday and
// upper body B on Friday.
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-11-09';
const d = (n: number) => addDays(MON, n);
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over,
});
const log = (s: PlannedSession, over: Partial<SessionLog> = {}): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', ...over,
} as SessionLog);

const missed = ps('ua', 'tpl_upper_a', d(0));
const legs = ps('la', 'tpl_lower_a', d(3));
const upperB = ps('ub', 'tpl_upper_b', d(4));
const ctx = (over: Partial<TopUpContext> = {}, model?: StrengthSettings): TopUpContext => ({
  sessions: [missed, legs, upperB], templates, logs: [], settings: { strengthModel: model }, program: null, today: d(2), ...over,
});

describe('back per muscle', () => {
  it('the worked example: loss 5, goal 10, week 1: below the core 3 in full, above it 2 for half: 4', () => {
    expect(setsBack({ loss: 5, aim: 10, week: 1, share: 0.5 })).toBe(4);
    expect(setsBack({ loss: 5, aim: 10, week: 1, share: 0 })).toBe(3);
    expect(setsBack({ loss: 5, aim: 10, week: 1, share: 1 })).toBe(5);
  });

  it('only what was lost this week, never more than up to the goal', () => {
    expect(setsBack({ loss: 2, aim: 10, week: 0, share: 1 })).toBe(2);
    expect(setsBack({ loss: 6, aim: 10, week: 9, share: 1 })).toBe(1);
    // Covered by half sets of other exercises: the week is already at the target.
    expect(setsBack({ loss: 6, aim: 10, week: 10, share: 1 })).toBe(0);
  });

  it('above the core rounded down: 1 set above it for half is nothing', () => {
    expect(setsBack({ loss: 3, aim: 10, week: 6, share: 0.5 })).toBe(1);
    expect(setsBack({ loss: 1, aim: 10, week: 6, share: 0.5 })).toBe(0);
  });

  it('a goal below the core: the core is then the goal', () => {
    expect(setsBack({ loss: 4, aim: 2, week: 0, share: 0 })).toBe(2);
  });
});

describe('the proposal', () => {
  const plan = bestTopUp(missed, ctx()) as TopUpPlan;

  it('tops up in Bovenlichaam B on Friday: Benen A is the day before Friday, so the upper body does not have 48 hours there', () => {
    expect(plan).toBeDefined();
    expect(plan.host.id).toBe('ub');
    expect(planTopUp(missed, legs, ctx())).toBe('geen_tekort');
  });

  it('at most 20 percent extra sets, and per muscle never above 10 in that training', () => {
    expect(plan.sets.before).toBe(23);
    expect(plan.sets.after - plan.sets.before).toBeGreaterThan(0);
    // 20 percent of 23 is 4.6, rounded down, so at most 4.
    expect(plan.sets.after - plan.sets.before).toBeLessThanOrEqual(4);
    const slots = forgeSlotsFor(byId.get('tpl_upper_b')!, undefined, upperB.scheduledDate, { row: { forgeAdd: topUpForgeAdd(plan, 'p', 'nu') } });
    expect(setsOf(slots)).toBe(plan.sets.after);
    const value = sessionValue(slots);
    expect(Object.values(value).every((v) => v <= 10 + 1e-9)).toBe(true);
  });

  it('removes no sets anywhere and never puts a set on the core', () => {
    const own = forgeSlotsFor(byId.get('tpl_upper_b')!, undefined, upperB.scheduledDate);
    const slots = forgeSlotsFor(byId.get('tpl_upper_b')!, undefined, upperB.scheduledDate, { row: { forgeAdd: topUpForgeAdd(plan, 'p', 'nu') } });
    for (const s of own) {
      const after = slots.find((x) => x.id === s.id)!;
      expect(prescribedSets(after)).toBeGreaterThanOrEqual(prescribedSets(s));
      if (s.priority === 'core') expect(prescribedSets(after)).toBe(prescribedSets(s));
    }
  });

  it('only muscles the missed training gave', () => {
    const loss = lossOf(missed, ctx());
    expect(plan.muscles.length).toBeGreaterThan(0);
    expect(plan.muscles.every((m) => loss[m.muscle] > 0)).toBe(true);
  });

  it('a valid forgeAdd of kind topup, with the missed row as source', () => {
    const add = topUpForgeAdd(plan, 'p1', '2026-11-11T10:00:00.000Z');
    expect(validForgeAdd(add)).toBe(true);
    expect(add.from).toEqual(['ua']);
    expect(topUpSetsOf(add)).toBe(plan.sets.after - plan.sets.before);
  });

  it('48 hours per muscle: another upper body on Saturday keeps the shoulders away from Friday', () => {
    const sat = ps('ua2', 'tpl_upper_a', d(5));
    const p = bestTopUp(missed, ctx({ sessions: [missed, legs, upperB, sat] }));
    expect(plan.muscles.some((m) => m.muscle === 'side_delts')).toBe(true);
    expect(p?.muscles.some((m) => m.muscle === 'side_delts') ?? false).toBe(false);
  });

  it('a higher limit gives more back, Niets boven de kern less', () => {
    const more = bestTopUp(missed, ctx({}, { topUpExtra: 30, topUpAbove: 'alles' }));
    const less = bestTopUp(missed, ctx({}, { topUpAbove: 'niets' }));
    expect(more!.sets.after).toBeGreaterThanOrEqual(plan.sets.after);
    expect(less?.sets.after ?? 23).toBeLessThanOrEqual(plan.sets.after);
  });
});

describe('when not', () => {
  it('setting off: nothing', () => {
    expect(bestTopUp(missed, ctx({}, { topUpMissed: false }))).toBeUndefined();
  });

  it('strength goal Kracht: no extra sets', () => {
    expect(bestTopUp(missed, ctx({}, { strengthAim: 'kracht' }))).toBeUndefined();
    expect(planTopUp(missed, upperB, ctx({}, { strengthAim: 'kracht' }))).toBe('kracht');
  });

  it('never across the week boundary: a training of last week tops up nothing in this week', () => {
    const last = ps('old', 'tpl_upper_a', d(-3));
    expect(bestTopUp(last, ctx({ sessions: [last, legs, upperB] }))).toBeUndefined();
    expect(planTopUp(last, upperB, ctx({ sessions: [last, legs, upperB] }))).toBe('andere_week');
  });

  it('a receiver that already got something, is done or is running now: not', () => {
    expect(planTopUp(missed, upperB, ctx({ logs: [log(upperB)] }))).toBe('niet_open');
    expect(planTopUp(missed, upperB, ctx({ openDraft: 'ub' }))).toBe('niet_open');
  });

  it('once: already topped up gives nothing more, and merging then refuses too', () => {
    const plan = bestTopUp(missed, ctx())!;
    const host = { ...upperB, forgeAdd: topUpForgeAdd(plan, 'p1', 'nu') };
    expect(bestTopUp(missed, ctx({ sessions: [missed, legs, host] }))).toBeUndefined();
    const mctx: MergeContext = { sessions: [missed, legs, host], templates, logs: [], model: undefined, timeCap: { strength: 0, legs: 0 }, today: d(2) };
    expect(planMerge(missed, legs, mctx)).toBe('al_bijgevuld');
  });
});

describe('lapses by itself', () => {
  const plan = bestTopUp(missed, ctx())!;
  const forgeAdd = topUpForgeAdd(plan, 'p1', 'nu');
  const t = byId.get('tpl_upper_b')!;
  it('when the missed training gets a log after all, then the normal list', () => {
    const own = forgeSlotsFor(t, undefined, upperB.scheduledDate);
    expect(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate, { row: { forgeAdd }, topUpLapsed: (id) => id === 'ua' }))).toBe(setsOf(own));
    expect(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate, { row: { forgeAdd }, topUpLapsed: (id) => id === 'ua' }))).toBe(setsOf(own));
    expect(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate, { row: { forgeAdd }, topUpLapsed: () => false }))).toBe(plan.sets.after);
  });

  it('the line in Week only while it applies', () => {
    const host = { ...upperB, forgeAdd };
    expect(topUpNoteFor(host, () => false)).toBe(`+${plan.sets.after - plan.sets.before} sets bijgevuld`);
    expect(topUpNoteFor(host, topUpLapsedFor([missed, host], new Set(['ua']), d(2)))).toBeUndefined();
  });
});

describe('text and writing', () => {
  const plan = bestTopUp(missed, ctx())!;
  it('the fact first, without dash characters', () => {
    const t = topUpText(plan);
    expect(t.title).toBe('Sets bijvullen');
    expect(t.line.startsWith('Je bovenlichaam A is gemist. In bovenlichaam B van ')).toBe(true);
    for (const s of Object.values(t)) expect(s).not.toMatch(/[–—]/);
  });

  it('one row, keep, with forgeAdd of this proposal; the advice carries the proposal', () => {
    const items = topUpItems(plan, 'p9', 'nu');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ plannedSessionId: 'ub', action: 'keep' });
    expect(items[0].forgeAdd?.proposalId).toBe('p9');
    const a = topUpAdvice(plan);
    expect(a.proposal?.trigger).toBe('sets_topped_up');
    expect(a.proposal?.changes[0].forgeAdd?.proposalId).toBe(a.proposal?.id);
  });
});

describe('instellingen', () => {
  it('the advice: on, 20 percent, half; broken values fall back', () => {
    const s = resolveStrengthSettings(undefined);
    expect([s.topUpMissed, s.topUpExtra, s.topUpAbove]).toEqual([true, 20, 'helft']);
    const bad = resolveStrengthSettings({ topUpExtra: 25 as never, topUpAbove: 'veel' as never });
    expect([bad.topUpExtra, bad.topUpAbove]).toEqual([20, 'helft']);
  });
});

describe('not twice', () => {
  const plan = bestTopUp(missed, ctx())!;
  const host = { ...upperB, forgeAdd: topUpForgeAdd(plan, 'p1', 'nu') };
  const sessions = [missed, legs, host];
  const t = byId.get('tpl_upper_a')!;

  it('topped up: catching up refuses, in the sheet and through a proposal', () => {
    const toppedUp = toppedUpIds(sessions, new Set(), d(2));
    expect([...toppedUp]).toEqual(['ua']);
    expect(catchUpEligibility(missed, t, { logged: false, today: d(2), caughtUp: false, pause: { toppedUp } })).toEqual({ ok: false, reason: 'topup' });
    const pause = catchUpPause({ leave: undefined, illness: undefined, sessions, templates: byId, programStart: undefined, merge: { loggedIds: new Set(), today: d(2) } });
    expect(qualifiesForCatchUp(missed, t, { sessionId: 'ua', fromDate: d(0), toDate: d(5) } as never, { logged: false, today: d(2), caughtUp: false, pause })).toBe(false);
    // Without topping up it is allowed, so the week counts the missed training at most once.
    const plain = catchUpPause({ leave: undefined, illness: undefined, sessions: [missed, legs, upperB], templates: byId, programStart: undefined, merge: { loggedIds: new Set(), today: d(2) } });
    expect(qualifiesForCatchUp(missed, t, { sessionId: 'ua', fromDate: d(0), toDate: d(5) } as never, { logged: false, today: d(2), caughtUp: false, pause: plain })).toBe(true);
  });

  it('when the top-up lapses (receiver skipped or past without a log), catching up is allowed again', () => {
    expect(toppedUpIds([missed, legs, { ...host, status: 'skipped' }], new Set(), d(2)).size).toBe(0);
    expect(toppedUpIds(sessions, new Set(), d(5)).size).toBe(0);
    expect(toppedUpIds(sessions, new Set(['ub']), d(5)).has('ua')).toBe(true);
  });
});

describe('time limit and the same day', () => {
  it('without a limit no promise about the time limit; with a limit there is one', () => {
    const plan = bestTopUp(missed, ctx())!;
    expect(plan.limit).toBe(0);
    expect(topUpText(plan).cost).not.toMatch(/tijdsgrens/);
    const capped = bestTopUp(missed, ctx({ settings: { forgeCapStrength: 90 } }));
    expect(capped?.limit).toBe(90);
    expect(topUpText(capped!).cost).toMatch(/binnen je tijdsgrens/);
  });

  it('a second strength training with the same muscles on the same day: those muscles get nothing', () => {
    const twin = ps('ua3', 'tpl_upper_a', d(4), { order: 1 });
    const p = planTopUp(missed, upperB, ctx({ sessions: [missed, legs, upperB, twin] }));
    expect(typeof p === 'string' || !p.muscles.some((m) => m.muscle === 'side_delts')).toBe(true);
  });
});

describe('repeat: every way back excludes a topped-up training', () => {
  const topup = (from: string) => ({ kind: 'topup' as const, proposalId: 'p1', at: 'x', from: [from], add: [{ exerciseId: 'face-pull', sets: 2 }] });

  it('the step-in after a break (reentryCatchUp) does not put a topped-up training back; without top-up it does', () => {
    const gone = ps('ub', 'tpl_upper_b', d(1));
    const host = ps('ua2', 'tpl_upper_a', d(6));
    const input = (filled: boolean) => ({
      week: { from: d(4), until: d(10), factor: 0.7 },
      pauseFrom: d(0),
      today: d(4),
      plannedSessions: filled ? [gone, { ...host, forgeAdd: topup('ub') }] : [gone, host],
      logs: [],
      templates,
    });
    expect(reentryCatchUp(input(false))?.sessionId).toBe('ub');
    expect(reentryCatchUp(input(true))?.sessionId).not.toBe('ub');
  });

  it('caught up after a lapsed top-up and the receiver back: the top-up no longer applies', () => {
    const host = { ...upperB, forgeAdd: topup('ua') };
    const caught = ps('ua-in', 'tpl_upper_a', d(5), { catchUp: { fromId: 'ua', fromDate: d(0) } });
    const skippedMissed = { ...missed, status: 'skipped' as const };
    expect(toppedUpIds([skippedMissed, host, caught], new Set(), d(2)).size).toBe(0);
    const t = byId.get('tpl_upper_b')!;
    const own = forgeSlotsFor(t, undefined, upperB.scheduledDate);
    expect(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate, { row: host, topUpLapsed: topUpLapsedFor([skippedMissed, host, caught], new Set(), d(2)) }))).toBe(setsOf(own));
    expect(topUpNoteFor(host, topUpLapsedFor([skippedMissed, host, caught], new Set(), d(2)))).toBeUndefined();
    expect(caughtUpFromIds([caught]).has('ua')).toBe(true);
  });

  it('merging and topping up again are only closed while the top-up applies', () => {
    const host = { ...upperB, forgeAdd: topup('ua') };
    const mctx = (h: PlannedSession, today = d(2)): MergeContext => ({ sessions: [missed, legs, h], templates, logs: [], model: undefined, timeCap: { strength: 0, legs: 0 }, today });
    expect(planMerge(missed, legs, mctx(host))).toBe('al_bijgevuld');
    expect(planMerge(missed, legs, mctx({ ...host, status: 'skipped' }))).not.toBe('al_bijgevuld');
  });
});

describe('last: moving it yourself to today or later makes the top-up lapse', () => {
  it('topped-up missed row moved to Thursday: no longer topped up, line gone, receiver with its own sets', () => {
    const plan = bestTopUp(missed, ctx())!;
    const host = { ...upperB, forgeAdd: topUpForgeAdd(plan, 'p1', 'nu') };
    const moved = { ...missed, scheduledDate: d(3), status: 'moved' as const };
    const sessions = [moved, legs, host];
    const lapsed = topUpLapsedFor(sessions, new Set(), d(2));
    expect(toppedUpIds(sessions, new Set(), d(2)).size).toBe(0);
    expect(topUpNoteFor(host, lapsed)).toBeUndefined();
    const t = byId.get('tpl_upper_b')!;
    expect(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate, { row: host, topUpLapsed: lapsed }))).toBe(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate)));
    // Not moved: it still holds.
    expect(toppedUpIds([missed, legs, host], new Set(), d(2)).has('ua')).toBe(true);
    // Skipped by yourself after "Akkoord": the addition stays.
    expect(topUpLapsedFor([{ ...missed, status: 'skipped' }, legs, host], new Set(), d(2))('ua')).toBe(false);
  });
});
