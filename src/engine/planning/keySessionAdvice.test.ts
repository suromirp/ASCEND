import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { isHardRun, isLegHeavyTemplate } from './scheduler';
import { addDays, daysBetween } from '../../utils/dates';
import { DEFAULT_KEY_FOCUS, type KeyFocus, keyFocusOf, keyGoalOf, keyRank } from './keySession';
import { buildWeekReview } from '../week/weekReview';
import { adherenceSummary, recentAdherence } from '../route/onCourse';
import { judgeWeek } from '../week/repeatWeek';
import { extraRunEarned } from '../history/extraRun';
import { hardRunApart } from '../running/hardRunApart';
import { keyCatchUpShort } from '../today/adviceShared';
import type { TrainingGoal } from '../../models/goals';

// A missed tempo run is caught up too, but only as a proposal, with the 48 hours and never hard after hard.
const templates = buildDefaultProgramData().templates;
const byId = new Map(templates.map((t) => [t.id, t]));
// A Monday.
const WEEK = '2026-11-16';
const TEN_K: KeyFocus = { goal: 'run_race', variant: '10k' };
const ps = (id: string, templateId: string, date: string): PlannedSession =>
  ({ id, templateId, scheduledDate: date, weekStartDate: WEEK, status: 'planned', order: 0 }) as PlannedSession;
const done = (s: PlannedSession): SessionLog =>
  ({ id: `log-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type, completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T10:00:00.000Z`, variant: 'full', durationMinutes: 45, source: 'manual' }) as SessionLog;
const inputs = (over: Partial<AdviceInputs>): AdviceInputs => ({
  logs: [], plannedSessions: [], templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-18', ...over,
});
const catchUp = (i: AdviceInputs) => computeAdvice(i).find((a) => a.ruleId === 'MISSED-CATCH-UP');
const hard = (t: SessionTemplate | undefined) => !!t && (isHardRun(t) || isLegHeavyTemplate(t));

describe('catching up with a 10 km goal', () => {
  // Leg day A is done on Monday and the tempo run of Tuesday was missed. Today is Wednesday.
  const week = () => [ps('la', 'tpl_lower_a', '2026-11-16'), ps('tempo', 'tpl_tempo_run', '2026-11-17'), ps('hi', 'tpl_hill_intervals', '2026-11-21'), ps('lr', 'tpl_long_run', '2026-11-22')];
  const logs = () => [done(week()[0])];

  it('proposes the tempo run on a day without hard neighbours, and changes nothing itself', () => {
    const planned = week();
    const before = JSON.stringify(planned);
    const advice = catchUp(inputs({ plannedSessions: planned, logs: logs(), keyFocus: TEN_K }))!;
    // Only a proposal: the plan itself stays as it was.
    expect(JSON.stringify(planned)).toBe(before);
    expect(advice.proposal).toBeDefined();
    const move = advice.proposal!.changes.find((c) => c.plannedSessionId === 'tempo')!;
    expect(move.action).toBe('move');
    const to = move.toDate!;
    for (const other of planned.filter((s) => s.id !== 'tempo')) {
      const gap = Math.abs(daysBetween(to, other.scheduledDate));
      const t = byId.get(other.templateId);
      // Never two hard days in a row, and never within 48 hours of a heavy leg day.
      if (hard(t)) expect(gap, `${other.templateId} op ${other.scheduledDate}, tempo op ${to}`).toBeGreaterThanOrEqual(isLegHeavyTemplate(t!) ? 2 : 1);
      expect(gap <= 1 && isHardRun(t!)).toBe(false);
    }
  });

  it('without a suitable free day it lets the tempo run go, also as a proposal', () => {
    // Every day after today has a hard neighbour.
    const full = [...week(), ps('int', 'tpl_intervals', '2026-11-19'), ps('lb', 'tpl_lower_b', '2026-11-20')];
    const advice = catchUp(inputs({ plannedSessions: full, logs: logs(), keyFocus: TEN_K }))!;
    // No day fits: each one is a hard day itself or lies next to one.
    expect(advice.proposal!.changes.find((c) => c.plannedSessionId === 'tempo')?.action).toBe('remove');
    expect(full.find((s) => s.id === 'tempo')?.scheduledDate).toBe('2026-11-17');
  });

  it('without focus the catching up stays as it was: the tempo run lapses', () => {
    const advice = catchUp(inputs({ plannedSessions: week(), logs: logs() }))!;
    expect(advice.proposal!.changes.find((c) => c.plannedSessionId === 'tempo')?.action).toBe('remove');
  });
});

