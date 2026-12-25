// A holiday and an illness never count as missed, there is no catch-up advice before a race, and there is a calmer
// return after a pause.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeCurrentStreak } from '../history/streak';
import { deriveSessionStatus } from '../history/sessionStatus';
import { rowExtra } from './weekRow';
import { weekAdjustments } from '../history/changeLog';
import { weekHighlights } from './weekHighlights';
import { attentionLines } from './weekGlance';
import { shortfallSentence } from './repeatWeek';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import { buildWeekReview } from './weekReview';
import { leftOutOfCount } from './weekLogs';
import { MISSED_ADVICE, planMissed, lapsedLine, type MissedInput } from './missedTraining';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { proposeReentry, reentryAdjustments, reentryEffect, reentryUndoneRecord, resolveReentry, type ReentryInputs } from '../body/reentry';
import { durationScopeFor } from '../history/durationScope';
import { resolveEffectiveFullDuration, withDurationScope } from '../planning/substitutions';
import { cleanSettings } from '../../storage/integrations/backupClean/cleanSettings';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { weekProgress } from './weekProfile';
import weekPage from '../../pages/Week.tsx?raw';
import weekPlanner from '../../components/week/WeekPlanner.tsx?raw';

const { templates, program: base } = buildDefaultProgramData();
const program: Program = { ...base, startDate: '2026-11-16' };

