(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';
// A made-up return on a rest day: today T is a Monday with the fixed recovery walk, and the last training was twelve
// days earlier. In between lies a period without a gym of five days with two days ill, and everything of the last
// five days was skipped or moved. No return was chosen yet.

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import { pauseRestDayLine, proposeReentry, reentryEffect, reentryFirstDay, reentryFirstDayItems, reentryLines, reentryNote, type ReentryInputs } from './reentry';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { addDays, mondayOfWeek } from '../../utils/dates';

const { templates, program: base } = buildDefaultProgramData();
const program: Program = { ...base, startDate: '2026-11-16' };
const name = (id: string) => templates.find((t) => t.id === id)!.name;

let n = 0;
const ps = (templateId: string, scheduledDate: string): PlannedSession => ({
  id: `p${++n}-${scheduledDate}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0,
});
const done = (s: PlannedSession): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: templates.find((t) => t.id === s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);

// Monday the fixed recovery walk, then upper body A, legs A, easy run, upper body B, hill intervals and the long run.
function week(monday: string): PlannedSession[] {
  return [
    ps('tpl_herstel', monday),
    ps('tpl_upper_a', addDays(monday, 1)),
    ps('tpl_lower_a', addDays(monday, 2)),
    ps('tpl_easy_run', addDays(monday, 3)),
    ps('tpl_upper_b', addDays(monday, 4)),
    ps('tpl_hill_intervals', addDays(monday, 5)),
    ps('tpl_long_run', addDays(monday, 6)),
  ];
}

// A Monday.
const T = '2027-02-15';
const t = (k: number) => addDays(T, k);
const raw = ['2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22'].flatMap(week);
// The last five days: by turns skipped or moved (to yesterday, and not done there either).
const plan: PlannedSession[] = raw.map((s, i) => {
  if (s.scheduledDate < t(-5) || s.scheduledDate >= T || s.templateId === 'tpl_herstel') return s;
  return i % 2 ? { ...s, status: 'skipped' } : { ...s, status: 'moved', movedFromDate: s.scheduledDate, scheduledDate: t(-1), weekStartDate: mondayOfWeek(t(-1)) };
});
// Everything done up to and including T-12 (a Wednesday, legs A: strength); nothing after it.
const logs = plan.filter((s) => s.scheduledDate <= t(-12) && s.templateId !== 'tpl_herstel').map(done);
const noGym = (start: number): LeavePeriod => ({ id: 'weg', kind: 'no_gym', startDate: t(start), endDate: t(start + 4) });
const ill = (start: number): IllnessEpisode[] => [{ id: 'ziek', kind: 'above_neck', startDate: t(start), endDate: t(start + 1) }];
const input = (start: number, over: Partial<ReentryInputs> = {}): ReentryInputs => ({
  program, plannedSessions: plan, logs, templates, today: T, illnessEpisodes: ill(start + 1), leavePeriods: [noGym(start)],
  choice: 'three_quarters', respondedIds: new Set(), ...over,
});
const adviceInputs = (start: number, over: Partial<AdviceInputs> = {}): AdviceInputs => ({
  logs, plannedSessions: plan, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(),
  asOf: T, illnessEpisodes: ill(start + 1), leave: [noGym(start)], restDay: 1, ...over,
});

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${T}T09:00:00+01:00`)); });
afterEach(() => vi.useRealTimers());

