// The day after a race there is no catch-up advice and no question about a training of the taper. It does not count as
// missed either, and the recovery week is not caught up. The race is on Sunday the 14th.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { MISSED_ADVICE, planMissed, type MissedInput } from './missedTraining';
import { deriveSessionStatus } from '../history/sessionStatus';
import { leftOutOfCount } from './weekLogs';
import { buildWeekReview } from './weekReview';
import { afterRaceGuard, isTaperDay, raceDatesOf } from '../goals/raceWindow';
import { strengthAdvice } from '../today/adviceLoad';
import { weekLoss } from './fullWeek';
import restDayBackSrc from './restDayBack.ts?raw';
import weekdayPattern from '../../components/week/WeekdayPatternLine.tsx?raw';
import { addDays, mondayOfWeek } from '../../utils/dates';
import weekPage from '../../pages/Week.tsx?raw';
import weekPlanner from '../../components/week/WeekPlanner.tsx?raw';
import standingData from '../../components/goals/standing/useStandingData.ts?raw';
import season from '../../components/planning/SeasonOverview.tsx?raw';
import type { TrainingGoal } from '../../models/goals';
import { planPass } from '../planning/planPass';
import { afterGoalWindows } from '../running/afterGoalWindows';
import { buildClosing } from '../goals/goalClosing';
import { closingRecoveries } from '../goals/goalClosingState';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';

const { templates, program: base } = buildDefaultProgramData();
const program: Program = { ...base, startDate: '2026-12-21' };

