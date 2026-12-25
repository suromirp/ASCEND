import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { ForgeAdd, PlannedSession, SessionLog } from '../../models/training';
import { mergeHostOf, mergedGuestIds, mergedGuests, validForgeAdd, validMergedInto } from './sessionMerge';
import { deriveSessionStatus, isMissedSession } from './sessionStatus';
import { leftOutOfCount } from '../week/weekLogs';
import { buildWeekReview } from '../week/weekReview';
import { missedInWeek } from '../week/weekList';
import { planMissed, MISSED_ADVICE } from '../week/missedTraining';
import { catchUpEligibility, catchUpPause } from '../week/catchUp';
import { weekLoss } from '../week/fullWeek';
import { computeCurrentStreak } from './streak';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { missedAdvice } from '../today/adviceWeek';
import { weekDaysFor } from '../../components/forge/muscles/useMuscleWeek';
import { addDays, mondayOfWeek } from '../../utils/dates';

// The merge is only derived, never a flag.

const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-10-05' };
const byId = new Map(templates.map((t) => [t.id, t]));

const ps = (id: string, templateId: string, d: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: d, weekStartDate: mondayOfWeek(d), status: 'planned', order: 0, ...over,
});
const log = (s: PlannedSession, min = 60): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: min, source: 'manual',
} as SessionLog);

const add = (from: string[], over: Partial<ForgeAdd> = {}): ForgeAdd => ({
  kind: 'merge', proposalId: 'p1', at: '2026-11-11T09:00:00.000Z', from, keepOnly: 'compound',
  add: [{ slot: 'squat', templateId: 'tpl_upper_a', sets: 3 }], ...over,
});
const into = (hostId: string, proposalId = 'p1') => ({ hostId, at: '2026-11-11T09:00:00.000Z', proposalId });

// Upper A was missed on Tuesday, Lower A on Thursday is the host and Upper B on Saturday is still open. Today is
// Thursday.
const MON = '2026-11-09';
const d = (n: number) => addDays(MON, n);
function week(over: { guest?: Partial<PlannedSession>; host?: Partial<PlannedSession>; hostDay?: number } = {}) {
  const guest = ps('ua', 'tpl_upper_a', d(1), { mergedInto: into('la'), ...over.guest });
  const host = ps('la', 'tpl_lower_a', d(over.hostDay ?? 3), { forgeAdd: add(['ua']), lock: { by: 'proposal', proposalId: 'p1', at: '2026-11-11T09:00:00.000Z' }, ...over.host });
  const other = ps('ub', 'tpl_upper_b', d(5));
  return { guest, host, other, plan: [guest, host, other] };
}

