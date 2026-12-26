(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';
// A made-up story: the last real training on day D (a Wednesday), from D+3 five days without a gym with two days ill
// in them, back on D+8, and from D+12 (a Monday) a full week.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { exerciseById } from '../../data/exercises';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { SetLog } from '../../models/sessionMeasures';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import { proposeReentry, reentryEffect, reentryForgeLighter, reentryNote, type ReentryInputs } from './reentry';
import { pastLeaveLine, validateLeaveDraft } from '../week/leave';
import { planLeaveChange } from '../week/leaveProposal';
import type { PlanPassContext } from '../planning/planPass';
import { deriveSessionStatus } from '../history/sessionStatus';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { prescribe } from '../forge/program/strengthModel/prescribe';
import { resolveStrengthSettings } from '../forge/program/strengthSettings/strengthSettings';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';

const { templates, program: base } = buildDefaultProgramData();
const program: Program = { ...base, startDate: '2026-11-16' };

let n = 0;
const ps = (templateId: string, scheduledDate: string): PlannedSession => ({
  id: `p${++n}-${scheduledDate}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0,
});
const done = (s: PlannedSession): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: templates.find((t) => t.id === s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);

// A normal week: recovery on Monday, then five trainings.
function week(monday: string): PlannedSession[] {
  return [
    ps('tpl_herstel', monday),
    ps('tpl_upper_a', addDays(monday, 1)),
    ps('tpl_lower_a', addDays(monday, 2)),
    ps('tpl_easy_run', addDays(monday, 3)),
    ps('tpl_hill_intervals', addDays(monday, 5)),
    ps('tpl_mountain_hike', addDays(monday, 6)),
  ];
}

const D = '2027-01-13';
const day = (k: number) => addDays(D, k);
const plan = ['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01'].flatMap(week);
// Everything done up to and including day D; nothing after it.
const logs = plan.filter((s) => s.scheduledDate <= D && s.templateId !== 'tpl_herstel').map(done);
const noGym: LeavePeriod = { id: 'weg', kind: 'no_gym', startDate: day(3), endDate: day(7) };
const ill: IllnessEpisode[] = [{ id: 'ziek', kind: 'below_neck', startDate: day(5), endDate: day(6) }];
const input = (over: Partial<ReentryInputs> = {}): ReentryInputs => ({
  program, plannedSessions: plan, logs, templates, today: day(12), illnessEpisodes: ill, leavePeriods: [noGym],
  choice: 'three_quarters', respondedIds: new Set(), ...over,
});

// The clock stands on D+12, so that dates in the sentences come without a year.
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-25T09:00:00+01:00')); });
afterEach(() => vi.useRealTimers());

describe('the story: back after a period without a gym with sickness', () => {
  it('D+12: a proposal, the pause from the last training, the window from today', () => {
    const p = proposeReentry(input())!;
    expect(p).toMatchObject({ id: `reentry:${day(8)}`, cause: 'ill_away', lastTraining: D, pauseDays: 12, trainedSince: false, week: { from: day(12), until: day(18), factor: 0.75 } });
    // The two weeks before were full: only the pause from the last training gives the proposal.
    expect(p.done).toBeGreaterThanOrEqual(4);
    expect(reentryEffect(p, day(12))).toBe('Je trainde 12 dagen niet, met ziekte en dagen weg ertussen. Vanaf vandaag tot en met zo 31 januari duren je trainingen driekwart van de gewone tijd. Bovenlichaam A komt naar vandaag, de Herstelwandeling naar di 26 januari.');
  });

  it('the whole first week after returning; D+15 only if you have not trained since', () => {
    // D+9 is the last day of building back after the fever: that schedule already does it then.
    expect(proposeReentry(input({ today: day(9) }))).toBeUndefined();
    expect(proposeReentry(input({ today: day(10) }))?.week).toMatchObject({ from: day(10), until: day(16) });
    expect(proposeReentry(input({ today: day(14) }))?.week).toMatchObject({ from: day(14), until: day(20) });
    // Trained after the return: the return is over. Nothing done yet: the same pause, and the proposal stays.
    const back = [...logs, { ...done(ps('tpl_easy_run', day(10))), id: 'terug' } as SessionLog];
    expect(proposeReentry(input({ today: day(15), logs: back }))).toBeUndefined();
    expect(proposeReentry(input({ today: day(15) }))).toMatchObject({ id: `reentry:${day(8)}`, pauseDays: 15 });
    // Still away: nothing.
    expect(proposeReentry(input({ today: day(7) }))).toBeUndefined();
  });

  it('after Liever niet no more for this return; after Akkoord not twice', () => {
    const declined = new Set([`reentry:${day(8)}`]);
    for (const k of [9, 12, 13, 14]) expect(proposeReentry(input({ today: day(k), respondedIds: declined }))).toBeUndefined();
    const weeks = [{ from: day(12), until: day(18), factor: 0.75 }];
    expect(proposeReentry(input({ today: day(13), weeks }))).toBeUndefined();
  });

  it('as advice on Vandaag with Liever niet and its own proposal; never silent', () => {
    const adviceInputs: AdviceInputs = {
      logs, plannedSessions: plan, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(),
      asOf: day(12), illnessEpisodes: ill, leave: [noGym],
    };
    const a = computeAdvice(adviceInputs).find((x) => x.ruleId === 'REENTRY')!;
    expect(a.reentry).toEqual({ from: day(12), until: day(18), factor: 0.75 });
    expect(a.effect).toMatch(/^Je trainde 12 dagen niet, /);
  });

  it('a test or race in the window: no proposal; just outside it there is', () => {
    expect(proposeReentry(input({ plannedSessions: [...plan, ps('tpl_test_run', day(16))] }))).toBeUndefined();
    expect(proposeReentry(input({ plannedSessions: [...plan, ps('tpl_test_run', day(19))] }))).toBeDefined();
    expect(proposeReentry(input({ plannedSessions: [...plan, ps('tpl_race', day(17))] }))).toBeUndefined();
  });

  it('a short pause with a full week before it: no proposal (the pause is not longer than seven days)', () => {
    // Last training on D+3 (an extra run) and today is D+10: seven days, no pause.
    const extra = { ...done(ps('tpl_easy_run', day(3))), id: 'extra' } as SessionLog;
    expect(proposeReentry(input({ logs: [...logs, extra], today: day(10) }))).toBeUndefined();
    // Trained one day earlier: eight days, so it is a pause.
    const earlier = { ...extra, completedDate: day(2) } as SessionLog;
    expect(proposeReentry(input({ logs: [...logs, earlier], today: day(10) }))).toMatchObject({ pauseDays: 8 });
  });
});

describe('the boundary of the day itself, in Europe/Amsterdam', () => {
  afterEach(() => vi.useRealTimers());

  it('at 23.59 on D+14 still the proposal, at 00.01 on D+15 no more (after a training since the return)', () => {
    const back = [...logs, { ...done(ps('tpl_easy_run', day(10))), id: 'terug' } as SessionLog];
    vi.useFakeTimers();
    // 23:59 in Amsterdam on D+14.
    vi.setSystemTime(new Date('2027-01-27T22:59:00Z'));
    expect(todayISO()).toBe(day(14));
    expect(proposeReentry(input({ today: todayISO(), logs: back }))).toBeDefined();
    // 00:01 in Amsterdam on D+15.
    vi.setSystemTime(new Date('2027-01-27T23:01:00Z'));
    expect(todayISO()).toBe(day(15));
    expect(proposeReentry(input({ today: todayISO(), logs: back }))).toBeUndefined();
  });

  it('recording afterwards: exactly 4 weeks back is allowed, one day earlier is not, also just after midnight', () => {
    vi.useFakeTimers();
    // 00:30 in Amsterdam on a Monday.
    vi.setSystemTime(new Date('2027-01-24T23:30:00Z'));
    const today = todayISO();
    expect(today).toBe('2027-01-25');
    expect(validateLeaveDraft({ kind: 'no_training', startDate: '2026-12-28', endDate: '2027-01-01' }, today)).toBeUndefined();
    expect(validateLeaveDraft({ kind: 'no_training', startDate: '2026-12-27', endDate: '2027-01-01' }, today)).toBe('Dit begint meer dan 4 weken geleden. Achteraf vastleggen kan vanaf ma 28 december 2026.');
  });
});

describe('recording or extending a period afterwards', () => {
  // Context for the planning round, as in leaveEdit.test.ts.
  const context = (today: string) => (leave: LeavePeriod[]): PlanPassContext => {
    let k = 0;
    return { today, logs: [], templates, program: null, blocks: [], restDay: 1, goalDay: '2027-08-01', newId: () => `new-${k++}`, leave, until: addDays(today, 21) };
  };

  it('extended to yesterday: allowed, and today (the day after) the proposal comes with the new return', () => {
    const longer: LeavePeriod = { ...noGym, endDate: day(11) };
    expect(validateLeaveDraft({ kind: 'no_gym', startDate: longer.startDate, endDate: longer.endDate }, day(12), { keepStart: noGym.startDate })).toBeUndefined();
    expect(validateLeaveDraft({ kind: 'no_gym', startDate: longer.startDate, endDate: longer.endDate }, day(12), { backfill: 'off' })).toBe('Deze periode is al voorbij. Achteraf vastleggen staat uit in Instellingen, Mijn week, Rond een vakantie.');
    const p = proposeReentry(input({ leavePeriods: [longer] }))!;
    expect(p).toMatchObject({ id: `reentry:${day(12)}`, lastTraining: D, pauseDays: 12, week: { from: day(12), until: day(18) } });
  });

  it('the proposal moves nothing on past days, it only says which days count as away', () => {
    const longer: LeavePeriod = { ...noGym, endDate: day(11) };
    const result = planLeaveChange({ mode: 'add', period: longer, replaces: noGym, existing: [noGym], sessions: plan, logs, templates, today: day(12), context: context(day(12)) });
    expect(result.proposal.changes.filter((c) => (c.toDate ?? c.fromDate ?? '') < day(12))).toEqual([]);
    expect(result.notes[0]).toBe('Voorbij: za 16 januari t/m zo 24 januari. Kracht in de sportschool telt op die dagen als weg, niet als gemist. Daar verschuift niets, en een training die je toen deed blijft gedaan.');
    expect(pastLeaveLine({ kind: 'no_training', startDate: day(8), endDate: day(14) }, day(12))).toBe('Voorbij: do 21 januari t/m zo 24 januari. Wat daar stond telt als weg, niet als gemist. Daar verschuift niets, en een training die je toen deed blijft gedaan.');
    expect(pastLeaveLine({ kind: 'no_training', startDate: day(12), endDate: day(14) }, day(12))).toBeUndefined();
    // An update without new past days (only further into the future): no line Voorbij.
    const before = { kind: 'no_training' as const, startDate: day(8), endDate: day(13) };
    expect(pastLeaveLine({ ...before, endDate: day(16) }, day(12), before)).toBeUndefined();
    expect(pastLeaveLine({ ...before, startDate: day(6) }, day(12), before)).toContain('Voorbij:');
    // Free days that are over: the message says what is possible.
    expect(validateLeaveDraft({ kind: 'free_days', startDate: day(8), endDate: day(10) }, day(12))).toBe('Vrije dagen die al voorbij zijn veranderen niets meer. Kies een einddatum vanaf vandaag, of leg het vast als vakantie.');
  });

  it('older than the limit: the notice says what is possible; a period you update keeps its own first day', () => {
    expect(validateLeaveDraft({ kind: 'no_training', startDate: day(-30), endDate: day(-25) }, day(12))).toBe('Dit begint meer dan 4 weken geleden. Achteraf vastleggen kan vanaf ma 28 december 2026.');
    expect(validateLeaveDraft({ kind: 'no_training', startDate: day(-30), endDate: day(-25) }, day(12), { backfill: 'eight_weeks' })).toBeUndefined();
    expect(validateLeaveDraft({ kind: 'no_training', startDate: day(-30), endDate: day(11) }, day(12), { keepStart: day(-30) })).toBeUndefined();
    // A period that is still running may start earlier, as always.
    expect(validateLeaveDraft({ kind: 'no_training', startDate: day(-40), endDate: day(12) }, day(12))).toBeUndefined();
  });

  it('a day with a log within the period recorded afterwards stays a done training', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-25T09:00:00+01:00'));
    const away: LeavePeriod[] = [{ id: 'later', kind: 'no_training', startDate: day(8), endDate: day(11) }];
    // Thursday, easy run.
    const run = plan.find((s) => s.scheduledDate === day(8))!;
    // Saturday, hills.
    const hills = plan.find((s) => s.scheduledDate === day(10))!;
    const runLog = done(run);
    expect(deriveSessionStatus(run, [runLog], false, { leave: away, templates }).status).toBe('completed');
    expect(deriveSessionStatus(hills, [runLog], false, { leave: away, templates }).status).toBe('away');
    expect(deriveSessionStatus(hills, [runLog]).status).toBe('missed');
    // The log itself does not change, and it counts as training: the pause ends on that day.
    const p = proposeReentry(input({ logs: [...logs, runLog], leavePeriods: [noGym, ...away] }));
    expect(runLog.completedDate).toBe(day(8));
    expect(p?.lastTraining ?? day(8)).toBe(day(8));
    vi.useRealTimers();
  });
});

describe('Liever niet applies to the whole pause', () => {
  it('after Liever niet and then an extended period no new proposal comes', () => {
    const declined = new Set([proposeReentry(input({ today: day(10) }))!.id]);
    // The period without a gym now runs to D+10: the day of return becomes D+11, a new id, the same pause.
    const longer: LeavePeriod = { ...noGym, endDate: day(10) };
    expect(proposeReentry(input({ today: day(12), leavePeriods: [longer] }))?.id).toBe(`reentry:${day(11)}`);
    expect(proposeReentry(input({ today: day(12), leavePeriods: [longer], respondedIds: declined }))).toBeUndefined();
  });
});

describe('Forge a bit lighter after more than ten days without strength training', () => {
  it('belongs to the same proposal, only with strength training and Na een pauze lichter beginnen on', () => {
    const p = proposeReentry(input({ forgeLighter: true }))!;
    expect(p.forgeDays).toBe(12);
    expect(reentryEffect(p, day(12))).toContain('Je eerste krachttraining begint 5% lichter.');
    expect(reentryNote(p.week, p.forgeDays)).toContain('je eerste krachttraining in die dagen begint 5% lichter.');
    expect(proposeReentry(input())!.forgeDays).toBeUndefined();
    // Ten days is not more than ten.
    const strength = { ...done(ps('tpl_upper_a', day(2))), id: 'kracht' } as SessionLog;
    expect(proposeReentry(input({ forgeLighter: true, logs: [...logs, strength] }))?.forgeDays).toBeUndefined();
  });

  it('in Forge: only in a reentry with Akkoord and after more than ten days; the same 5% as after a long pause', () => {
    const weeks = [{ from: day(12), until: day(18), factor: 0.75 }];
    expect(reentryForgeLighter(weeks, day(12), D)).toBe(true);
    expect(reentryForgeLighter(weeks, day(12), day(2))).toBe(false);
    expect(reentryForgeLighter([], day(12), D)).toBe(false);
    expect(reentryForgeLighter(weeks, day(19), D)).toBe(false);
    // Measured to the start of the stored week: the last strength training 9 days before the window and a training on
    // its third day is not lighter, because the accepted proposal had no sentence about Forge.
    expect(reentryForgeLighter(weeks, day(14), day(3))).toBe(false);
    // No longer after the first strength training in the window.
    expect(reentryForgeLighter(weeks, day(15), day(13))).toBe(false);

    const settings = resolveStrengthSettings(undefined);
    const bench = exerciseById('bench-press');
    const work = (reps: number, kg: number): SetLog => ({ reps, weightKg: kg, rir: 2 });
    const sessions = [{ date: day(-7), sets: [work(8, 60), work(8, 60), work(8, 60)] }, { date: D, sets: [work(8, 60), work(8, 60), work(8, 60)] }];
    const plain = prescribe({ exercise: bench, sessions, date: day(12), settings, lastStrengthDate: D })!;
    const eased = prescribe({ exercise: bench, sessions, date: day(12), settings, lastStrengthDate: D, reentry: true })!;
    expect(eased.strengthKg).toBeCloseTo(plain.strengthKg * 0.95, 6);
    // The sentence says lighter, so the first work set really is lighter than the 60 kg of last time.
    expect(plain.sets[0].weightKg).toBe(60);
    expect(eased.sets[0].weightKg).toBeLessThan(60);
    expect(eased.sets[0].weightKg).toBeGreaterThanOrEqual(55);
    expect(eased.reason).toBe('Je deed meer dan tien dagen geen krachttraining en koos een rustiger instap, dus je eerste werkset is lichter dan vorige keer. Na deze training volgt een nieuw voorstel.');
    // Also when 5% less strength still comes out at 60 kg (last time well within the range): one step lower, and the
    // sets after it are not heavier.
    const strong = [{ date: day(-7), sets: [work(12, 60), work(11, 60), work(10, 60)] }, { date: D, sets: [work(12, 60), work(11, 60), work(10, 60)] }];
    const strongPlain = prescribe({ exercise: bench, sessions: strong, date: day(12), settings, lastStrengthDate: D })!;
    const strongEased = prescribe({ exercise: bench, sessions: strong, date: day(12), settings, lastStrengthDate: D, reentry: true })!;
    expect(strongPlain.sets[0].weightKg).toBeGreaterThanOrEqual(60);
    expect(strongEased.sets[0].weightKg).toBeLessThan(60);
    for (const set of strongEased.sets) expect(set.weightKg).toBeLessThanOrEqual(strongEased.sets[0].weightKg);
    expect(strongEased.reason).toContain('je eerste werkset is lichter dan vorige keer');
    const off = prescribe({ exercise: bench, sessions, date: day(12), settings: resolveStrengthSettings({ lighterAfterBreak: false }), lastStrengthDate: D, reentry: true })!;
    expect(off.strengthKg).toBeCloseTo(plain.strengthKg, 6);
  });
});
