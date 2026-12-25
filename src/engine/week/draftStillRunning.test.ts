// A training left open in Forge, a draft, is still running: no question whether it was done, and neither missed nor
// done. Vandaag, Week, the weekly review and the streak use the same derivation.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deriveSessionStatus, isDraftOpen, openDraftId } from '../history/sessionStatus';
import { leftOutOfCount } from './weekLogs';
import { rowExtra } from './weekRow';
import { buildWeekReview } from './weekReview';
import { computeCurrentStreak } from '../history/streak';
import { weekProgress } from './weekProfile';
import { MISSED_ADVICE, planMissed, type MissedInput } from './missedTraining';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { fullWeekAdvice, weekLoss, type FullWeekAdviceInput } from './fullWeek';
import { recentAdherence } from '../route/onCourse';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import { addDays, mondayOfWeek } from '../../utils/dates';
import weekPage from '../../pages/Week.tsx?raw';
import weekPlanner from '../../components/week/WeekPlanner.tsx?raw';
import missedHook from '../../components/week/useMissedTraining.ts?raw';
import standingData from '../../components/goals/standing/useStandingData.ts?raw';
import seasonOverview from '../../components/planning/SeasonOverview.tsx?raw';
import weekReviewSheet from '../../components/week/WeekReview.tsx?raw';
import deviceNotices from '../../components/core/DeviceNoticesHost.tsx?raw';
import adviceState from '../../state/adviceAndWeek.ts?raw';
import onCourseCard from '../../components/goals/OnCourseCard.tsx?raw';
import adviceComputeSrc from '../today/adviceCompute.ts?raw';
import adviceWeekSrc from '../today/adviceWeek.ts?raw';
import adviceBlockSrc from '../today/adviceBlock.ts?raw';
import extraRunSrc from '../history/extraRun.ts?raw';
import repeatWeekSrc from './repeatWeek.ts?raw';
import onCourseSrc from '../route/onCourse.ts?raw';
import type { IllnessEpisode } from '../../models/illness';

const { templates, program: base } = buildDefaultProgramData();
const program: Program = { ...base, startDate: '2026-11-16' };
const templateById = new Map(templates.map((t) => [t.id, t]));

const ps = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0, ...over,
});
const done = (s: PlannedSession, completedDate = s.scheduledDate): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: templateById.get(s.templateId)!.type,
  completedDate, completedAt: `${completedDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual',
} as SessionLog);

// The week of Monday the 30th, seen on Thursday. Benen A of Wednesday is a draft in Forge.
const TODAY = '2026-12-03';
const monday = '2026-11-30';
const upper = ps('ps_di', 'tpl_upper_a', addDays(monday, 1));
const legs = ps('ps_wo', 'tpl_lower_a', addDays(monday, 2));
const run = ps('ps_do', 'tpl_easy_run', TODAY);
const week = [upper, legs, run];
// What `readSession` returns: the pointer of the draft.
const session = (plannedSessionId?: string) => ({ pointer: { key: 'k', templateId: 'tpl_lower_a', name: 'Benen A', ...(plannedSessionId ? { plannedSessionId } : {}) } });

const missedInput = (over: Partial<MissedInput>): MissedInput => ({ plannedSessions: week, logs: [done(upper)], templates, today: TODAY, settings: { ...MISSED_ADVICE, days: 1 }, memory: {}, ...over });
const loggedIds = (logs: SessionLog[]) => new Set(logs.map((l) => l.plannedSessionId));
const left = (logs: SessionLog[], openDraft: string | undefined) => leftOutOfCount(week, [], undefined, TODAY, program.startDate, { periods: undefined, loggedIds: loggedIds(logs), openDraft });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T09:00:00+01:00`));
});
afterEach(() => vi.useRealTimers());

describe('openDraftId: the one place that reads the draft', () => {
  it('gives the planned session of the draft, as long as there is no log', () => {
    expect(openDraftId(session('ps_wo'), [])).toBe('ps_wo');
    expect(openDraftId(session('ps_wo'), [done(legs, TODAY)])).toBeUndefined();
  });

  it('no draft or a loose training without plannedSessionId: nothing', () => {
    expect(openDraftId(undefined, [])).toBeUndefined();
    expect(openDraftId(session(), [])).toBeUndefined();
  });
});