let n = 0;
const ps = (templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id: `r${++n}-${scheduledDate}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0, ...over,
});
const done = (s: PlannedSession, minutes = 40): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: templates.find((t) => t.id === s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: minutes, source: 'manual',
} as SessionLog);

const RACE = '2027-02-28';
// The taper, Monday 8 to Saturday the 13th: the strength training was done, the tempo run and the easy run were not.
const taperRest = ps('tpl_herstel', '2027-02-22');
const upper = ps('tpl_upper_a', '2027-02-23');
const tempo = ps('tpl_tempo_run', '2027-02-24');
const easy = ps('tpl_easy_run', '2027-02-26');
const race = ps('tpl_race', RACE);
// The recovery week, Monday 15 to Sunday the 21st: an easy run on Wednesday and the long run on Saturday.
const recRest = ps('tpl_herstel', '2027-03-01');
const recEasy = ps('tpl_easy_run', '2027-03-03');
const recLong = ps('tpl_long_run', '2027-03-06');
const plan = [taperRest, upper, tempo, easy, race, recRest, recEasy, recLong];
const withoutRace = plan.filter((s) => s.id !== race.id);
const logs = [done(upper, 45), done(race, 50)];

function adviceInputs(over: Partial<AdviceInputs>): AdviceInputs {
  return { logs, plannedSessions: plan, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: RACE, ...over };
}
const missedInput = (over: Partial<MissedInput>): MissedInput => ({ plannedSessions: plan, logs, templates, today: RACE, settings: MISSED_ADVICE, memory: {}, ...over });
const catchUp = (asOf: string, over: Partial<AdviceInputs> = {}) => computeAdvice(adviceInputs({ asOf, ...over })).filter((a) => a.ruleId === 'MISSED-CATCH-UP' || a.ruleId === 'SKIPPED-KEY-TO-REST');

describe('the window around a race', () => {
  const races = raceDatesOf(plan, templates);

  it('a race is a planned session with the role race; a skipped race does not count', () => {
    expect(races).toEqual([RACE]);
    expect(raceDatesOf([...withoutRace, ps('tpl_race', RACE, { status: 'skipped' })], templates)).toEqual([]);
  });

  it('the taper only lapses once race day is there, and the race itself is not part of it', () => {
    expect(isTaperDay('2027-02-26', races, '2027-02-27')).toBe(false);
    expect(isTaperDay('2027-02-26', races, RACE)).toBe(true);
    expect(isTaperDay('2027-02-21', races, '2027-03-01')).toBe(true);
    expect(isTaperDay('2027-02-20', races, '2027-03-01')).toBe(false);
    expect(isTaperDay(RACE, races, '2027-03-01')).toBe(false);
  });

  it('the recovery week: the day after up to and including seven days after', () => {
    expect(afterRaceGuard(RACE, races)).toBe(false);
    expect(afterRaceGuard('2027-03-01', races)).toBe(true);
    expect(afterRaceGuard('2027-03-07', races)).toBe(true);
    expect(afterRaceGuard('2027-03-08', races)).toBe(false);
  });
});

describe('R: no catch-up advice after the race', () => {
  it('without a race there is advice about the easy run of Friday, with a race not: the day after', () => {
    expect(catchUp('2027-03-01', { plannedSessions: withoutRace }).length).toBeGreaterThan(0);
    expect(catchUp('2027-03-01')).toEqual([]);
  });

  it.each(['2027-03-01', '2027-03-03', '2027-03-05', '2027-03-07'])('on %s no catch-up advice, also not for the recovery week', (asOf) => {
    expect(catchUp(asOf)).toEqual([]);
  });

  it('the long run of the recovery week missed: on day 7 after the race nothing, on day 8 the ordinary advice again', () => {
    expect(catchUp('2027-03-07')).toEqual([]);
    const day8 = catchUp('2027-03-08');
    expect(day8.map((a) => a.ruleId)).toEqual(['MISSED-CATCH-UP']);
    expect(day8[0].proposal?.changes.map((c) => c.plannedSessionId)).toEqual([recLong.id]);
  });

  it('the recovery of a closed goal (also 14 days after a trek) keeps the catch-up advice silent after day 7 too', () => {
    const closingRecoveries = [{ from: '2027-03-01', noHardUntil: '2027-03-07', until: '2027-03-14' }];
    expect(catchUp('2027-03-08', { closingRecoveries })).toEqual([]);
    expect(catchUp('2027-03-01', { plannedSessions: withoutRace, closingRecoveries })).toEqual([]);
  });

  it('a window that started later (Liever niet on linking) still does not bring back a training from the taper', () => {
    const declinedOn = { [`watch|${easy.id}`]: '2027-03-07' };
    const day8 = catchUp('2027-03-08', { missedLink: { on: true, declined: [`watch|${easy.id}`], declinedOn } });
    expect(day8.flatMap((a) => (a.proposal?.changes ?? []).map((c) => c.plannedSessionId))).not.toContain(easy.id);
  });

  it('a skipped key training in the recovery week does not go to a rest day', () => {
    const long = ps('tpl_long_run', '2027-03-01', { status: 'skipped' });
    const rest = ps('tpl_herstel', '2027-03-02');
    const plain = [long, rest];
    expect(computeAdvice(adviceInputs({ plannedSessions: plain, logs: [], asOf: '2027-03-01' })).some((a) => a.ruleId === 'SKIPPED-KEY-TO-REST')).toBe(true);
    expect(computeAdvice(adviceInputs({ plannedSessions: [...plain, race], logs: [done(race)], asOf: '2027-03-01' })).some((a) => a.ruleId === 'SKIPPED-KEY-TO-REST')).toBe(false);
  });
});

describe('R: no question "Niet gedaan?" about the taper', () => {
  it('without a race the question about the easy run, with a race not: the day after', () => {
    expect(planMissed(missedInput({ plannedSessions: withoutRace, today: '2027-03-01' })).item?.session.id).toBe(easy.id);
    expect(planMissed(missedInput({ today: '2027-03-01' })).item).toBeUndefined();
  });

  it('three days after and a week after: no question about the taper', () => {
    expect(planMissed(missedInput({ plannedSessions: plan.filter((s) => s.id !== recEasy.id), today: '2027-03-03' })).item).toBeUndefined();
    expect(planMissed(missedInput({ plannedSessions: plan.filter((s) => s.id !== recEasy.id && s.id !== recLong.id), today: '2027-03-07' })).item).toBeUndefined();
  });

  it('Zelf overslaan puts no training from the taper on skipped', () => {
    expect(planMissed(missedInput({ today: '2027-03-01', settings: { ...MISSED_ADVICE, choice: 'auto' } })).autoSkip).toEqual([]);
  });

  it('a training from the recovery week does get the question: that is not catching up', () => {
    expect(planMissed(missedInput({ today: '2027-03-05' })).item?.session.id).toBe(recEasy.id);
  });

  it('a log from your watch may still be linked to a training from the taper', () => {
    const watch = { id: 'watch', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2027-02-27', completedAt: '2027-02-27T08:00:00.000Z', variant: 'full', durationMinutes: 40, source: 'garmin', externalId: 'garmin:1' } as SessionLog;
    const item = planMissed(missedInput({ logs: [...logs, watch], today: '2027-03-01' })).item;
    expect(item?.kind).toBe('link');
    expect(item?.session.id).toBe(easy.id);
  });
});

describe('R: the taper does not count as missed', () => {
  afterEach(() => vi.useRealTimers());
  const races = raceDatesOf(plan, templates);
  const at = (day: string) => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${day}T09:00:00+01:00`)); };

  it('Week: missed before the race, from race day Vervallen; a done training stays done', () => {
    at('2027-02-27');
    expect(deriveSessionStatus(easy, logs, false, { races }).status).toBe('missed');
    at(RACE);
    expect(deriveSessionStatus(easy, logs, false, { races }).status).toBe('away');
    for (const day of ['2027-03-01', '2027-03-03', '2027-03-07']) {
      at(day);
      expect(deriveSessionStatus(tempo, logs, false, { races }).status).toBe('away');
      expect(deriveSessionStatus(tempo, logs, false, {}).status).toBe('missed');
      expect(deriveSessionStatus(upper, logs, false, { races }).status).toBe('completed');
    }
  });

  it('the recovery week itself stays missed if you did not do it', () => {
    at('2027-03-05');
    expect(deriveSessionStatus(recEasy, logs, false, { races }).status).toBe('missed');
  });

  it('the count: not done from the taper does not count, done does', () => {
    const loggedIds = new Set(logs.map((l) => l.plannedSessionId));
    const out = leftOutOfCount(plan, [], undefined, '2027-03-01', program.startDate, { periods: undefined, loggedIds, races });
    expect(out(tempo.id)).toBe(true);
    expect(out(easy.id)).toBe(true);
    expect(out(upper.id)).toBe(false);
    expect(out(race.id)).toBe(false);
    expect(out(recEasy.id)).toBe(false);
    expect(leftOutOfCount(plan, [], undefined, '2027-02-27', program.startDate, { periods: undefined, loggedIds, races })(easy.id)).toBe(false);
  });

  it('the week review of the taper: no missed trainings, the race and the strength training done', () => {
    const review = (sessions: PlannedSession[]) => buildWeekReview({ weekStart: '2027-02-22', plannedSessions: sessions, logs, templates, program, planChangeLog: [], asOf: '2027-03-01' })!;
    expect(review(withoutRace).missed).toHaveLength(2);
    const after = review(plan);
    expect(after.missed).toEqual([]);
    expect(after.done).toBe(2);
    expect(after.planned).toBe(2);
  });

  it('a week after the race no longer changes the review of the taper', () => {
    const review = buildWeekReview({ weekStart: '2027-02-22', plannedSessions: plan, logs, templates, program, planChangeLog: [], asOf: addDays(RACE, 7) })!;
    expect(review.missed).toEqual([]);
  });

  it('every screen that shows missed passes the races along', () => {
    expect(weekPage).toMatch(/raceDatesOf\(/);
    // After the races the draft of Forge, the start of the program and the merged trainings may follow.
    expect(weekPage).toMatch(/illness: settings\.illnessEpisodes, races(, openDraft: openDraftId)?(, programStart: program\?\.startDate)?(, merged)? \}/);
    expect(weekPlanner).toMatch(/illness: illnessEpisodes, races(, openDraft: openDraftId)?(, programStart: program\?\.startDate)?(, merged)? \}/);
    expect(weekPlanner).toMatch(/illness: settings\.illnessEpisodes, races(, openDraft: openDraftId)?(, programStart: program\?\.startDate)?(, merged)? \}/);
    expect(weekPage).toMatch(/loggedIds: new Set\(sessionLogs\.map\(\(l\) => l\.plannedSessionId\)\), races(, openDraft: openDraftId)? \}\)\);/);
    expect(weekPlanner).toMatch(/races=\{races\}/);
    expect(standingData).toMatch(/races: raceDatesOf\(/);
    expect(season).toMatch(/races: raceDatesOf\(/);
  });
});