describe('at most one catch up per proposal', () => {
  const moves = (i: AdviceInputs) => catchUp(i)!.proposal!.changes.filter((c) => c.action === 'move');

  for (const [name, missed] of [
    ['tempoloop en intervallen', [ps('tempo', 'tpl_tempo_run', '2026-11-16'), ps('int', 'tpl_intervals', '2026-11-17')]],
    ['tempoloop en lange duurloop', [ps('tempo', 'tpl_tempo_run', '2026-11-16'), ps('lr', 'tpl_long_run', '2026-11-17')]],
    ['drie sleutels', [ps('tempo', 'tpl_tempo_run', '2026-11-15'), ps('int', 'tpl_intervals', '2026-11-16'), ps('hi', 'tpl_hill_intervals', '2026-11-17')]],
  ] as const) {
    it(`${name} missed: exactly one catch up, the best rung, never next to a hard run`, () => {
      const planned = [...missed, ps('lr2', 'tpl_long_run', '2026-11-22')];
      const m = moves(inputs({ plannedSessions: planned, keyFocus: TEN_K }));
      expect(m).toHaveLength(1);
      expect(keyRank(byId.get(planned.find((p) => p.id === m[0].plannedSessionId)!.templateId)!, TEN_K)).toBe(0);
      const to = m[0].toDate!;
      for (const o of planned.filter((p) => p.id !== m[0].plannedSessionId && p.scheduledDate >= '2026-11-18')) {
        expect(Math.abs(daysBetween(to, o.scheduledDate)) <= 1 && isHardRun(byId.get(o.templateId)!), `${o.templateId} op ${o.scheduledDate}`).toBe(false);
      }
      const advice = catchUp(inputs({ plannedSessions: planned, keyFocus: TEN_K }))!;
      expect(advice.effect).toContain('hoogstens één');
    });
  }
});

describe('the 48 hours when catching up look across the week boundary', () => {
  it('no catch up on Sunday for Benen A on Monday', () => {
    // The mountain hike of Saturday was missed. Today is Sunday, and on Monday, in the next week, stands leg day A.
    const planned = [ps('mh', 'tpl_mountain_hike', '2026-11-21'), { ...ps('la', 'tpl_lower_a', '2026-11-23'), weekStartDate: '2026-11-23' }];
    const change = catchUp(inputs({ plannedSessions: planned, asOf: '2026-11-22' }))!.proposal!.changes.find((c) => c.plannedSessionId === 'mh');
    expect(change?.action).toBe('remove');
    // Without leg day A on Monday, Sunday does fit.
    const free = catchUp(inputs({ plannedSessions: [planned[0]], asOf: '2026-11-22' }))!.proposal!.changes.find((c) => c.plannedSessionId === 'mh');
    expect(free).toMatchObject({ action: 'move', toDate: '2026-11-22' });
  });
});

describe('hard next to hard and a test', () => {
  const tempo = byId.get('tpl_tempo_run')!;
  const base = (planned: PlannedSession[]) => ({ plannedSessions: planned, logs: [] as SessionLog[], asOf: '2026-11-18' });
  it('a test or race keeps two days before it free', () => {
    const s = ps('x', 'tpl_tempo_run', '2026-11-17');
    expect(hardRunApart('2026-11-19', s, tempo, base([ps('t', 'tpl_test_run', '2026-11-21')]), byId)).toBe(false);
    expect(hardRunApart('2026-11-18', s, tempo, base([ps('t', 'tpl_test_run', '2026-11-21')]), byId)).toBe(true);
    expect(hardRunApart('2026-11-19', s, tempo, base([ps('r', 'tpl_race', '2026-11-20')]), byId)).toBe(false);
  });
  it('a long endurance run does not count as hard', () => {
    expect(isHardRun(byId.get('tpl_long_run')!)).toBe(false);
    expect(hardRunApart('2026-11-21', ps('x', 'tpl_tempo_run', '2026-11-17'), tempo, base([ps('lr', 'tpl_long_run', '2026-11-22')]), byId)).toBe(true);
  });
});