let n = 0;
const ps = (templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id: `s${++n}-${scheduledDate}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0, ...over,
});
const done = (s: PlannedSession, minutes = 40): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: templates.find((t) => t.id === s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: minutes, source: 'manual',
} as SessionLog);
const loose = (templateId: string, date: string, minutes = 20): SessionLog => ({
  id: `loose-${date}`, templateId, type: templates.find((t) => t.id === templateId)!.type, completedDate: date, completedAt: `${date}T08:00:00.000Z`,
  variant: 'full', durationMinutes: minutes, source: 'manual',
} as SessionLog);

// A usual week of five trainings and a rest day on Monday.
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

// A holiday without training. In a period without a gym, only what needs the gym counts as away.
const vacation = (startDate: string, endDate: string, kind: LeavePeriod['kind'] = 'no_training'): LeavePeriod => ({ id: `v-${startDate}`, kind, startDate, endDate });

describe('L: a vacation you reported never counts as missed', () => {
  const sessions = [...week('2026-11-30')];
  const leave = [vacation('2026-11-30', '2026-12-06')];

  it('the week review says no "0 van 5" and no "blijven liggen"', () => {
    const before = buildWeekReview({ weekStart: '2026-11-30', plannedSessions: sessions, logs: [], templates, program, planChangeLog: [], asOf: '2026-12-07' })!;
    expect(before.planned).toBe(5);
    expect(before.missed).toHaveLength(5);
    const after = buildWeekReview({ weekStart: '2026-11-30', plannedSessions: sessions, logs: [], templates, program, planChangeLog: [], asOf: '2026-12-07', leavePeriods: leave })!;
    expect(after.planned).toBe(0);
    expect(after.missed).toEqual([]);
    expect(after.advice.join(' ')).not.toMatch(/blijven liggen|bleef liggen/);
  });

  it('what you did do on vacation just counts as done', () => {
    const run = sessions.find((s) => s.templateId === 'tpl_easy_run')!;
    const review = buildWeekReview({ weekStart: '2026-11-30', plannedSessions: sessions, logs: [done(run, 20)], templates, program, planChangeLog: [], asOf: '2026-12-07', leavePeriods: leave })!;
    expect(review.done).toBe(1);
    expect(review.planned).toBe(1);
  });

  it('free days are no vacation: there missed just counts', () => {
    const review = buildWeekReview({ weekStart: '2026-11-30', plannedSessions: sessions, logs: [], templates, program, planChangeLog: [], asOf: '2026-12-07', leavePeriods: [vacation('2026-11-30', '2026-12-06', 'free_days')] })!;
    expect(review.planned).toBe(5);
  });

  it('a vacation across the week boundary: in both weeks only what fell outside the vacation counts', () => {
    const two = [...week('2026-11-23'), ...week('2026-11-30')];
    const over = [vacation('2026-11-27', '2026-12-01', 'no_training')];
    const loggedIds = new Set<string | undefined>();
    const leftOut = leftOutOfCount(two, [], undefined, '2026-12-07', program.startDate, { periods: over, templates, loggedIds });
    const left = two.filter((s) => leftOut(s.id)).map((s) => s.scheduledDate);
    expect(left).toEqual(['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01']);
    const first = buildWeekReview({ weekStart: '2026-11-23', plannedSessions: two, logs: [], templates, program, planChangeLog: [], asOf: '2026-12-07', leavePeriods: over })!;
    const second = buildWeekReview({ weekStart: '2026-11-30', plannedSessions: two, logs: [], templates, program, planChangeLog: [], asOf: '2026-12-07', leavePeriods: over })!;
    expect(first.planned).toBe(3);
    expect(second.planned).toBe(4);
  });

  it('an old backup without periods calculates as always', () => {
    const review = buildWeekReview({ weekStart: '2026-11-30', plannedSessions: sessions, logs: [], templates, program, planChangeLog: [], asOf: '2026-12-07', leavePeriods: undefined })!;
    expect(review.planned).toBe(5);
  });
});

const missedInput = (over: Partial<MissedInput>): MissedInput => ({ plannedSessions: [], logs: [], templates, today: '2026-11-30', settings: MISSED_ADVICE, memory: {}, ...over });

describe('L: with a vacation no question anymore about what was before; the line Vervallen names only the vacation days', () => {
  // Benen A on Wednesday the 25th and the mountain hike on Sunday the 29th, both not done. The holiday starts on
  // the 30th.
  const legs = ps('tpl_lower_a', '2026-11-25');
  const hike = ps('tpl_mountain_hike', '2026-11-29');
  const rest = ps('tpl_herstel', '2026-11-30');
  const leave = [vacation('2026-11-30', '2026-12-06')];

  it('without a vacation the question Niet gedaan?, with a vacation no question and no line: what was before stays missed', () => {
    // The question stands for at most 2 days, so Benen A of Friday the 27th is just in time on Monday the 30th.
    const friday = ps('tpl_lower_a', '2026-11-27');
    expect(planMissed(missedInput({ plannedSessions: [friday, hike] })).item).toMatchObject({ kind: 'ask', session: { id: friday.id } });
    const plan = planMissed(missedInput({ plannedSessions: [friday, hike], leavePeriods: leave }));
    expect(plan.item).toBeUndefined();
    expect(plan.lapsed).toBeUndefined();
  });

  it('what was on a vacation day: one line, the first three days of the break, not every day', () => {
    const run = ps('tpl_easy_run', '2026-12-01');
    const plan = planMissed(missedInput({ plannedSessions: [legs, hike, run], leavePeriods: leave, today: '2026-12-02' }));
    expect(plan.lapsed?.kind).toBe('away');
    expect(lapsedLine(plan.lapsed!.kind, plan.lapsed!.sessions)).toBe('Rustige duurloop van dinsdag 1 december vervalt: je meldde een vakantie. Inhalen hoeft niet.');
    const later = planMissed(missedInput({ plannedSessions: [legs, hike, run], leavePeriods: leave, today: '2026-12-03' }));
    expect(later.lapsed).toBeUndefined();
    expect(later.item).toBeUndefined();
  });

  it('after the vacation no line anymore and the question does not come back', () => {
    const plan = planMissed(missedInput({ plannedSessions: [legs, hike], leavePeriods: leave, today: '2026-12-07' }));
    expect(plan.item).toBeUndefined();
    expect(plan.lapsed).toBeUndefined();
  });

  it('what was on a vacation day never gets the question', () => {
    const onHoliday = ps('tpl_easy_run', '2026-12-02');
    const plan = planMissed(missedInput({ plannedSessions: [onHoliday], leavePeriods: leave, today: '2026-12-05' }));
    expect(plan.item).toBeUndefined();
    expect(plan.lapsed).toBeUndefined();
  });

  it('no catch-up advice "doe vandaag in plaats van je rustdag" on the first vacation day', () => {
    const adv = (leaveOn: LeavePeriod[] | undefined) => computeAdvice(adviceInputs({ plannedSessions: [legs, hike, rest], asOf: '2026-11-30', leave: leaveOn }));
    expect(adv(undefined).some((a) => a.ruleId === 'MISSED-CATCH-UP')).toBe(true);
    expect(adv(leave).some((a) => a.ruleId === 'MISSED-CATCH-UP' || a.ruleId === 'REST-SWAP' || a.ruleId === 'SKIPPED-KEY-TO-REST')).toBe(false);
  });

  it('illness that turns into a vacation: no question; the ended illness gets no line anymore', () => {
    const ill: IllnessEpisode[] = [{ id: 'z', kind: 'below_neck', startDate: '2026-11-27', endDate: '2026-11-29' }];
    const onIll = ps('tpl_hill_intervals', '2026-11-28');
    const plan = planMissed(missedInput({ plannedSessions: [legs, onIll, hike], leavePeriods: leave, illnessEpisodes: ill, today: '2026-12-01' }));
    expect(plan.item).toBeUndefined();
    expect(plan.lapsed).toBeUndefined();
  });
});

function adviceInputs(over: Partial<AdviceInputs>): AdviceInputs {
  return { logs: [], plannedSessions: [], templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-30', ...over };
}

describe('E: the week before a race and race day', () => {
  // The long run of Sunday the 3rd was missed, Monday the 4th is a rest day and the race is on Sunday the 10th.
  const longRun = ps('tpl_long_run', '2027-01-03');
  const restDay = ps('tpl_herstel', '2027-01-04');
  const race = ps('tpl_race', '2027-01-10');

  it('without a race the catch-up advice on the rest day, within seven days before the race not', () => {
    const without = computeAdvice(adviceInputs({ plannedSessions: [longRun, restDay], asOf: '2027-01-04' }));
    expect(without.find((a) => a.ruleId === 'MISSED-CATCH-UP')?.effect).toContain('in plaats van je rustdag');
    const withRace = computeAdvice(adviceInputs({ plannedSessions: [longRun, restDay, race], asOf: '2027-01-04' }));
    expect(withRace.some((a) => ['MISSED-CATCH-UP', 'SKIPPED-KEY-TO-REST', 'REST-SWAP'].includes(a.ruleId))).toBe(false);
  });

  it('on race day itself no question about what is past', () => {
    const tempo = ps('tpl_tempo_run', '2027-01-07');
    expect(planMissed(missedInput({ plannedSessions: [tempo], today: '2027-01-09' })).item).toBeDefined();
    expect(planMissed(missedInput({ plannedSessions: [tempo, race], today: '2027-01-10' })).item).toBeUndefined();
  });

  it('Nog open disappears by itself after two days of asking', () => {
    const old = ps('tpl_long_run', '2026-12-27');
    expect(planMissed(missedInput({ plannedSessions: [old], today: '2026-12-30' })).item).toBeDefined();
    expect(planMissed(missedInput({ plannedSessions: [old], today: '2026-12-31' })).item).toBeUndefined();
  });

  it('one word: the catch-up advice says gemist, not blijven liggen', () => {
    const a = computeAdvice(adviceInputs({ plannedSessions: [longRun, restDay], asOf: '2027-01-04' })).find((x) => x.ruleId === 'MISSED-CATCH-UP')!;
    expect(a.title).toMatch(/gemist$/);
    expect(a.title).not.toMatch(/blijven liggen/);
  });
});

// Three days of training (the 17th to the 19th), ill from the 20th to the 22nd, a week of nothing, and a holiday without a
// gym from the 30th to the 6th with one run of 20 minutes. Back on Monday the 7th.
describe('K: gentle entry after illness and a vacation', () => {
  const plan = [...week('2026-11-16'), ...week('2026-11-23'), ...week('2026-11-30'), ...week('2026-12-07'), ...week('2026-12-14')];
  const logs = [
    done(plan.find((s) => s.scheduledDate === '2026-11-17')!),
    done(plan.find((s) => s.scheduledDate === '2026-11-18')!),
    done(plan.find((s) => s.scheduledDate === '2026-11-19')!),
    loose('tpl_easy_run', '2026-12-03', 20),
  ];
  const ill: IllnessEpisode[] = [{ id: 'z', kind: 'below_neck', startDate: '2026-11-20', endDate: '2026-11-22' }];
  const leave = [vacation('2026-11-30', '2026-12-06')];
  const input = (over: Partial<ReentryInputs> = {}): ReentryInputs => ({
    program, plannedSessions: plan, logs, templates, today: '2026-12-07', illnessEpisodes: ill, leavePeriods: leave, choice: 'three_quarters', respondedIds: new Set(), ...over,
  });

  it('on the day back a proposal: seven days three quarters, the goal stays', () => {
    const p = proposeReentry(input())!;
    expect(p).toMatchObject({ id: 'reentry:2026-12-07', cause: 'ill_away', done: 1, usual: 5, week: { from: '2026-12-07', until: '2026-12-13', factor: 0.75 } });
    expect(reentryEffect(p, '2026-12-07')).toBe('De afgelopen twee weken deed je 1 training, met ziekte en dagen weg ertussen. Vanaf vandaag tot en met zo 13 december duren je trainingen driekwart van de gewone tijd. Bovenlichaam A komt naar vandaag, de Herstelwandeling naar di 8 december.');
  });

  it('as advice on Vandaag, with Akkoord via its own proposal; without Akkoord the duration does not change', () => {
    const advice = computeAdvice(adviceInputs({ plannedSessions: plan, logs, illnessEpisodes: ill, leave, asOf: '2026-12-07' }));
    expect(advice.find((a) => a.ruleId === 'REENTRY')?.reentry).toEqual({ from: '2026-12-07', until: '2026-12-13', factor: 0.75 });
    // No proposal to repeat the week of the holiday.
    expect(advice.some((a) => a.ruleId === 'REPEAT-WEEK')).toBe(false);
  });

  it('the setting: half, or do not propose', () => {
    expect(proposeReentry(input({ choice: 'half' }))?.week.factor).toBe(0.5);
    expect(proposeReentry(input({ choice: 'off' }))).toBeUndefined();
    expect(resolveReentry(undefined)).toBe('three_quarters');
    expect(resolveReentry('altijd')).toBe('three_quarters');
  });

  // The whole first week after coming back, with the same id, and the window starts on the day that you see it. After
  // that week it no longer comes when you trained since. Who did nothing yet is still in the same pause and keeps the
  // proposal.
  it('the whole first week after return, with the same id, the window from today, and not while you are still away', () => {
    expect(proposeReentry(input({ today: '2026-12-09' }))).toBeDefined();
    expect(proposeReentry(input({ today: '2026-12-10' }))).toMatchObject({ id: 'reentry:2026-12-07', week: { from: '2026-12-10', until: '2026-12-16' } });
    expect(proposeReentry(input({ today: '2026-12-13' }))).toMatchObject({ id: 'reentry:2026-12-07', week: { from: '2026-12-13', until: '2026-12-19' } });
    const trainedBack = [...logs, loose('tpl_easy_run', '2026-12-08', 30)];
    expect(proposeReentry(input({ today: '2026-12-14', logs: trainedBack }))).toBeUndefined();
    expect(proposeReentry(input({ today: '2026-12-14' }))).toMatchObject({ id: 'reentry:2026-12-07', week: { from: '2026-12-14', until: '2026-12-20' } });
    expect(proposeReentry(input({ today: '2026-12-05' }))).toBeUndefined();
  });

  it('Liever niet: not again for this return; Akkoord: not double', () => {
    expect(proposeReentry(input({ respondedIds: new Set(['reentry:2026-12-07']) }))).toBeUndefined();
    expect(proposeReentry(input({ weeks: [{ from: '2026-12-07', until: '2026-12-13', factor: 0.75 }] }))).toBeUndefined();
  });

  it('back in the middle of a block, in the middle of the week: seven days from the day back', () => {
    const p = proposeReentry(input({ leavePeriods: [vacation('2026-11-30', '2026-12-08')], today: '2026-12-09' }))!;
    expect(p.week).toMatchObject({ from: '2026-12-09', until: '2026-12-15' });
  });

  it('a race within seven days after return: no proposal, the taper goes first', () => {
    const withRace = [...plan, ps('tpl_race', '2026-12-12')];
    expect(proposeReentry(input({ plannedSessions: withRace }))).toBeUndefined();
  });

  it('illness over but the build up still runs: no proposal, Weer opbouwen does it already', () => {
    // Better on Sunday the 6th after five days of illness, so building back up runs to the 14th.
    const ill5: IllnessEpisode[] = [{ id: 'z3', kind: 'below_neck', startDate: '2026-12-01', endDate: '2026-12-06' }];
    expect(proposeReentry(input({ illnessEpisodes: ill5, today: '2026-12-07' }))).toBeUndefined();
  });

  it('not during the build up after illness, and not in the first two weeks of your plan', () => {
    const lateIll: IllnessEpisode[] = [{ id: 'z2', kind: 'below_neck', startDate: '2026-12-01', endDate: '2026-12-06' }];
    expect(proposeReentry(input({ illnessEpisodes: lateIll, leavePeriods: [] }))).toBeUndefined();
    expect(proposeReentry(input({ program: { ...program, startDate: '2026-11-30' } }))).toBeUndefined();
  });

  it('two weeks of little training without a break: on Monday a proposal too', () => {
    const p = proposeReentry(input({ illnessEpisodes: [], leavePeriods: [], logs: logs.slice(0, 3) }))!;
    expect(p).toMatchObject({ cause: 'quiet', week: { from: '2026-12-07' } });
    // Enough was done, so nothing.
    const busy = plan.filter((s) => s.scheduledDate >= '2026-11-23' && s.scheduledDate < '2026-12-07' && s.templateId !== 'tpl_herstel').map((s) => done(s));
    expect(proposeReentry(input({ illnessEpisodes: [], leavePeriods: [], logs: busy }))).toBeUndefined();
  });

  it('summer time: back on the Sunday of the clock change, the seven days are right', () => {
    const autumn = [...week('2026-10-19'), ...week('2026-10-26')];
    const p = proposeReentry({
      program: { ...program, startDate: '2026-09-28' }, plannedSessions: autumn, logs: [], templates, today: '2026-10-25',
      leavePeriods: [vacation('2026-10-17', '2026-10-24')], choice: 'three_quarters', respondedIds: new Set(),
    })!;
    expect(p.week).toEqual({ from: '2026-10-25', until: '2026-10-31', factor: 0.75 });
  });

  it('after Akkoord the trainings in those seven days last three quarters, then normal again', () => {
    const scope = durationScopeFor({ reentryWeeks: [{ from: '2026-12-07', until: '2026-12-13', factor: 0.75 }] }, [], templates, program, '2026-12-07');
    const hike = templates.find((t) => t.id === 'tpl_easy_run')!;
    const plain = resolveEffectiveFullDuration(hike, '2026-12-10', program);
    const eased = withDurationScope(scope, () => resolveEffectiveFullDuration(hike, '2026-12-10', program));
    const after = withDurationScope(scope, () => resolveEffectiveFullDuration(hike, '2026-12-14', program));
    expect(eased).toBe(Math.max(15, Math.round((plain * 0.75) / 5) * 5));
    expect(after).toBe(resolveEffectiveFullDuration(hike, '2026-12-14', program));
  });

  it('an old or damaged backup: without an entry everything calculates as always, a broken row drops', () => {
    expect(reentryAdjustments(undefined)).toEqual([]);
    expect(reentryAdjustments([{ from: 'gisteren', until: '2026-12-13', factor: 0.75 }, { from: '2026-12-07', until: '2026-12-13', factor: 9 }])).toEqual([]);
    const counter = { n: 0 };
    const old = cleanSettings({ restDay: 1 }, counter);
    expect(old && 'reentryWeeks' in old).toBe(false);
    const mixed = cleanSettings({ reentryWeeks: [{ from: '2026-12-07', until: '2026-12-13', factor: 0.75 }, { from: 'x' }] }, counter);
    expect(mixed?.reentryWeeks).toEqual([{ from: '2026-12-07', until: '2026-12-13', factor: 0.75 }]);
  });
});

describe('L: the streak on Je stand does not break on a vacation', () => {
  afterEach(() => vi.useRealTimers());

  it('a vacation across the week boundary counts as neutral, free days do not', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T09:00:00+01:00'));
    const two = [...week('2026-11-23'), ...week('2026-11-30')];
    const logs = two.filter((s) => s.scheduledDate < '2026-11-27' && s.templateId !== 'tpl_herstel').map((s) => done(s));
    const templateById = new Map(templates.map((t) => [t.id, t]));
    const loggedIds = new Set(logs.map((l) => l.plannedSessionId));
    const streak = (periods: LeavePeriod[]) => computeCurrentStreak(two, logs, {
      templateById, programStart: program.startDate,
      leftOut: leftOutOfCount(two, [], undefined, '2026-12-08', program.startDate, { periods, templates, loggedIds }),
    });
    const away = streak([vacation('2026-11-27', '2026-12-06')]);
    const free = streak([vacation('2026-11-27', '2026-12-06', 'free_days')]);
    expect(away).toBeGreaterThan(0);
    expect(free).toBe(0);
  });
});

describe('round 2: one id per return, one race protection, limits', () => {
  const plan = [...week('2026-11-16'), ...week('2026-11-23'), ...week('2026-11-30'), ...week('2026-12-07'), ...week('2026-12-14')];
  const base = (over: Partial<ReentryInputs>): ReentryInputs => ({
    program, plannedSessions: plan, logs: [], templates, today: '2026-12-04', choice: 'three_quarters', respondedIds: new Set(), ...over,
  });

  it.each([['vrijdag', '2026-11-30', '2026-12-03', '2026-12-04'], ['zondag', '2026-11-30', '2026-12-05', '2026-12-06']])('back on %s, Liever niet: on Monday the same proposal does not come back with another id', (_, start, end, back) => {
    const leave = [vacation(start, end)];
    const first = proposeReentry(base({ leavePeriods: leave, today: back }))!;
    expect(first.id).toBe(`reentry:${back}`);
    const responded = new Set([first.id]);
    expect(proposeReentry(base({ leavePeriods: leave, today: back, respondedIds: responded }))).toBeUndefined();
    expect(proposeReentry(base({ leavePeriods: leave, today: '2026-12-07', respondedIds: responded }))).toBeUndefined();
    expect(proposeReentry(base({ leavePeriods: leave, today: '2026-12-08', respondedIds: responded }))).toBeUndefined();
  });

  it('a race on day 7 from the return protects, on day 8 not; also a race that is only a goal', () => {
    const leave = [vacation('2026-11-30', '2026-12-06')];
    const at = (d: number) => [...plan, ps('tpl_race', addDays('2026-12-07', d))];
    expect(proposeReentry(base({ leavePeriods: leave, today: '2026-12-07', plannedSessions: at(7) }))).toBeUndefined();
    expect(proposeReentry(base({ leavePeriods: leave, today: '2026-12-07', plannedSessions: at(8) }))).toBeDefined();
    const goal = { goalId: 'g', name: '10 km', raceDate: '2026-12-14', blockStart: '2026-11-16', raceWeek: '2026-12-14' };
    expect(proposeReentry(base({ leavePeriods: leave, today: '2026-12-07', raceGoals: [goal] }))).toBeUndefined();
    expect(proposeReentry(base({ leavePeriods: leave, today: '2026-12-07', raceGoals: [{ ...goal, raceDate: '2026-12-15' }] }))).toBeDefined();
  });

  // A short holiday with the last run just before it is no long pause, so the number of trainings counts. A pause of
  // more than seven days since your last training always gives a proposal.
  it('the limit of little training: 3 of 5 done gives a proposal, 4 does not', () => {
    const leave = [vacation('2026-12-03', '2026-12-06')];
    const runs = (n: number) => Array.from({ length: n }, (_, i) => loose('tpl_easy_run', addDays('2026-11-29', i)));
    expect(proposeReentry(base({ leavePeriods: leave, today: '2026-12-07', logs: runs(3) }))).toBeDefined();
    expect(proposeReentry(base({ leavePeriods: leave, today: '2026-12-07', logs: runs(4) }))).toBeUndefined();
  });

  it('two weeks of little training without a break: at most once per three weeks', () => {
    const asked = new Set(['reentry:2026-11-30']);
    expect(proposeReentry(base({ today: '2026-12-07' }))).toBeDefined();
    expect(proposeReentry(base({ today: '2026-12-07', respondedIds: asked }))).toBeUndefined();
    expect(proposeReentry(base({ today: '2026-12-14', respondedIds: asked }))).toBeUndefined();
    expect(proposeReentry(base({ today: '2026-12-21', respondedIds: asked, plannedSessions: [...plan, ...week('2026-12-21')] }))).toBeDefined();
  });

  it.each([[7, false], [8, true]])('catching up with a race on day %i: advice %s', (day, shown) => {
    const longRun = ps('tpl_long_run', '2027-01-03');
    const restDay = ps('tpl_herstel', '2027-01-04');
    const race = ps('tpl_race', addDays('2027-01-04', day));
    const advice = computeAdvice(adviceInputs({ plannedSessions: [longRun, restDay, race], asOf: '2027-01-04' }));
    expect(advice.some((a) => a.ruleId === 'MISSED-CATCH-UP')).toBe(shown);
  });

  it('rest day swap and a skipped key training: not in the week before a race', () => {
    // Nothing yesterday, rest today and a training tomorrow gives REST-SWAP. The skipped long run of yesterday gives
    // SKIPPED-KEY-TO-REST.
    const rest = ps('tpl_herstel', '2027-01-04');
    const tomorrow = ps('tpl_easy_run', '2027-01-05');
    const skipped = ps('tpl_long_run', '2027-01-03', { status: 'skipped' });
    const race = ps('tpl_race', '2027-01-10');
    // Without logs the return after a break sees two silent weeks and goes before catching up. This is about catching
    // up itself.
    const rules = (withRace: boolean) => computeAdvice(adviceInputs({ plannedSessions: [rest, tomorrow, skipped, ...(withRace ? [race] : [])], asOf: '2027-01-04', reentry: { choice: 'off' } })).map((a) => a.ruleId);
    expect(rules(false).some((r) => r === 'REST-SWAP' || r === 'SKIPPED-KEY-TO-REST')).toBe(true);
    expect(rules(true).some((r) => r === 'REST-SWAP' || r === 'SKIPPED-KEY-TO-REST')).toBe(false);
  });

  it('Niets doen: no line about lapsed either', () => {
    const run = ps('tpl_easy_run', '2026-12-01');
    const leave = [vacation('2026-11-30', '2026-12-06')];
    expect(planMissed(missedInput({ plannedSessions: [run], leavePeriods: leave, today: '2026-12-02' })).lapsed).toBeDefined();
    expect(planMissed(missedInput({ plannedSessions: [run], leavePeriods: leave, today: '2026-12-02', settings: { ...MISSED_ADVICE, choice: 'off' } })).lapsed).toBeUndefined();
  });

  it('Week: a past training on a vacation day is neutral, not missed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T09:00:00+01:00'));
    const run = ps('tpl_easy_run', '2026-12-03');
    expect(deriveSessionStatus(run, []).status).toBe('missed');
    expect(deriveSessionStatus(run, [], false, { leave: [vacation('2026-11-30', '2026-12-06')], templates }).status).toBe('away');
    expect(deriveSessionStatus(run, [], false, { leave: [vacation('2026-11-30', '2026-12-06', 'free_days')], templates }).status).toBe('missed');
    expect(deriveSessionStatus(run, [done(run)], false, { leave: [vacation('2026-11-30', '2026-12-06')], templates }).status).toBe('completed');
    vi.useRealTimers();
  });
});

describe('the limit of three weeks counts for the proposal, not for a cause', () => {
  const plan = [...week('2026-11-09'), ...week('2026-11-16'), ...week('2026-11-23'), ...week('2026-11-30'), ...week('2026-12-07'), ...week('2026-12-14')];
  const early: Program = { ...program, startDate: '2026-10-05' };
  const leave = [vacation('2026-11-16', '2026-11-23')];
  const input = (over: Partial<ReentryInputs>): ReentryInputs => ({
    program: early, plannedSessions: plan, logs: [], templates, today: '2026-12-09', leavePeriods: leave, choice: 'three_quarters', respondedIds: new Set(), ...over,
  });

  it('vacation back on Tuesday 24 November, Liever niet: Wednesday 9 December (day 15) no new proposal', () => {
    expect(proposeReentry(input({ today: '2026-11-24' }))?.id).toBe('reentry:2026-11-24');
    // Without an earlier answer the cause is still the holiday, and the Monday asks.
    expect(proposeReentry(input({}))).toBeDefined();
    expect(proposeReentry(input({ respondedIds: new Set(['reentry:2026-11-24']) }))).toBeUndefined();
  });

  it('Akkoord after illness, Monday 15 days later: no new proposal', () => {
    // Ill from the 18th to the 22nd, with an accepted return from Sunday the 22nd. Monday the 7th is day 15.
    const ill: IllnessEpisode[] = [{ id: 'z', kind: 'below_neck', startDate: '2026-11-18', endDate: '2026-11-22' }];
    const weeks = [{ from: '2026-11-22', until: '2026-11-28', factor: 0.75 }];
    const at = (today: string, over: Partial<ReentryInputs> = {}) => proposeReentry(input({ today, leavePeriods: [], illnessEpisodes: ill, ...over }));
    expect(at('2026-12-07')).toMatchObject({ cause: 'ill' });
    expect(at('2026-12-07', { weeks })).toBeUndefined();
    // Three weeks after the previous return it may come again.
    expect(at('2026-12-14', { weeks })?.id).toBe('reentry:2026-12-14');
  });
});

describe('the word gemist, per sentence', () => {
  const sessions = week('2026-11-23');
  const review = buildWeekReview({ weekStart: '2026-11-23', plannedSessions: sessions, logs: [], templates, program, planChangeLog: [], asOf: '2026-11-30' })!;

  it('the week review, the highlights and the repeat week say gemist, never liggen', () => {
    expect(review.advice[0]).toMatch(/^5 trainingen gemist\./);
    const highlight = weekHighlights(review).find((h) => h.icon === 'week')!;
    expect(highlight.text).toMatch(/ gemist\. /);
    expect(highlight.text).not.toMatch(/liggen/);
    const glance = attentionLines(review).find((l) => l.key === 'missed')!;
    expect(glance.label).toBe('Gemist');
    expect(glance.value).not.toMatch(/liggen/);
    const verdict = { fellShort: true, fewDone: true, keyMissed: true, share: 0 };
    expect(shortfallSentence({ id: 'x', weekStart: '2026-11-30', previousWeek: '2026-11-23', done: 0, planned: 5, verdict, missedKey: ['Bergtocht'] })).toBe('Vorige week deed je 0 van de 5 trainingen, en de bergtocht heb je gemist.');
    expect(shortfallSentence({ id: 'x', weekStart: '2026-11-30', previousWeek: '2026-11-23', done: 4, planned: 5, verdict: { ...verdict, fewDone: false }, missedKey: ['Bergtocht'] })).toBe('Vorige week miste je de bergtocht, de belangrijkste training van de geplande week.');
  });
});

describe('the gentle entry in Week: Aangepast door ASCEND', () => {
  it('after Akkoord every training of those seven days is in it as shorter, with the entry to put back', () => {
    const sessions = week('2026-12-07');
    const w = { from: '2026-12-07', until: '2026-12-13', factor: 0.75 };
    const at = '2026-12-07T07:00:00.000Z';
    const proposal = { id: 'p-r', trigger: 'reentry_planned' as const, issue: 'Rustiger instap', changes: [], alternatives: [], consequences: 'x', explanation: 'x', createdAt: at, resolvedAt: at, resolution: 'accepted' as const };
    expect(weekAdjustments([proposal], sessions, templates, '2026-12-07', '2026-12-08')).toEqual([]);
    const rows = weekAdjustments([proposal], sessions, templates, '2026-12-07', '2026-12-08', [w]);
    expect(rows.map((r) => r.what)).toEqual(['korter op di 8', 'korter op wo 9', 'korter op do 10', 'korter op za 12', 'korter op zo 13']);
    expect(rows.every((r) => r.reentry?.from === '2026-12-07' && r.how === 'akkoord' && r.at === at)).toBe(true);
    // Another week gives nothing.
    expect(weekAdjustments([proposal], week('2026-12-14'), templates, '2026-12-14', '2026-12-15', [w])).toEqual([]);
  });
});

describe('sick in Week: lapsed, never missed', () => {
  it('a day within the illness is lapsed, the days before the report stay missed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-27T09:00:00+01:00'));
    const ill: IllnessEpisode[] = [{ id: 'z', kind: 'below_neck', startDate: '2026-11-24' }];
    const days = week('2026-11-23');
    const status = (s: PlannedSession) => deriveSessionStatus(s, [], templates.find((t) => t.id === s.templateId)?.type === 'recovery', { illness: ill }).status;
    expect(days.map((s) => [s.scheduledDate, status(s)])).toEqual([
      ['2026-11-23', 'rest'], ['2026-11-24', 'away'], ['2026-11-25', 'away'], ['2026-11-26', 'away'], ['2026-11-28', 'planned'], ['2026-11-29', 'planned'],
    ]);
    // The line in Week about missed trainings counts this way: only what was before the illness.
    const early = ps('tpl_easy_run', '2026-11-20');
    expect(deriveSessionStatus(early, [], false, { illness: ill }).status).toBe('missed');
    expect(days.filter((s) => status(s) === 'missed')).toEqual([]);
    // The day row says vervallen.
    expect(rowExtra({ lapsed: true })).toEqual({ text: 'vervallen', warn: false });
    vi.useRealTimers();
  });
});

// Week, the weekly review and the card Vervallen on Vandaag read the same derivation (`isPausedDay`). Ill from Friday
// the 13th, seen on Sunday.
describe('sick from 13 November: Vandaag and Week say the same', () => {
  const ill: IllnessEpisode[] = [{ id: 'z13', kind: 'below_neck', startDate: '2026-11-13' }];
  const long = ps('tpl_long_run', '2026-11-08');
  const upper = ps('tpl_upper_a', '2026-11-10');
  const legs = ps('tpl_lower_a', '2026-11-11');
  const easy = ps('tpl_easy_run', '2026-11-12');
  const hills = ps('tpl_hill_intervals', '2026-11-14');
  const hike = ps('tpl_mountain_hike', '2026-11-15');
  const all = [long, upper, legs, easy, hills, hike];
  afterEach(() => vi.useRealTimers());
  const at = (iso: string) => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${iso}T09:00:00+01:00`)); };

  it('Week: Tue 10, Wed 11 and Thu 12 missed, Sat 14 lapsed; the card names only Sat 14', () => {
    at('2026-11-15');
    const status = (s: PlannedSession) => deriveSessionStatus(s, [], false, { illness: ill }).status;
    expect(all.map((s) => [s.scheduledDate, status(s)])).toEqual([
      ['2026-11-08', 'missed'], ['2026-11-10', 'missed'], ['2026-11-11', 'missed'], ['2026-11-12', 'missed'], ['2026-11-14', 'away'], ['2026-11-15', 'today'],
    ]);
    const plan = planMissed(missedInput({ plannedSessions: all, illnessEpisodes: ill, today: '2026-11-15' }));
    expect(plan.item).toBeUndefined();
    expect(plan.lapsed?.sessions.map((m) => m.session.id)).toEqual([hills.id]);
    expect(lapsedLine(plan.lapsed!.kind, plan.lapsed!.sessions)).toBe('Heuvelintervallen van zaterdag 14 november vervalt: je meldde ziekte. Inhalen hoeft niet.');
    // Every day on the card is Vervallen in Week, and the other way round.
    for (const m of plan.lapsed!.sessions) expect(status(m.session)).toBe('away');
    expect(all.filter((s) => status(s) === 'away').map((s) => s.id)).toEqual(plan.lapsed!.sessions.map((m) => m.session.id));
  });

  it('the week review names the same days missed as Week', () => {
    at('2026-11-15');
    const review = buildWeekReview({ weekStart: '2026-11-09', plannedSessions: all, logs: [], templates, program: { ...program, startDate: '2026-11-02' }, planChangeLog: [], asOf: '2026-11-15', illnessEpisodes: ill })!;
    expect(review.missedTemplateIds).toEqual(['tpl_upper_a', 'tpl_lower_a', 'tpl_easy_run']);
    expect(review.advice[0]).toMatch(/^3 trainingen gemist\./);
  });

  it('the date limit: the day before the report not on the card, the first sick day is, today not yet', () => {
    const ill12: IllnessEpisode[] = [{ id: 'z12', kind: 'below_neck', startDate: '2026-11-12' }];
    const plan = planMissed(missedInput({ plannedSessions: all, illnessEpisodes: ill12, today: '2026-11-14' }));
    expect(plan.lapsed?.sessions.map((m) => m.session.scheduledDate)).toEqual(['2026-11-12']);
    // On the day of reporting the illness, no day of it is past yet, so there is no line.
    expect(planMissed(missedInput({ plannedSessions: all, illnessEpisodes: ill, today: '2026-11-13' })).lapsed).toBeUndefined();
    // A day within the illness with a log is not on it.
    expect(planMissed(missedInput({ plannedSessions: all, logs: [done(hills)], illnessEpisodes: ill, today: '2026-11-15' })).lapsed).toBeUndefined();
  });

  it('an ended illness: the end day is lapsed, the day after missed', () => {
    at('2026-11-17');
    const ended: IllnessEpisode[] = [{ id: 'z', kind: 'below_neck', startDate: '2026-11-12', endDate: '2026-11-14' }];
    const sun = ps('tpl_mountain_hike', '2026-11-15');
    expect(deriveSessionStatus(hills, [], false, { illness: ended }).status).toBe('away');
    expect(deriveSessionStatus(sun, [], false, { illness: ended }).status).toBe('missed');
    expect(leftOutOfCount([hills, sun], [], ended, '2026-11-17', undefined, { periods: undefined, loggedIds: new Set() })(hills.id)).toBe(true);
    expect(leftOutOfCount([hills, sun], [], ended, '2026-11-17', undefined, { periods: undefined, loggedIds: new Set() })(sun.id)).toBe(false);
  });
});