const at = (day: string, time = '10:40:00') => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${day}T${time}+01:00`)); };
afterEach(() => vi.useRealTimers());

const adviceInputs = (over: Partial<AdviceInputs>): AdviceInputs => ({
  logs: [], plannedSessions: [], templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: d(3), restDay: 1, ...over,
});

describe('reading the fields', () => {
  it('a valid forgeAdd and mergedInto', () => {
    expect(validForgeAdd(add(['ua']))).toBe(true);
    expect(validForgeAdd({ kind: 'topup', proposalId: 'p', at: 'x', from: ['a'], add: [{ slot: 's', plus: 1 }, { exerciseId: 'curl', sets: 2 }] })).toBe(true);
    expect(validMergedInto(into('la'))).toBe(true);
  });

  it('a broken value does not count', () => {
    for (const bad of [
      null, 'merge', {},
      add(['ua'], { kind: 'other' as never }),
      add([]),
      add(['ua'], { add: [] }),
      add(['ua'], { add: [{ slot: 'squat', templateId: 'tpl_upper_a', sets: 0 }] }),
      // A topup with a slot of the guest, or a merge with extra sets, does not fit its kind.
      add(['ua'], { kind: 'topup' }),
      add(['ua'], { add: [{ slot: 's', plus: 2 }] }),
      add(['ua'], { kind: 'topup', keepOnly: 'compound', add: [{ slot: 's', plus: 2 }] }),
      add(['ua'], { minutes: { before: -1, after: 3 } }),
      add(['ua'], { proposalId: '' }),
    ]) expect(validForgeAdd(bad)).toBe(false);
    for (const bad of [null, {}, { hostId: '', at: 'x', proposalId: 'p' }, { hostId: 'la', at: 'x' }]) expect(validMergedInto(bad)).toBe(false);
  });
});

describe('the derivation: when a guest is merged', () => {
  it('host not yet done and not past: merged, still waiting', () => {
    const { plan } = week();
    const r = mergedGuests(plan, new Set(), d(3));
    expect([...r.ids]).toEqual(['ua']);
    expect([...r.pending]).toEqual(['ua']);
  });

  it('host done: merged, also after its day', () => {
    const { plan, host } = week();
    const r = mergedGuests(plan, new Set([host.id]), d(6));
    expect([...r.ids]).toEqual(['ua']);
    expect([...r.pending]).toEqual([]);
  });

  it('host past without a log: lapsed, the guest is missed again', () => {
    const { plan } = week();
    expect([...mergedGuestIds(plan, new Set(), d(4))]).toEqual([]);
  });

  it('host past without a log but still open in Forge: still running, merged', () => {
    const { plan } = week();
    expect([...mergedGuestIds(plan, new Set(), d(4), 'la')]).toEqual(['ua']);
  });

  it('host skipped or gone: lapsed', () => {
    expect([...mergedGuestIds(week({ host: { status: 'skipped' } }).plan, new Set(), d(3))]).toEqual([]);
    const { guest, other } = week();
    expect([...mergedGuestIds([guest, other], new Set(), d(3))]).toEqual([]);
  });

  it('not mutual: another proposal, guest not in from, or no merge', () => {
    expect([...mergedGuestIds(week({ guest: { mergedInto: into('la', 'p2') } }).plan, new Set(), d(3))]).toEqual([]);
    expect([...mergedGuestIds(week({ host: { forgeAdd: add(['ander']) } }).plan, new Set(), d(3))]).toEqual([]);
    const topup: ForgeAdd = { kind: 'topup', proposalId: 'p1', at: 'x', from: ['ua'], add: [{ slot: 's', plus: 1 }] };
    expect([...mergedGuestIds(week({ host: { forgeAdd: topup } }).plan, new Set(), d(3))]).toEqual([]);
    expect(mergeHostOf(week({ guest: { mergedInto: into('ua') } }).guest, week().plan)).toBeUndefined();
  });

  it('only within the same week', () => {
    const { plan } = week({ hostDay: 7 });
    expect([...mergedGuestIds(plan, new Set(), d(3))]).toEqual([]);
  });

  it('a guest with its own log or on skipped is not a merged guest', () => {
    const { plan, guest } = week();
    expect([...mergedGuestIds(plan, new Set([guest.id]), d(3))]).toEqual([]);
    expect([...mergedGuestIds(week({ guest: { status: 'skipped' } }).plan, new Set(), d(3))]).toEqual([]);
  });

  it('a row without the fields changes nothing', () => {
    const plan = [ps('a', 'tpl_upper_a', d(1)), ps('b', 'tpl_lower_a', d(3))];
    expect(mergedGuestIds(plan, new Set(), d(3)).size).toBe(0);
  });
});

describe('the state merged (engine/sessionStatus.ts)', () => {
  it('with the set merged, not missed; without the set it reads as always', () => {
    at(d(3));
    const { plan, guest } = week();
    const merged = mergedGuestIds(plan, new Set(), d(3));
    expect(deriveSessionStatus(guest, [], false, { merged }).status).toBe('merged');
    expect(isMissedSession(guest, new Set(), d(3), { merged })).toBe(false);
    // Never on the field alone: without the derived set a past guest is simply missed.
    expect(deriveSessionStatus(guest, [], false, {}).status).toBe('missed');
    expect(isMissedSession(guest, new Set(), d(3))).toBe(true);
  });

  it('a log of the guest itself wins: done', () => {
    at(d(3));
    const { plan, guest } = week();
    const merged = mergedGuestIds(plan, new Set(), d(3));
    expect(deriveSessionStatus(guest, [log(guest)], false, { merged }).status).toBe('completed');
  });

  it('lapsed merge: missed again', () => {
    at(d(4));
    const { plan, guest } = week();
    const merged = mergedGuestIds(plan, new Set(), d(4));
    expect(deriveSessionStatus(guest, [], false, { merged }).status).toBe('missed');
  });
});

describe('the counts: not missed and not as extra training', () => {
  it('Week, the week review and the card Gemist say the same', () => {
    at(d(4));
    const { plan, host } = week();
    const logs = [log(host)];
    const loggedIds = new Set(logs.map((l) => l.plannedSessionId));
    const leftOut = leftOutOfCount(plan, [], undefined, d(4), program.startDate, { loggedIds });
    expect(leftOut('ua')).toBe(true);
    expect(leftOut('la')).toBe(false);
    const review = buildWeekReview({ weekStart: MON, plannedSessions: plan, logs, templates, program, planChangeLog: [], asOf: d(4) })!;
    // Two trainings in the count (Lower and Upper B), one done, none missed.
    expect(review.planned).toBe(2);
    expect(review.done).toBe(1);
    expect(review.missedTemplateIds).toEqual([]);
    const merged = mergedGuestIds(plan, loggedIds, d(4));
    expect(missedInWeek(plan, logs, byId, { merged })).toBe(0);
    // Without the merge that same Upper is missed, so the test really measures something.
    const plain = plan.map((s) => ({ ...s, mergedInto: undefined, forgeAdd: undefined }));
    expect(missedInWeek(plain, logs, byId, {})).toBe(1);
    expect(buildWeekReview({ weekStart: MON, plannedSessions: plain, logs, templates, program, planChangeLog: [], asOf: d(4) })!.missedTemplateIds).toEqual(['tpl_upper_a']);
  });

  it('the streak does not break on the guest and does not count it as an extra day', () => {
    at(d(4));
    const { guest, host } = week();
    const plan = [ps('ma', 'tpl_lower_b', d(0)), guest, host];
    const logs = [log(plan[0]), log(host)];
    const leftOut = leftOutOfCount(plan, [], undefined, d(4), program.startDate, { loggedIds: new Set(logs.map((l) => l.plannedSessionId)) });
    expect(computeCurrentStreak(plan, logs, { templateById: byId, programStart: program.startDate, leftOut })).toBe(2);
    expect(computeCurrentStreak(plan.map((s) => ({ ...s, mergedInto: undefined })), logs, { templateById: byId, programStart: program.startDate, leftOut: leftOutOfCount(plan.map((s) => ({ ...s, mergedInto: undefined })), [], undefined, d(4), program.startDate, { loggedIds: new Set(logs.map((l) => l.plannedSessionId)) }) })).toBe(1);
  });

  it('no Niet gedaan?, no link proposal, nothing skipped automatically', () => {
    const { plan } = week();
    const res = planMissed({ plannedSessions: plan, logs: [], templates, today: d(3), settings: { ...MISSED_ADVICE, days: 1, choice: 'auto' }, memory: {} });
    expect(res.item).toBeUndefined();
    expect(res.autoSkip.map((m) => m.session.id)).not.toContain('ua');
    const lapsed = planMissed({ plannedSessions: week({ host: { status: 'skipped' } }).plan, logs: [], templates, today: d(3), settings: { ...MISSED_ADVICE, days: 1 }, memory: {} });
    expect(lapsed.item?.session.id).toBe('ua');
  });

  it('cannot be caught up as long as the merge holds; after that it can again', () => {
    const { plan, guest } = week();
    const tpl = byId.get(guest.templateId)!;
    const pause = catchUpPause({ leave: undefined, illness: undefined, sessions: plan, templates: byId, programStart: program.startDate, merge: { loggedIds: new Set(), today: d(3) } });
    expect(catchUpEligibility(guest, tpl, { logged: false, today: d(3), caughtUp: false, pause })).toEqual({ ok: false, reason: 'merged' });
    const later = catchUpPause({ leave: undefined, illness: undefined, sessions: plan, templates: byId, programStart: program.startDate, merge: { loggedIds: new Set(), today: d(4) } });
    expect(catchUpEligibility(guest, tpl, { logged: false, today: d(4), caughtUp: false, pause: later })).toEqual({ ok: true });
  });

  it('the catch up advice and the strength warning do not count the guest', () => {
    const { plan } = week();
    const plain = plan.map((s) => ({ ...s, mergedInto: undefined }));
    // The catch-up advice is about the key training (the long run). The filter itself is general, so the long run is
    // the guest here.
    at(d(3));
    // An open training today would hold the proposal back, so the host is on Friday. Without a training done on Monday
    // the app would first propose the calm start after a break.
    const mon = ps('ma', 'tpl_lower_b', d(0));
    const lr = [mon, ...week({ guest: { templateId: 'tpl_long_run' }, hostDay: 4 }).plan];
    const withLog = (p: PlannedSession[]) => missedAdvice(adviceInputs({ plannedSessions: p, logs: [log(mon)] }), byId);
    expect(withLog(lr.map((s) => ({ ...s, mergedInto: undefined }))).length).toBe(1);
    expect(withLog(lr)).toEqual([]);
    // Two missed strength trainings in 14 days give the warning; a merged one does not count.
    const extra = ps('lb', 'tpl_lower_b', d(2));
    const strength = (p: PlannedSession[]) => computeAdvice(adviceInputs({ plannedSessions: p })).filter((a) => a.ruleId === 'STRENGTH-REGULARITY');
    expect(strength([...plain, extra]).length).toBe(1);
    expect(strength([...plan, extra])).toEqual([]);
  });

  it('no loss for Week vol', () => {
    const { plan } = week();
    const loss = weekLoss({ today: d(3), sessions: plan, logs: [], templates } as Parameters<typeof weekLoss>[0]);
    expect(loss.map((l) => l.how)).toEqual([]);
    const plain = plan.map((s) => ({ ...s, mergedInto: undefined }));
    expect(weekLoss({ today: d(3), sessions: plain, logs: [], templates } as Parameters<typeof weekLoss>[0]).map((l) => l.how)).toEqual(['missed']);
  });

  it('Week per muscle: the guest gives no volume and is not missed', () => {
    const { plan } = week();
    const out = weekDaysFor({ program: undefined, weekStart: MON, today: d(3), planned: plan, logs: [], templateById: byId, strengthModel: undefined });
    expect(out.days.flatMap((x) => x.strength.map((s) => s.id))).not.toContain('ua');
    const plain = plan.map((s) => ({ ...s, mergedInto: undefined }));
    expect(weekDaysFor({ program: undefined, weekStart: MON, today: d(3), planned: plain, logs: [], templateById: byId, strengthModel: undefined }).days.flatMap((x) => x.strength.map((s) => s.id))).toContain('ua');
  });
});