describe('shortening only for a key of the same rung', () => {
  const into = (own: string) => keyCatchUpShort(ps('t', 'tpl_tempo_run', '2026-11-22'), byId.get('tpl_tempo_run')!, '2026-11-24',
    inputs({ keyFocus: TEN_K, plannedSessions: [{ ...ps('o', own, '2026-11-26'), weekStartDate: '2026-11-23' }] }), byId);
  it('a tempo run in a week with only a long endurance run stays full', () => expect(into('tpl_long_run')).toBeUndefined());
  it('a tempo run in a week with its own tempo run gets shorter, with the name added', () => expect(into('tpl_intervals')).toMatchObject({ own: 'Intervallen' }));
});

describe('the goal of the key is the main goal, not the order', () => {
  const goal = (id: string, over: Partial<TrainingGoal>): TrainingGoal =>
    ({ id, name: id, requirements: [], createdAt: '', updatedAt: '', status: 'active', targetDate: '2027-03-14', ...over }) as TrainingGoal;
  const race = goal('race', { kind: 'run_race', details: { distanceKm: 10 }, priority: 'voortop', order: 0 });
  const gr5 = goal('gr5', { kind: 'trek_hut', targetDate: '2027-07-01', order: 1 });
  it('the goal with the milestones wins, also if the race is dragged to the top', () => {
    expect(keyFocusOf([race, gr5], new Set(['gr5']), '2026-11-11', {})).toMatchObject({ goal: 'trek_hut' });
    expect(keyFocusOf([{ ...race, order: 1 }, { ...gr5, order: 0 }], new Set(['gr5']), '2026-11-11', {})).toMatchObject({ goal: 'trek_hut' });
  });
  it('without a main goal: the highest label, then the earliest date; a paused goal does not count', () => {
    const top = goal('top', { kind: 'trail', priority: 'top', targetDate: '2027-06-01', order: 1 });
    expect(keyGoalOf([race, top], new Set())?.id).toBe('top');
    expect(keyGoalOf([{ ...top, status: 'paused' }, race], new Set())?.id).toBe('race');
  });
});