describe('Monday a rest day after twelve days of nothing', () => {
  it('the last log twelve days back and no return chosen: the shape is right', () => {
    expect(logs.at(-1)!.completedDate).toBe(t(-12));
    expect(logs.at(-1)!.type).toBe('strength');
    expect(plan.filter((s) => s.scheduledDate === T).map((s) => s.templateId)).toEqual(['tpl_herstel']);
  });

  it('every place of the period without a gym between your last training and the last five days gives the proposal today', () => {
    // A start of -14 to -12 ends on T-8 or earlier: the return is then more than six days back, and without training
    // since it is still the same pause.
    for (let start = -14; start <= -9; start++) {
      const p = proposeReentry(input(start));
      expect(p, `zonder sportschool vanaf T${start}`).toBeDefined();
      expect(p).toMatchObject({ lastTraining: t(-12), pauseDays: 12, trainedSince: false, week: { from: T, until: t(6), factor: 0.75 } });
    }
  });

  it('as advice on Vandaag, at the top, with the first day as a training in the same proposal', () => {
    const all = computeAdvice(adviceInputs(-14));
    const a = all.find((x) => x.ruleId === 'REENTRY')!;
    expect(a).toBeDefined();
    expect(all[0].ruleId).toBe('REENTRY');
    expect(all[0].rule).toBe('afterBreak');
    expect(a.reentry).toEqual({ from: T, until: t(6), factor: 0.75 });
    expect(a.reentryFirstDay).toMatchObject({ date: T, trainingDate: t(1), restName: name('tpl_herstel'), trainingName: name('tpl_upper_a') });
    expect(a.effect).toContain('Je trainde 12 dagen niet, met ziekte en dagen weg ertussen.');
    expect(a.effect).toContain(`${name('tpl_upper_a')} komt naar vandaag, de ${name('tpl_herstel')} naar di 16 februari.`);
    expect(a.effect).not.toContain('Welke trainingen er staan');
  });

  it('the swap is its own proposal: two items that point to each other, applied only with Akkoord', () => {
    const f = reentryFirstDay({ from: T, until: t(6) }, plan, logs, templates)!;
    const items = reentryFirstDayItems(f);
    expect(items.map((i) => [i.action, i.toDate])).toEqual([['swap', T], ['swap', t(1)]]);
    const after = applyPlanChangeItems(items, plan, undefined, { by: 'proposal', at: 'test' }).sessions;
    expect(after.filter((s) => s.scheduledDate === T).map((s) => s.templateId)).toEqual(['tpl_upper_a']);
    expect(after.filter((s) => s.scheduledDate === t(1)).map((s) => s.templateId)).toEqual(['tpl_herstel']);
    // The proposal itself changes nothing: the planning stays as it was until Akkoord.
    expect(plan.filter((s) => s.scheduledDate === T).map((s) => s.templateId)).toEqual(['tpl_herstel']);
    expect(reentryNote({ from: T, until: t(6), factor: 0.75 }, undefined, f)).toContain(`Op ma 15 februari geen herstel maar je eerste training: ${name('tpl_upper_a')} komt naar die dag`);
  });

  it('no swap when the first day already has a training, when you already trained, or without strength or running training in those days', () => {
    const withRun = [...plan, ps('tpl_easy_run', T)];
    expect(reentryFirstDay({ from: T, until: t(6) }, withRun, logs, templates)).toBeUndefined();
    const walked = [...logs, { ...done(ps('tpl_walk', T)), id: 'w' } as SessionLog];
    // A walk logged today is recovery: the swap stays.
    expect(reentryFirstDay({ from: T, until: t(6) }, plan, walked, templates)).toBeDefined();
    const onlyHikes = plan.filter((s) => s.scheduledDate === T || !['tpl_upper_a', 'tpl_lower_a', 'tpl_easy_run', 'tpl_upper_b', 'tpl_hill_intervals'].includes(s.templateId));
    expect(reentryFirstDay({ from: T, until: t(6) }, onlyHikes, logs, templates)).toBeUndefined();
  });

  it('trained after the return: no swap of the first day, not even with heavy legs yesterday', () => {
    // Legs A logged yesterday, after the return: after a training there is something to recover from.
    const legs = { ...done(ps('tpl_lower_a', t(-1))), id: 'benen' } as SessionLog;
    const p = proposeReentry(input(-9, { logs: [...logs, legs] }));
    expect(p).toMatchObject({ trainedSince: true, pauseDays: 11 });
    expect(p!.firstDay).toBeUndefined();
    expect(reentryEffect(p!, T)).toContain('Welke trainingen er staan');
  });

  it('heavy legs never come forward within 48 hours after a heavy leg session', () => {
    const legs = { ...done(ps('tpl_lower_a', t(-1))), id: 'benen' } as SessionLog;
    // The first training after today is legs A: the swap skips it, but not the next strength or running training.
    const legsFirst = plan.filter((s) => !(s.templateId === 'tpl_upper_a' && s.scheduledDate === t(1)));
    const f = reentryFirstDay({ from: T, until: t(6) }, legsFirst, [...logs, legs], templates)!;
    expect(f.trainingName).not.toBe(name('tpl_lower_a'));
    expect(f.trainingName).toBe(name('tpl_easy_run'));
    // Without that log legs A is the first.
    expect(reentryFirstDay({ from: T, until: t(6) }, legsFirst, logs, templates)!.trainingName).toBe(name('tpl_lower_a'));
  });

  it('trained after the return: the return is over after a week, as before', () => {
    const trained = [...logs, { ...done(ps('tpl_easy_run', t(-8))), id: 'terug' } as SessionLog];
    expect(proposeReentry(input(-14, { logs: trained }))).toBeUndefined();
  });

  it('after Liever niet for this return no new question, not even a week later', () => {
    const declined = new Set([`reentry:${t(-9)}`]);
    expect(proposeReentry(input(-14, { respondedIds: declined }))).toBeUndefined();
    expect(proposeReentry(input(-14, { respondedIds: declined, today: t(2) }))).toBeUndefined();
  });

  it('without Akkoord the rest day says honestly how long you did not train; N is derived', () => {
    expect(pauseRestDayLine({ logs, templates, today: T })).toBe('Je trainde 12 dagen niet. Vandaag rustig beginnen: houd je eerste training korter dan gewoon.');
    expect(pauseRestDayLine({ logs, templates, today: T, mode: 'active' })).toBe('Je trainde 12 dagen niet. Vandaag rustig beginnen: wandel een half uur, en houd je eerste training korter dan gewoon.');
    // With the proposal on screen it says how long it was, so the card does not repeat it.
    expect(pauseRestDayLine({ logs, templates, today: T, told: true })).toBe('Er staat vandaag geen training.');
    expect(pauseRestDayLine({ logs, templates, today: T, mode: 'active', told: true })).toBe('Er staat vandaag geen training.');
    // Not on a holiday and not while building back after illness: those days have a card of their own.
    expect(pauseRestDayLine({ logs, templates, today: T, leave: [{ id: 'v', kind: 'no_training', startDate: T, endDate: t(3) }] })).toBeUndefined();
    expect(pauseRestDayLine({ logs, templates, today: T, illness: [{ id: 'z', kind: 'below_neck', startDate: t(-4), endDate: t(-1) }] })).toBeUndefined();
    expect(pauseRestDayLine({ logs, templates, today: t(3) })).toMatch(/^Je trainde 15 dagen niet\./);
    // Seven days or fewer: the normal text of the rest day.
    expect(pauseRestDayLine({ logs, templates, today: t(-5) })).toBeUndefined();
    expect(pauseRestDayLine({ logs: [], templates, today: T })).toBeUndefined();
  });

  it('three short lines: how long, how much lighter, what moves, with one number of days', () => {
    const lines = reentryLines(proposeReentry(input(-12))!, T);
    expect(lines).toHaveLength(3);
    expect(lines.join(' ').match(/\d+ dagen/g)).toEqual(['12 dagen']);
    expect(lines[1]).toContain('driekwart');
  });

  it('deterministic: the same input twice gives the same proposal', () => {
    expect(JSON.stringify(proposeReentry(input(-12)))).toBe(JSON.stringify(proposeReentry(input(-12))));
    expect(reentryEffect(proposeReentry(input(-12))!, T)).toBe(reentryEffect(proposeReentry(input(-12))!, T));
  });
});