describe('draft of yesterday: still running', () => {
  const logs = [done(upper)];

  it('Week calls it "loopt nog", not missed', () => {
    expect(deriveSessionStatus(legs, logs).status).toBe('missed');
    const { status } = deriveSessionStatus(legs, logs, false, { openDraft: 'ps_wo' });
    expect(status).toBe('open');
    expect(rowExtra({ open: status === 'open' })?.text).toBe('loopt nog');
  });

  it('no question Niet gedaan?, not even with a day of waiting', () => {
    expect(planMissed(missedInput({})).item).toMatchObject({ kind: 'ask', session: { id: 'ps_wo' } });
    const plan = planMissed(missedInput({ openDraftId: 'ps_wo' }));
    expect(plan.item).toBeUndefined();
    expect(plan.autoSkip).toEqual([]);
  });

  it('with Zelf overslaan ASCEND does not put it on skipped', () => {
    const auto = { ...MISSED_ADVICE, choice: 'auto' as const, days: 1 as const };
    expect(planMissed(missedInput({ settings: auto })).autoSkip.map((m) => m.session.id)).toEqual(['ps_wo']);
    expect(planMissed(missedInput({ settings: auto, openDraftId: 'ps_wo' })).autoSkip).toEqual([]);
  });

  it('does not count as missed and not as done: ring, week review and streak', () => {
    expect(left(logs, undefined)('ps_wo')).toBe(false);
    expect(left(logs, 'ps_wo')('ps_wo')).toBe(true);
    expect(weekProgress(week, logs, templateById, left(logs, undefined))).toEqual({ done: 1, total: 3 });
    expect(weekProgress(week, logs, templateById, left(logs, 'ps_wo'))).toEqual({ done: 1, total: 2 });

    const review = (openDraft?: string) => buildWeekReview({ weekStart: monday, plannedSessions: week, logs, templates, program, planChangeLog: [], asOf: TODAY, openDraft })!;
    expect(review().missed).toHaveLength(1);
    expect(review('ps_wo').missed).toEqual([]);
    expect(review('ps_wo').done).toBe(1);

    const streak = (openDraft?: string) => computeCurrentStreak(week, logs, { templateById, programStart: program.startDate, leftOut: left(logs, openDraft) });
    expect(streak()).toBe(0);
    expect(streak('ps_wo')).toBe(1);
  });

  it('the strength hint does not count it as missed', () => {
    // Two strength trainings without a log in fourteen days give the hint, and one of them is still running.
    const upperOld = ps('ps_di_oud', 'tpl_upper_a', '2026-11-24');
    const inputs = (openDraft?: string): AdviceInputs => ({ logs: [], plannedSessions: [upperOld, legs], templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: TODAY, openDraft });
    expect(computeAdvice(inputs()).some((a) => a.ruleId === 'STRENGTH-REGULARITY')).toBe(true);
    expect(computeAdvice(inputs('ps_wo')).some((a) => a.ruleId === 'STRENGTH-REGULARITY')).toBe(false);
  });
});

describe('draft of today: just today', () => {
  it('still counts as planned, not as loopt nog', () => {
    const today = ps('ps_vandaag', 'tpl_lower_a', TODAY);
    expect(isDraftOpen(today, 'ps_vandaag', TODAY)).toBe(false);
    expect(deriveSessionStatus(today, [], false, { openDraft: 'ps_vandaag' }).status).toBe('today');
  });
});

describe('draft removed: the normal behaviour again', () => {
  it('without a draft the training is simply missed and the question comes', () => {
    const id = openDraftId(undefined, [done(upper)]);
    expect(deriveSessionStatus(legs, [done(upper)], false, { openDraft: id }).status).toBe('missed');
    expect(planMissed(missedInput({ openDraftId: id })).item).toMatchObject({ kind: 'ask', session: { id: 'ps_wo' } });
    expect(left([done(upper)], id)('ps_wo')).toBe(false);
  });
});

describe('draft finished: a log, so done', () => {
  it('the log of today makes the training of Wednesday done, also when the draft is not cleaned up yet', () => {
    const logs = [done(upper), done(legs, TODAY)];
    const id = openDraftId(session('ps_wo'), logs);
    expect(id).toBeUndefined();
    expect(deriveSessionStatus(legs, logs, false, { openDraft: 'ps_wo' }).status).toBe('completed');
    expect(left(logs, 'ps_wo')('ps_wo')).toBe(false);
    const review = buildWeekReview({ weekStart: monday, plannedSessions: week, logs, templates, program, planChangeLog: [], asOf: TODAY, openDraft: 'ps_wo' })!;
    expect(review.done).toBe(2);
    expect(review.missed).toEqual([]);
  });
});