describe('the week review and Herhaal de week use the same key session', () => {
  // Last week the tempo run and the long run were missed and leg day A was done. Next week holds a tempo run of 50
  // minutes and a long run of 75.
  const planned = () => [
    ps('la', 'tpl_lower_a', '2026-11-16'), ps('tempo', 'tpl_tempo_run', '2026-11-19'), ps('lr', 'tpl_long_run', '2026-11-22'),
    { ...ps('tempo2', 'tpl_tempo_run', '2026-11-26'), weekStartDate: '2026-11-23' }, { ...ps('lr2', 'tpl_long_run', '2026-11-29'), weekStartDate: '2026-11-23' },
  ];
  const review = (keyFocus?: KeyFocus) => buildWeekReview({ weekStart: WEEK, plannedSessions: planned(), logs: [done(planned()[0])], templates, program: null, planChangeLog: [], asOf: '2026-11-23', keyFocus })!;

  it('10 km: the tempo run is the most important that was left, and counts as key session', () => {
    const r = review(TEN_K);
    expect(r.keyMissedName).toBe('Tempoloop');
    expect(r).toMatchObject({ keyPlanned: 1, keyDone: 0, keyName: 'Tempoloop' });
    expect(r.next?.key).toMatch(/^Tempoloop/);
    // The key session of the week was missed, so the week asks to be repeated.
    expect(judgeWeek(r).keyMissed).toBe(true);
  });

  it('one key per week: the tempo run done and the long endurance run not is a done key at a 10 km', () => {
    const logs = [done(planned()[0]), done(planned()[1])];
    const r = buildWeekReview({ weekStart: WEEK, plannedSessions: planned(), logs, templates, program: null, planChangeLog: [], asOf: '2026-11-23', keyFocus: TEN_K })!;
    expect(r).toMatchObject({ keyPlanned: 1, keyDone: 1 });
    expect(judgeWeek(r).keyMissed).toBe(false);
    const d = buildWeekReview({ weekStart: WEEK, plannedSessions: planned(), logs, templates, program: null, planChangeLog: [], asOf: '2026-11-23' })!;
    expect(judgeWeek(d).keyMissed).toBe(true);
  });

  it('a goal without a kind: the long endurance run, as always', () => {
    const r = review(DEFAULT_KEY_FOCUS);
    expect(r.keyMissedName).toBe('Lange duurloop');
    expect(r).toMatchObject({ keyPlanned: 1, keyDone: 0 });
    expect(r.next?.key).toMatch(/^Lange duurloop/);
    expect(review(undefined)).toMatchObject({ keyMissedName: 'Lange duurloop', keyPlanned: 1 });
  });

  it('the coach sentence says key session', () => {
    const r = review(TEN_K);
    expect(adherenceSummary({ reviews: [r], weeks: 1, done: r.done, planned: r.planned, keyDone: r.keyDone, keyPlanned: r.keyPlanned, enough: false })).toContain('sleuteltraining 0 van 1');
  });

  it('the coach counts one key session per week', () => {
    // Two weeks with a tempo run, hills and a long run, of which only the tempo run of the first week is done.
    const wk = (mon: string, n: string) => [ps(`t${n}`, 'tpl_tempo_run', addDays(mon, 2)), ps(`h${n}`, 'tpl_hill_intervals', addDays(mon, 5)), ps(`l${n}`, 'tpl_long_run', addDays(mon, 6))].map((s) => ({ ...s, weekStartDate: mon }));
    const all = [...wk('2026-11-09', 'a'), ...wk('2026-11-16', 'b')];
    const a = recentAdherence({ today: '2026-11-23', program: null, plannedSessions: all, logs: [done(all[0])], templates, planChangeLog: [], keyFocus: TEN_K });
    expect(adherenceSummary(a)).toContain('sleuteltraining 1 van 2');
  });

  it('the extra training looks at the key of the week', () => {
    const program = { ...buildDefaultProgramData().program, startDate: '2026-09-28' };
    // Two weeks with a missed tempo run, while five easy runs and a long run are done.
    const wk = (mon: string, n: string) => [
      ps(`t${n}`, 'tpl_tempo_run', addDays(mon, 1)),
      ...[0, 2, 3, 4, 5].map((d) => ps(`e${n}${d}`, 'tpl_easy_run', addDays(mon, d))),
      ps(`l${n}`, 'tpl_long_run', addDays(mon, 6)),
    ].map((s) => ({ ...s, weekStartDate: mon }));
    const all = [...wk('2026-11-16', 'a'), ...wk('2026-11-23', 'b')];
    const logs = all.filter((s) => s.templateId !== 'tpl_tempo_run').map(done);
    const base = { today: '2026-11-30', program, plannedSessions: all, logs, templates, planChangeLog: [] };
    expect(extraRunEarned({ ...base, keyFocus: TEN_K }, '2026-11-30').reason).toContain('sleuteltraining');
    expect(extraRunEarned(base, '2026-11-30').reason ?? '').not.toContain('sleuteltraining');
  });
});

describe('one catch up over both rules', () => {
  it('tempo run missed and intervals skipped today with rest tomorrow: never two proposals that together put hard next to hard', () => {
    // The tempo run of Tuesday was missed, the intervals of today are skipped and Thursday is the rest day.
    const planned = [
      ps('tempo', 'tpl_tempo_run', '2026-11-17'),
      { ...ps('int', 'tpl_intervals', '2026-11-18'), status: 'skipped' as const },
      ps('rd', 'tpl_herstel', '2026-11-19'),
      ps('lr', 'tpl_long_run', '2026-11-22'),
    ];
    const all = computeAdvice(inputs({ plannedSessions: planned, keyFocus: TEN_K }));
    const moves = all.flatMap((a) => (a.ruleId === 'MISSED-CATCH-UP' || a.ruleId === 'SKIPPED-KEY-TO-REST' ? a.proposal?.changes ?? [] : []))
      .filter((c) => c.action === 'move');
    expect(moves.length).toBeLessThanOrEqual(1);
  });
});