describe('a training you did on a sick day anyway counts', () => {
  const ill: IllnessEpisode[] = [{ id: 'z', kind: 'above_neck', startDate: '2026-11-10' }];
  afterEach(() => vi.useRealTimers());

  it('logged on a sick day stays completed, with illness in the context', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-13T09:00:00+01:00'));
    const run = ps('tpl_easy_run', '2026-11-12');
    expect(deriveSessionStatus(run, [done(run)], false, { illness: ill }).status).toBe('completed');
    expect(deriveSessionStatus(run, [], false, { illness: ill }).status).toBe('away');
  });

  it('the ring in Week: 1 of 1, not 0 of 0; what you did not do stays out', () => {
    const run = ps('tpl_easy_run', '2026-11-12');
    const legs = ps('tpl_lower_a', '2026-11-11');
    const logs = [done(run)];
    const byId = new Map(templates.map((t) => [t.id, t]));
    const leftOut = leftOutOfCount([run, legs], [], ill, '2026-11-13', undefined, { periods: undefined, loggedIds: new Set(logs.map((l) => l.plannedSessionId)) });
    expect(weekProgress([run, legs], logs, byId, leftOut)).toEqual({ done: 1, total: 1 });
  });

  it('the week review counts it as done, not as extra', () => {
    const run = ps('tpl_easy_run', '2026-11-12');
    const review = buildWeekReview({ weekStart: '2026-11-09', plannedSessions: [run], logs: [done(run)], templates, program: { ...program, startDate: '2026-11-02' }, planChangeLog: [], asOf: '2026-11-16', illnessEpisodes: ill })!;
    expect(review.done).toBe(1);
    expect(review.extraLogged).toBe(0);
  });

  it('the streak counts it; a sick day without a log stays neutral', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-13T20:00:00+01:00'));
    const before = ps('tpl_upper_a', '2026-11-09');
    const legs = ps('tpl_lower_a', '2026-11-11');
    const run = ps('tpl_easy_run', '2026-11-12');
    const ctx = { templateById: new Map(templates.map((t) => [t.id, t])), illnessEpisodes: ill };
    expect(computeCurrentStreak([before, legs, run], [done(before), done(run)], ctx)).toBe(2);
    expect(computeCurrentStreak([before, legs, run], [done(before)], ctx)).toBe(1);
  });
});