describe('round 2: every voice, and an answer on the race folds nothing back', () => {
  afterEach(() => vi.useRealTimers());
  const at = (day: string) => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${day}T09:00:00+01:00`)); };

  it('TEST-MAKE-ROOM: a test run from the taper gets no catch-up proposal after the race', () => {
    const test = ps('tpl_test_run', '2027-02-25');
    const sessions = [taperRest, upper, test, race, recRest, recEasy, recLong];
    const room = (list: PlannedSession[], asOf: string) => computeAdvice(adviceInputs({ plannedSessions: list, asOf })).filter((a) => a.ruleId === 'TEST-MAKE-ROOM');
    expect(room(sessions.filter((s) => s.id !== race.id), '2027-03-01').length).toBeGreaterThan(0);
    // The race day itself: the recovery week only starts tomorrow, and the taper alone holds the test back.
    for (const day of [RACE, '2027-03-01', '2027-03-03', '2027-03-07']) expect(room(sessions, day)).toEqual([]);
  });

  it('TEST-MAKE-ROOM: a test run missed in the recovery week itself is not caught up', () => {
    const test = ps('tpl_test_run', '2027-03-02');
    const sessions = [race, test, recEasy, recLong];
    const room = (list: PlannedSession[], asOf: string) => computeAdvice(adviceInputs({ plannedSessions: list, asOf })).filter((a) => a.ruleId === 'TEST-MAKE-ROOM');
    expect(room(sessions.filter((s) => s.id !== race.id), '2027-03-04').length).toBeGreaterThan(0);
    expect(room(sessions, '2027-03-04')).toEqual([]);
  });

  it('Niet gedaan with the moment on race day itself: the race counts', () => {
    const sameDay = { ...race, status: 'skipped' as const, lock: { by: 'user' as const, at: '2027-02-28T20:30:00+01:00' } };
    expect(raceDatesOf([sameDay], templates)).toEqual([RACE]);
    const dayBefore = { ...race, status: 'skipped' as const, lock: { by: 'user' as const, at: '2027-02-27T20:30:00+01:00' } };
    expect(raceDatesOf([dayBefore], templates)).toEqual([]);
  });

  it('Niet gedaan on the race itself: the race keeps counting, the taper stays lapsed', () => {
    const skipped = { ...race, status: 'skipped' as const, lock: { by: 'user' as const, at: '2027-03-01T08:10:00+01:00' } };
    const list = plan.map((s) => (s.id === race.id ? skipped : s));
    const noRaceLog = [done(upper, 45)];
    expect(raceDatesOf(list, templates)).toEqual([RACE]);
    expect(planMissed(missedInput({ plannedSessions: list, logs: noRaceLog, today: '2027-03-01' })).item).toBeUndefined();
    expect(computeAdvice(adviceInputs({ plannedSessions: list, logs: noRaceLog, asOf: '2027-03-01' })).filter((a) => a.ruleId === 'MISSED-CATCH-UP')).toEqual([]);
    const review = buildWeekReview({ weekStart: '2027-02-22', plannedSessions: list, logs: noRaceLog, templates, program, planChangeLog: [], asOf: '2027-03-01' })!;
    // Only the race itself counts as planned and not done, because you said that you did not run it. Skipped is not
    // called missed, and the taper lapses.
    expect(review.planned - review.done).toBe(1);
    expect(review.missed).toEqual([]);
    at('2027-03-02');
    expect(deriveSessionStatus(easy, noRaceLog, false, { races: raceDatesOf(list, templates) }).status).toBe('away');
  });

  it('a race called off before its day does not count: then there is no taper', () => {
    const cancelled = { ...race, status: 'skipped' as const, lock: { by: 'user' as const, at: '2027-02-26T20:00:00+01:00' } };
    expect(raceDatesOf(plan.map((s) => (s.id === race.id ? cancelled : s)), templates)).toEqual([]);
    expect(raceDatesOf([{ ...race, status: 'skipped' }], templates)).toEqual([]);
  });

  it('an unlogged first race does not lapse in the taper of a second', () => {
    const race2 = ps('tpl_race', '2027-03-04');
    const list = [...plan, race2];
    const races = raceDatesOf(list, templates);
    expect(isTaperDay(RACE, races, '2027-03-05')).toBe(false);
    at('2027-03-05');
    expect(deriveSessionStatus(race, [done(race2)], false, { races }).status).toBe('missed');
    expect(deriveSessionStatus(recEasy, [done(race2)], false, { races }).status).toBe('away');
  });

  it('STRENGTH-REGULARITY: strength from the taper does not count as missed after the race', () => {
    const a = ps('tpl_upper_a', '2027-02-22');
    const b = ps('tpl_upper_b', '2027-02-25');
    const byId = new Map(templates.map((t) => [t.id, t]));
    const hint = (list: PlannedSession[]) => strengthAdvice(adviceInputs({ plannedSessions: list, logs: [done(race)], asOf: '2027-03-01' }), byId);
    expect(hint([a, b]).length).toBe(1);
    expect(hint([a, b, race])).toEqual([]);
  });

  it('the full week: a training from the taper is no loss on race day', () => {
    const loss = (list: PlannedSession[]) => weekLoss({ today: RACE, sessions: list, logs, templates });
    expect(loss(withoutRace).map((l) => l.date)).toEqual(['2027-02-24', '2027-02-26']);
    expect(loss(plan)).toEqual([]);
  });

  it('rest day back and the weekday pattern read the window too', () => {
    // Through the one rule: `taperDone` in `dayRules` equals `isTaperDay`.
    expect(restDayBackSrc).toMatch(/races: raceDatesOf\(input\.plannedSessions, byId\)/);
    expect(restDayBackSrc).toMatch(/rules\.taperDone\(m\.scheduledDate\)/);
    expect(weekdayPattern).toMatch(/isTaperDay\(d, races, today\)/);
  });
});

// A made-up test run on Tuesday the 29th with a lot of standing still. You skipped the retry on Sunday the 4th,
// and it is Monday the 5th now.
describe('round 2: TEST-RETRY after a race', () => {
  const TEST_DAY = '2026-09-15';
  const lock = { by: 'user' as const, at: '2026-09-20T18:00:00Z' };
  const testLog = { id: 'log-test', templateId: 'tpl_test_run', type: 'cardio', completedDate: TEST_DAY, completedAt: `${TEST_DAY}T10:00:00Z`, variant: 'full', durationMinutes: 36, rpe: 9, source: 'manual',
    cardioData: { durationMinutes: 36, distanceKm: 6, source: 'manual' },
    bestEffort: { km: 5, minutes: 27.25, wholeKm: 6, wholeMinutes: 36, accepted: true, v: 2, stops: 5, stoppedSec: 124 } } as SessionLog;
  const row = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over });
  const base = [
    row('retry', 'tpl_test_run', '2026-09-20', { status: 'skipped', lock, movedFromDate: '2026-09-19' }),
    row('easy', 'tpl_easy_run', '2026-09-24'), row('upperB', 'tpl_upper_b', '2026-09-25'), row('long2', 'tpl_long_run', '2026-09-27'),
    row('rest2', 'tpl_herstel', '2026-09-28'), row('upperA2', 'tpl_upper_a', '2026-09-29'), row('easy2', 'tpl_easy_run', '2026-10-01'),
  ];
  const again = (sessions: PlannedSession[], extraLogs: SessionLog[] = []) => computeAdvice({
    logs: [testLog, ...extraLogs], plannedSessions: sessions, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic',
    respondedIds: new Set([`retest:${TEST_DAY}`]), retryRows: new Set(['retry']), asOf: '2026-09-21', restDay: 1,
  }).find((a) => a.id === `retest:${TEST_DAY}:opnieuw`);

  it('the first question about a new test attempt: not in the recovery week after a race', () => {
    const tempo = row('tempo', 'tpl_tempo_run', '2026-09-23');
    const first = (sessions: PlannedSession[], extraLogs: SessionLog[] = []) => computeAdvice({
      logs: [testLog, ...extraLogs], plannedSessions: sessions, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic',
      respondedIds: new Set(), asOf: '2026-09-21', restDay: 1,
    }).find((a) => a.id === `retest:${TEST_DAY}`);
    const plain = [tempo, ...base.filter((s) => s.id !== 'retry')];
    expect(first(plain)).toBeDefined();
    const r = row('race', 'tpl_race', '2026-09-19');
    expect(first([...plain, r], [done(r)])).toBeUndefined();
  });

  it('without a race the question for a new day', () => {
    expect(again(base)).toBeDefined();
  });

  it('in the recovery week after a race no second chance', () => {
    const r = row('race', 'tpl_race', '2026-09-19');
    expect(again([...base, r], [done(r)])).toBeUndefined();
  });

  it('a second chance from the taper of a race that is there now lapses', () => {
    const r = row('race', 'tpl_race', '2026-09-21');
    expect(again([...base, r], [done(r)])).toBeUndefined();
  });
});

// The recovery after a closed goal in the planner: the fixed pattern for four weeks after the race of Sunday the 14th,
// with the hills on Saturday and the long run on Sunday.
describe('after a closed goal: the recovery in the planner', () => {
  const PATTERN = ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
  const TODAY = '2027-03-01';
  const byId = new Map(templates.map((t) => [t.id, t]));
  const weeks = (count: number): PlannedSession[] => Array.from({ length: count * 7 }, (_, i) => {
    const date = addDays(TODAY, i);
    return { id: `w-${date}`, templateId: PATTERN[i % 7], scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0 };
  });
  const goal = (kind: string, details: Record<string, unknown>, over: Partial<TrainingGoal> = {}): TrainingGoal => ({
    id: 'g_doel', name: 'Doel', status: 'active', targetDate: RACE, kind, details, createdAt: '2026-05-18', updatedAt: '2026-05-18',
    requirements: typeof details.days === 'number'
      ? [{ kind: 'eventDays', target: { amount: details.days, unit: 'days' } }]
      : [{ kind: 'distance', discipline: 'running', target: { amount: details.distanceKm, unit: 'km' } }],
    ...over,
  } as unknown as TrainingGoal);
  const close = (g: TrainingGoal): TrainingGoal => ({ ...g, status: 'completed', closing: buildClosing({ goal: g, outcome: 'done', next: 'stop', today: TODAY, now: `${TODAY}T08:00:00.000Z` }) });
  const run = (g: TrainingGoal, mainGoalId?: string, list = weeks(4)) => {
    let id = 0;
    const afterGoals = afterGoalWindows([g], mainGoalId, undefined, TODAY);
    const out = planPass(list, { today: TODAY, logs: [], templates, program, blocks: [], afterGoals, restDay: 4, newId: () => `new-${++id}` });
    return { afterGoals, sessions: out.sessions.filter((s) => s.status === 'planned') };
  };
  const on = (list: PlannedSession[], from: string, until: string) => list.filter((s) => s.scheduledDate >= from && s.scheduledDate <= until);
  const hard = (s: PlannedSession) => { const t = byId.get(s.templateId)!; return isHardRun(t); };
  const legDay = (s: PlannedSession) => { const t = byId.get(s.templateId)!; return t.type === 'strength' && isLegHeavyTemplate(t); };

  it('5 km: day 1 and 2 only recovery, no Heuvelintervallen up to and including day 7, short versions in the piece Terug, then normal again', () => {
    const g = close(goal('run_race', { distanceKm: 5, variant: '5k' }));
    expect(g.closing?.recovery).toEqual({ from: '2027-03-01', noHardUntil: '2027-03-03', until: '2027-03-07' });
    const { afterGoals, sessions } = run(g);
    expect(afterGoals).toEqual([{ date: RACE, days: 7, restDays: 2, calmDays: 3, noun: 'wedstrijd' }]);
    expect(on(sessions, '2027-03-01', '2027-03-02').map((s) => byId.get(s.templateId)!.type).filter((t) => t !== 'recovery')).toEqual([]);
    expect(on(sessions, '2027-03-01', '2027-03-07').filter(hard)).toEqual([]);
    expect(on(sessions, '2027-03-01', '2027-03-07').some((s) => s.templateId === 'tpl_hill_intervals')).toBe(false);
    // Calm, up to day 3: no leg strength, not even short.
    expect(on(sessions, '2027-03-01', '2027-03-03').filter(legDay)).toEqual([]);
    // On the way back: what has a short version is in that version.
    for (const s of on(sessions, '2027-03-03', '2027-03-07')) {
      const short = byId.get(s.templateId)!.durationVariants.short;
      if (short && byId.get(s.templateId)!.type !== 'recovery') expect(s.plannedMinutes, `${s.templateId} ${s.scheduledDate}`).toBeLessThanOrEqual(short);
    }
    // After the recovery, the hills of Saturday are back in the full version.
    const hills = sessions.find((s) => s.scheduledDate === '2027-03-13' && s.templateId === 'tpl_hill_intervals');
    expect(hills?.plannedMinutes).toBeUndefined();
  });

  it('5 km: a test run only after the recovery', () => {
    const recovery = closingRecoveries([close(goal('run_race', { distanceKm: 5, variant: '5k' }))]);
    const test = ps('tpl_test_run', '2027-03-04', { status: 'skipped' });
    const list = [...withoutRace.filter((s) => s.scheduledDate < RACE), race, test];
    const advice = (asOf: string) => computeAdvice(adviceInputs({ plannedSessions: list, logs: [done(race)], asOf, closingRecoveries: recovery })).filter((a) => a.ruleId === 'TEST-MAKE-ROOM');
    expect(advice('2027-03-04')).toEqual([]);
    expect(advice('2027-03-07')).toEqual([]);
    const after = advice('2027-03-08');
    expect(after.length).toBeGreaterThan(0);
    const dates = after.flatMap((a) => (a.proposal?.changes ?? []).filter((c) => c.plannedSessionId === test.id).map((c) => c.toDate!));
    expect(dates.length).toBeGreaterThan(0);
    for (const d of dates) expect(d > '2027-03-07').toBe(true);
  });

  it('half marathon: 14 days, nothing hard up to and including Sunday 14 March', () => {
    const g = close(goal('run_race', { distanceKm: 21.1, variant: 'half' }));
    expect(g.closing?.recovery?.until).toBe('2027-03-14');
    const { sessions } = run(g);
    expect(on(sessions, '2027-03-01', '2027-03-14').filter(hard)).toEqual([]);
    expect(on(sessions, '2027-03-01', '2027-03-06').filter(legDay)).toEqual([]);
    expect(sessions.some((s) => s.scheduledDate === '2027-03-20' && s.templateId === 'tpl_hill_intervals')).toBe(true);
  });

  it('marathon: 21 days, nothing hard up to and including Sunday 21 March', () => {
    const g = close(goal('run_race', { distanceKm: 42.2, variant: 'marathon' }));
    expect(g.closing?.recovery?.until).toBe('2027-03-21');
    const { afterGoals, sessions } = run(g, undefined, weeks(5));
    expect(afterGoals[0]).toMatchObject({ days: 21, calmDays: 14 });
    expect(on(sessions, '2027-03-01', '2027-03-21').filter(hard)).toEqual([]);
    expect(on(sessions, '2027-03-01', '2027-03-14').filter(legDay)).toEqual([]);
    expect(sessions.some((s) => s.scheduledDate === '2027-03-27' && s.templateId === 'tpl_hill_intervals')).toBe(true);
  });

  it('a trek of 6 days: 7 days, the report says tocht', () => {
    const g = close(goal('trek_hut', { days: 6 }, { targetDate: '2027-02-23' }));
    expect(g.closing?.recovery).toEqual({ from: '2027-03-01', noHardUntil: '2027-03-03', until: '2027-03-07' });
    const { afterGoals, sessions } = run(g);
    expect(afterGoals).toEqual([{ date: RACE, days: 7, restDays: 2, calmDays: 3, noun: 'tocht' }]);
    expect(on(sessions, '2027-03-01', '2027-03-07').filter(hard)).toEqual([]);
    expect(on(sessions, '2027-03-01', '2027-03-02').map((s) => byId.get(s.templateId)!.type).filter((t) => t !== 'recovery')).toEqual([]);
  });

  it('the main goal that is a race: after closing the whole recovery, without closing it stays as it was', () => {
    const open = goal('run_race', { distanceKm: 10, variant: '10k' });
    expect(afterGoalWindows([open], open.id, undefined, TODAY)).toEqual([]);
    const g = close(open);
    const { afterGoals, sessions } = run(g, g.id);
    expect(afterGoals).toEqual([{ date: RACE, days: 7, restDays: 2, calmDays: expect.any(Number), noun: 'wedstrijd' }]);
    expect(on(sessions, '2027-03-01', '2027-03-07').filter(hard)).toEqual([]);
  });
});