describe('draft of a loose training', () => {
  it('touches no planned training: Wednesday stays missed', () => {
    const id = openDraftId(session(), [done(upper)]);
    expect(id).toBeUndefined();
    expect(deriveSessionStatus(legs, [done(upper)], false, { openDraft: id }).status).toBe('missed');
    expect(planMissed(missedInput({ openDraftId: id })).item).toMatchObject({ session: { id: 'ps_wo' } });
  });
});

describe('skipped stays skipped', () => {
  it('a draft of a skipped training does not change the status and does not take it out of the count', () => {
    const skipped = { ...legs, status: 'skipped' as const };
    expect(deriveSessionStatus(skipped, [], false, { openDraft: 'ps_wo' }).status).toBe('skipped');
    expect(isDraftOpen(skipped, 'ps_wo', TODAY)).toBe(false);
    const leftOut = leftOutOfCount([upper, skipped, run], [], undefined, TODAY, program.startDate, { periods: undefined, loggedIds: new Set(), openDraft: 'ps_wo' });
    expect(leftOut('ps_wo')).toBe(false);
  });
});

describe('every place that shows missed gets the draft along', () => {
  // A new caller without `openDraft` would call a running training missed again.
  it.each([
    ['pages/Week.tsx', weekPage, 3],
    ['components/week/WeekPlanner.tsx', weekPlanner, 2],
    ['components/week/useMissedTraining.ts', missedHook, 1],
    ['components/goals/standing/useStandingData.ts', standingData, 3],
    ['components/planning/SeasonOverview.tsx', seasonOverview, 1],
    ['components/week/WeekReview.tsx', weekReviewSheet, 1],
    ['components/core/DeviceNoticesHost.tsx', deviceNotices, 1],
    ['state/adviceAndWeek.ts', adviceState, 1],
    ['components/goals/OnCourseCard.tsx', onCourseCard, 0],
  ])('%s', (_name, src, min) => {
    const calls = (src.match(/leftOutOfCount\(|buildWeekReview\(|recentAdherence\(|deriveSessionStatus\([^)]*\{ leave|missedInWeek\(|planMissed\(|computeAdvice\(\{/g) ?? []).length;
    const passed = (src.match(/openDraft(Id)?\b/g) ?? []).length;
    expect(calls).toBeGreaterThanOrEqual(min);
    expect(passed).toBeGreaterThanOrEqual(calls);
  });
});

// The call that starts at `name(`, up to its closing bracket.
function callsOf(src: string, name: string): string[] {
  const out: string[] = [];
  for (let i = src.indexOf(`${name}(`); i >= 0; i = src.indexOf(`${name}(`, i + 1)) {
    if (/(function|export|import)\s*$/.test(src.slice(Math.max(0, i - 16), i)) || /\w$|\w\.$/.test(src.slice(Math.max(0, i - 2), i))) continue;
    let depth = 0;
    let j = i + name.length;
    for (; j < src.length; j++) {
      if (src[j] === '(') depth++;
      else if (src[j] === ')' && --depth === 0) break;
    }
    out.push(src.slice(i, j + 1));
  }
  return out;
}

describe('the engine passes the draft on too', () => {
  it.each([
    ['engine/today/adviceCompute.ts', adviceComputeSrc, ['fullWeekAdvice']],
    ['engine/today/adviceWeek.ts', adviceWeekSrc, ['proposeExtraSession']],
    ['engine/today/adviceBlock.ts', adviceBlockSrc, ['proposeRepeatWeek']],
    ['engine/history/extraRun.ts', extraRunSrc, ['buildWeekReview', 'fullWithExtra']],
    ['engine/week/repeatWeek.ts', repeatWeekSrc, ['buildWeekReview']],
    ['engine/route/onCourse.ts', onCourseSrc, ['buildWeekReview']],
    ['state/adviceAndWeek.ts', adviceState, ['fullWeekConcern', 'computeAdvice']],
    ['components/goals/OnCourseCard.tsx', onCourseCard, ['assessOnCourse']],
  ])('%s', (_name, src, names) => {
    for (const name of names) {
      const calls = callsOf(src, name);
      expect(calls.length, name).toBeGreaterThan(0);
      for (const c of calls) expect(c, name).toMatch(/openDraft/);
    }
  });
});

describe('another past training stays missed (mutation M6)', () => {
  it('the draft of Wednesday does not take Tuesday out of missed', () => {
    const logs: SessionLog[] = [];
    expect(deriveSessionStatus(upper, logs, false, { openDraft: 'ps_wo' }).status).toBe('missed');
    expect(isDraftOpen(upper, 'ps_wo', TODAY)).toBe(false);
    expect(left(logs, 'ps_wo')('ps_di')).toBe(false);
    expect(planMissed(missedInput({ logs, openDraftId: 'ps_wo' })).item).toMatchObject({ kind: 'ask', session: { id: 'ps_di' } });
    const review = buildWeekReview({ weekStart: monday, plannedSessions: week, logs, templates, program, planChangeLog: [], asOf: TODAY, openDraft: 'ps_wo' })!;
    expect(review.missed).toHaveLength(1);
  });
});

describe('the catch-up advice is silent about a training that is still running (mutation M4)', () => {
  // The long run of Sunday has no log and Monday is a rest day: without a draft the catch-up advice comes.
  const longRun = ps('ps_lang', 'tpl_long_run', '2027-01-03');
  const restDay = ps('ps_rust', 'tpl_herstel', '2027-01-04');
  const inputs = (openDraft?: string): AdviceInputs => ({ logs: [], plannedSessions: [longRun, restDay], templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2027-01-04', openDraft });

  it('without a draft it does, with a draft of that training it does not', () => {
    vi.setSystemTime(new Date('2027-01-04T09:00:00+01:00'));
    expect(computeAdvice(inputs()).some((a) => a.ruleId === 'MISSED-CATCH-UP')).toBe(true);
    expect(computeAdvice(inputs('ps_lang')).some((a) => a.ruleId === 'MISSED-CATCH-UP')).toBe(false);
    // A draft of another training leaves the advice in place.
    expect(computeAdvice(inputs('ps_ander')).some((a) => a.ruleId === 'MISSED-CATCH-UP')).toBe(true);
  });
});

describe('Ritme and the coach do not count it (mutation M11)', () => {
  it('recentAdherence passes the draft on to the week review', () => {
    // Four finished weeks with the same three trainings, all done except Benen A of ten days ago.
    const weeks = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'];
    const plan = weeks.flatMap((m) => [ps(`di-${m}`, 'tpl_upper_a', addDays(m, 1)), ps(`wo-${m}`, 'tpl_lower_a', addDays(m, 2)), ps(`do-${m}`, 'tpl_easy_run', addDays(m, 3))]);
    const open = 'wo-2026-11-23';
    const logs = plan.filter((s) => s.id !== open).map((s) => done(s));
    const base = { today: TODAY, program, plannedSessions: plan, logs, templates, planChangeLog: [] };
    const without = recentAdherence(base);
    const withDraft = recentAdherence({ ...base, openDraft: open });
    expect(without.planned - without.done).toBe(1);
    expect(withDraft.planned).toBe(without.planned - 1);
    expect(withDraft.done).toBe(without.done);
  });
});

describe('a draft that stays for days (choice of the coordinator)', () => {
  it('ten days old: still loopt nog, not missed, until you finish or delete', () => {
    const old = ps('ps_oud', 'tpl_lower_a', addDays(TODAY, -10));
    const plan = [old, upper, legs, run];
    expect(deriveSessionStatus(old, [], false, { openDraft: 'ps_oud' }).status).toBe('open');
    const leftOut = leftOutOfCount(plan, [], undefined, TODAY, program.startDate, { periods: undefined, loggedIds: new Set(), openDraft: 'ps_oud' });
    expect(leftOut('ps_oud')).toBe(true);
    const review = buildWeekReview({ weekStart: mondayOfWeek(old.scheduledDate), plannedSessions: plan, logs: [], templates, program, planChangeLog: [], asOf: TODAY, openDraft: 'ps_oud' })!;
    expect(review.missed).toEqual([]);
    // Deleted, so missed again.
    expect(deriveSessionStatus(old, [], false, { openDraft: openDraftId(undefined, []) }).status).toBe('missed');
  });
});

describe('a draft on a sick day or in the taper before a race', () => {
  it('on a sick day: loopt nog, not lapsed, and not in the line Vervallen', () => {
    const ill: IllnessEpisode[] = [{ id: 'z', kind: 'below_neck', startDate: addDays(monday, 2) } as IllnessEpisode];
    expect(deriveSessionStatus(legs, [], false, { illness: ill }).status).toBe('away');
    expect(deriveSessionStatus(legs, [], false, { illness: ill, openDraft: 'ps_wo' }).status).toBe('open');
    const plan = planMissed(missedInput({ logs: [done(upper)], illnessEpisodes: ill, openDraftId: 'ps_wo' }));
    expect(plan.lapsed?.sessions.map((m) => m.session.id) ?? []).not.toContain('ps_wo');
    const leftOut = leftOutOfCount(week, [], ill, TODAY, program.startDate, { periods: undefined, loggedIds: loggedIds([done(upper)]), openDraft: 'ps_wo' });
    expect(leftOut('ps_wo')).toBe(true);
    expect(leftOut('ps_di')).toBe(false);
  });

  it('in the taper after the race: loopt nog, and another training from the taper just lapses', () => {
    const race = ps('ps_race', 'tpl_race', addDays(monday, 2));
    const taper = ps('ps_afbouw', 'tpl_easy_run', addDays(monday, 0));
    const races = [race.scheduledDate];
    expect(deriveSessionStatus(upper, [], false, { races, openDraft: 'ps_di' }).status).toBe('open');
    expect(deriveSessionStatus(taper, [], false, { races, openDraft: 'ps_di' }).status).toBe('away');
  });
});

describe('the full week does not count a training that is still running as lost', () => {
  // Bovenlichaam A was started on Tuesday and left open, and the rest of the week is full.
  const MON = '2026-11-02';
  const d = (n: number) => addDays(MON, n);
  const row = (templateId: string, n: number, over: Partial<PlannedSession> = {}) => ps(`${templateId}@${n}`, templateId, d(n), { order: n, ...over });
  const byProposal = { lock: { by: 'proposal' as const, at: `${d(2)}T06:17:00Z` } };
  const legsRow = row('tpl_lower_a', 2);
  const sessions = [
    row('tpl_herstel', 0), row('tpl_upper_a', 1), legsRow, row('tpl_easy_run', 3), row('tpl_upper_b', 4), row('tpl_strides_run', 4, byProposal),
    row('tpl_hill_intervals', 5), row('tpl_long_run', 6), row('tpl_bodyweight', 6, byProposal),
  ];
  const logs = [done(legsRow)];
  const fullProgram: Program = { ...base, startDate: '2026-09-28' };
  const inp = (openDraft?: string): FullWeekAdviceInput => ({ today: d(3), sessions, logs, templates, respondedIds: new Set(), ask: true, check: { restDay: 1, program: fullProgram }, openDraft });

  it('weekLoss and the proposal: lost without a draft, not with a draft', () => {
    vi.setSystemTime(new Date(`${d(3)}T09:00:00+01:00`));
    expect(weekLoss(inp())).toEqual([{ date: d(1), name: 'Bovenlichaam A', how: 'missed' }]);
    expect(weekLoss(inp('tpl_upper_a@1'))).toEqual([]);
    expect(fullWeekAdvice(inp()).length).toBe(1);
    expect(fullWeekAdvice(inp('tpl_upper_a@1'))).toEqual([]);
    // A draft of another training leaves the loss in place.
    expect(weekLoss(inp('tpl_long_run@6'))).toHaveLength(1);
  });

  it('via computeAdvice: no FULL-WEEK with the draft', () => {
    vi.setSystemTime(new Date(`${d(3)}T09:00:00+01:00`));
    const inputs = (openDraft?: string) => ({
      logs, plannedSessions: sessions, templates, injuries: [], program: fullProgram, dailyTimeBudget: undefined, sameDayPairingPreference: 'automatic',
      respondedIds: new Set<string>(), asOf: d(3), restDay: 1, missedLink: { on: false, declined: [] }, openDraft,
      // Without logs the return after a break sees two silent weeks and goes before catching up. This is about catching
      // up itself.
      reentry: { choice: 'off' },
    }) as AdviceInputs;
    const full = (list: { ruleId: string }[]) => list.filter((a) => a.ruleId === 'WEEK-FULL').length;
    // Without a draft the catch-up advice comes first and the full week waits for it. Once that is answered, the full
    // week comes. With the draft neither comes, because nothing is lost.
    const catchUp = computeAdvice(inputs()).find((a) => a.ruleId === 'MISSED-CATCH-UP');
    expect(catchUp).toBeDefined();
    const answered = (openDraft?: string) => ({ ...inputs(openDraft), respondedIds: new Set([catchUp!.id]) });
    expect(full(computeAdvice(answered()))).toBe(1);
    expect(full(computeAdvice(answered('tpl_upper_a@1')))).toBe(0);
    expect(computeAdvice(inputs('tpl_upper_a@1')).some((a) => a.ruleId === 'MISSED-CATCH-UP' || a.ruleId === 'WEEK-FULL')).toBe(false);
  });
});