describe('every caller that shows a past day passes the break along', () => {
  it('Week and WeekPlanner pass illness and leave to deriveSessionStatus', () => {
    // The card in Week counts with `missedInWeek`, which passes the same pause.
    for (const src of [weekPage, weekPlanner]) {
      const calls = src.match(/deriveSessionStatus\([^;]*?\)\.status|deriveSessionStatus\([^;]*?\);|missedInWeek\([^;]*?\}\)/g) ?? [];
      expect(calls.length).toBeGreaterThan(0);
      for (const c of calls) expect(c).toMatch(/illness:/);
      for (const c of calls) expect(c).toMatch(/leave/);
    }
  });
});

describe('edges of the card Vervallen and the entry', () => {
  const hills = ps('tpl_hill_intervals', '2026-11-14');
  const legs = ps('tpl_lower_a', '2026-11-13');

  it('reported sick on 13, better on 14, today 15: no card, the break no longer runs', () => {
    const ended: IllnessEpisode[] = [{ id: 'z', kind: 'below_neck', startDate: '2026-11-13', endDate: '2026-11-14' }];
    const plan = planMissed(missedInput({ plannedSessions: [legs, hills], illnessEpisodes: ended, today: '2026-11-15' }));
    expect(plan.lapsed).toBeUndefined();
  });

  it('reported better on today itself: the days within the illness are still on the card', () => {
    const better: IllnessEpisode[] = [{ id: 'z', kind: 'below_neck', startDate: '2026-11-13', endDate: '2026-11-15' }];
    const plan = planMissed(missedInput({ plannedSessions: [legs, hills], illnessEpisodes: better, today: '2026-11-15' }));
    expect(plan.lapsed?.kind).toBe('ill');
    expect(plan.lapsed?.sessions.map((m) => m.session.id)).toEqual([legs.id, hills.id]);
  });

  it('putting the entry back and undoing again: the row keeps the time of the original Akkoord', () => {
    const sessions = week('2026-12-07');
    const w = { from: '2026-12-07', until: '2026-12-13', factor: 0.75 };
    const accept = '2026-12-06T09:00:00.000Z';
    const proposal = { id: 'p-r', trigger: 'reentry_planned' as const, issue: 'Rustiger instap', changes: [], alternatives: [], consequences: 'x', explanation: 'x', createdAt: accept, resolvedAt: accept, resolution: 'accepted' as const };
    // Put back and undone at once, before the first day of the return.
    const undone = reentryUndoneRecord('r-undo', w, '2026-12-06T19:00:00.000Z');
    const revert = { ...undone, id: 'r-revert', issue: 'Ongedaan gemaakt: Rustiger instap teruggezet', resolution: 'rejected' as const, revertsProposalId: undone.id, createdAt: '2026-12-06T19:01:00.000Z', resolvedAt: '2026-12-06T19:01:00.000Z' };
    const rows = weekAdjustments([proposal, undone, revert], sessions, templates, '2026-12-07', '2026-12-08', [w]);
    expect(rows.length).toBe(5);
    expect(rows.every((r) => r.at === accept)).toBe(true);
    // Also when the undo would not find what it undoes, a loose id, putting back never counts as an Akkoord.
    const loose = { ...revert, revertsProposalId: 'reentry-undo-los' };
    expect(weekAdjustments([proposal, undone, loose], sessions, templates, '2026-12-07', '2026-12-08', [w]).every((r) => r.at === accept)).toBe(true);
  });
});
