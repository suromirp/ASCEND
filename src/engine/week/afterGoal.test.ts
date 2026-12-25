import { describe, it, expect } from 'vitest';
import { validateWeeks, type CheckInput } from './weekValidator';
import { REPAIR_REASON, repairWeeks } from './weekRepair';
import { afterGoalWindows } from '../running/afterGoalWindows';
import type { TrainingGoal } from '../../models/goals';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';

// The recovery after a goal comes from its kind and never from its label.
const { templates } = buildDefaultProgramData();
const TODAY = '2026-10-07';
const MONDAY = '2026-10-12';
const DAYS = ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
const week = (monday: string): PlannedSession[] => DAYS.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
const sessions = [...week(MONDAY), ...week(addDays(MONDAY, 7))];
const input = (list: PlannedSession[], over: Partial<CheckInput> = {}): CheckInput => ({ sessions: list, logs: [], templates, today: TODAY, restDay: 4, goalDay: '2027-07-18', ...over });
const set = (list: PlannedSession[], id: string, patch: Partial<PlannedSession>) => list.map((s) => (s.id === id ? { ...s, ...patch } : s));
const budget = { preferredMinutes: 90, softFlexMinutes: 15 };
const dailyTimeBudget = { mon: budget, tue: budget, wed: budget, thu: { preferredMinutes: 10, softFlexMinutes: 15 }, fri: budget, sat: { preferredMinutes: 200, softFlexMinutes: 30 }, sun: { preferredMinutes: 200, softFlexMinutes: 30 } };

// A race on Saturday the 24th with 5 days of recovery, so the 25th to the 29th.
const RACE_DAY = '2026-10-10';
const race: PlannedSession = { id: 'race', templateId: 'tpl_race', scheduledDate: RACE_DAY, weekStartDate: '2026-10-05', status: 'planned', order: 9 };
const afterGoals = [{ date: RACE_DAY, days: 5 }];
const shortOf = (id: string) => templates.find((t) => t.id === id)!.durationVariants.short;
const withRace = [race, ...sessions];
const found = (list: PlannedSession[], over: Partial<CheckInput> = {}) => validateWeeks(input(list, { afterGoals, ...over })).filter((f) => f.rule === 'AFTER-GOAL');

describe('AFTER-GOAL: recovery after a race', () => {
  it('reports heavy leg strength and a hard training within the recovery, not outside it and not without a goal', () => {
    const list = found(withRace);
    expect(list.map((f) => f.subjectId)).toEqual([`${MONDAY}-2`]);
    expect(list[0].message).toContain('4 dagen na je wedstrijd');
    expect(validateWeeks(input(withRace)).some((f) => f.rule === 'AFTER-GOAL')).toBe(false);
    // A hard training on Monday the 26th, day 2.
    const hard = set(withRace, `${MONDAY}-0`, { templateId: 'tpl_tempo_run' });
    expect(found(hard).map((f) => f.subjectId).sort()).toEqual([`${MONDAY}-0`, `${MONDAY}-2`]);
  });

  it('a short long run is allowed, and short leg strength only from the third day', () => {
    const longShort = set(withRace, `${MONDAY}-6`, { scheduledDate: '2026-10-11', plannedMinutes: shortOf('tpl_long_run') });
    expect(found(longShort).map((f) => f.subjectId)).not.toContain(`${MONDAY}-6`);
    const lowerShort = set(withRace, `${MONDAY}-2`, { plannedMinutes: shortOf('tpl_lower_a') });
    expect(found(lowerShort)).toEqual([]);
    expect(found(set(lowerShort, `${MONDAY}-2`, { scheduledDate: '2026-10-12' })).map((f) => f.subjectId)).toEqual([`${MONDAY}-2`]);
  });

  it('the first day after the race stays with AFTER-TEST, without a double report', () => {
    const day1 = set(withRace, `${MONDAY}-5`, { scheduledDate: '2026-10-11', weekStartDate: '2026-10-05' });
    const all = validateWeeks(input(day1, { afterGoals })).filter((f) => f.subjectId === `${MONDAY}-5`);
    expect(all.map((f) => f.rule)).toEqual(['AFTER-TEST']);
  });

  it('what you pinned yourself stays: reported, not moved', () => {
    const own = set(withRace, `${MONDAY}-2`, { lock: { by: 'user', at: '' } });
    const r = repairWeeks(input(own, { afterGoals, dailyTimeBudget }));
    expect(r.sessions.find((s) => s.id === `${MONDAY}-2`)!.scheduledDate).toBe('2026-10-14');
    expect(r.remaining.some((f) => f.rule === 'AFTER-GOAL' && f.level === 1)).toBe(true);
  });

  it('moves a heavy leg day of the system to a day outside the recovery, reports it and leaves a second round silent', () => {
    const r = repairWeeks(input(withRace, { afterGoals, dailyTimeBudget }));
    const moved = r.repairs.filter((x) => x.rule === 'AFTER-GOAL');
    expect(moved).toHaveLength(1);
    const lower = r.sessions.find((s) => s.id === `${MONDAY}-2`)!;
    expect(lower.scheduledDate >= '2026-10-16' || lower.plannedMinutes === shortOf('tpl_lower_a')).toBe(true);
    expect(found(r.sessions)).toEqual([]);
    expect(repairWeeks(input(r.sessions, { afterGoals, dailyTimeBudget })).repairs).toEqual([]);
  });

  it('makes it lighter when there is no day outside the recovery in the week', () => {
    // Eight days of recovery: every day up to Sunday the 1st is taken.
    const long = [{ date: RACE_DAY, days: 8 }];
    const r = repairWeeks(input(withRace, { afterGoals: long, dailyTimeBudget }));
    const lower = r.sessions.find((s) => s.id === `${MONDAY}-2`)!;
    // Day 4: from day 3 the short version is allowed.
    expect(lower.plannedMinutes).toBe(shortOf('tpl_lower_a'));
    expect(r.repairs.some((x) => x.rule === 'AFTER-GOAL' && x.sessionId === `${MONDAY}-2`)).toBe(true);
    // A hard training becomes an easy run, or moves to the next week.
    const hard = set(withRace, `${MONDAY}-0`, { templateId: 'tpl_tempo_run', scheduledDate: '2026-10-13' });
    const h = repairWeeks(input(hard, { afterGoals: long, dailyTimeBudget }));
    const tempo = h.sessions.find((s) => s.id === `${MONDAY}-0`)!;
    expect(tempo.templateId === 'tpl_easy_run' || tempo.scheduledDate > '2026-10-18').toBe(true);
    expect(found(h.sessions, { afterGoals: long }).filter((f) => f.subjectId === `${MONDAY}-0`)).toEqual([]);
  });

  describe('a hard training that the recovery made easy comes back', () => {
    const tempo: PlannedSession = { id: 'tempo', templateId: 'tpl_tempo_run', scheduledDate: '2026-10-13', weekStartDate: MONDAY, status: 'planned', order: 1 };
    // Fourteen days of recovery: the whole week is taken and there is no other day.
    const long = [{ date: RACE_DAY, days: 14 }];
    const run = (list: PlannedSession[], goals: CheckInput['afterGoals']) => repairWeeks(input(list, { afterGoals: goals, dailyTimeBudget }));
    const eased = () => run([race, tempo], long);

    it('becomes an easy run with a mark of what it was and of which goal', () => {
      const r = eased();
      const s = r.sessions.find((x) => x.id === 'tempo')!;
      expect(s.templateId).toBe('tpl_easy_run');
      expect(s.afterGoal).toEqual({ templateId: 'tpl_tempo_run', date: RACE_DAY });
      expect(r.repairs.some((x) => x.rule === 'AFTER-GOAL' && x.sessionId === 'tempo')).toBe(true);
      // A second run with the same goal changes nothing.
      expect(run(r.sessions, long).repairs).toEqual([]);
    });

    it('comes back when the goal disappears or moves so far that the day is free', () => {
      const easy = eased().sessions;
      for (const goals of [[], [{ date: '2026-11-21', days: 14 }]]) {
        const back = run(easy, goals);
        const s = back.sessions.find((x) => x.id === 'tempo')!;
        expect(s.templateId).toBe('tpl_tempo_run');
        expect(s.afterGoal).toBeUndefined();
        expect(back.repairs.map((x) => x.sessionId)).toEqual(['tempo']);
        expect(run(back.sessions, goals).repairs).toEqual([]);
      }
    });

    it('stays easy as long as a goal still covers the day, also when it moves a day', () => {
      const easy = eased().sessions;
      const still = run(easy, [{ date: '2026-10-11', days: 14 }]);
      expect(still.sessions.find((x) => x.id === 'tempo')!.templateId).toBe('tpl_easy_run');
    });

    it('became yours (pinned) or already done: not put back, the mark goes away', () => {
      const easy = eased().sessions;
      const locked = easy.map((s) => (s.id === 'tempo' ? { ...s, lock: { by: 'user' as const, at: '' } } : s));
      const r = run(locked, []);
      const s = r.sessions.find((x) => x.id === 'tempo')!;
      expect(s.templateId).toBe('tpl_easy_run');
      expect(s.afterGoal).toBeUndefined();
    });
  });

  describe('the put-back loop leaves the history untouched', () => {
    const mark = { templateId: 'tpl_tempo_run', date: RACE_DAY };
    const marked = (id: string, date: string, patch: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId: 'tpl_easy_run', scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 1, afterGoal: mark, ...patch });
    const run = (list: PlannedSession[], over: Partial<CheckInput> = {}) => repairWeeks(input(list, { afterGoals: [], dailyTimeBudget, ...over }));

    it('a logged marked session stays exactly as it is, the mark too', () => {
      const logged = marked('done', '2026-10-14');
      const logs = [{ id: 'l', plannedSessionId: 'done', templateId: 'tpl_easy_run', type: 'cardio' as const, completedDate: '2026-10-14', completedAt: '', variant: 'full' as const, durationMinutes: 30, source: 'manual' as const }];
      const r = run([race, logged], { logs, today: '2026-10-16' });
      expect(r.sessions.find((s) => s.id === 'done')).toEqual(logged);
      expect(r.repairs).toEqual([]);
    });

    it('a marked session in the past stays exactly as it is, the mark too', () => {
      const past = marked('past', '2026-10-06', { weekStartDate: '2026-10-05' });
      const r = run([past]);
      expect(r.sessions.find((s) => s.id === 'past')).toEqual(past);
      expect(r.repairs).toEqual([]);
    });

    it('a future system session without a recovery window gets its hard training back', () => {
      const r = run([marked('later', '2026-10-14')]);
      const s = r.sessions.find((x) => x.id === 'later')!;
      expect(s.templateId).toBe('tpl_tempo_run');
      expect(s.afterGoal).toBeUndefined();
    });
  });

  it('the recovery of the one goal that is over no longer counts', () => {
    expect(found(withRace, { afterGoals: [{ date: '2026-09-26', days: 5 }] })).toEqual([]);
  });
});

describe('the week check does not put a heavy leg day on a day that already has another heavy leg day', () => {
  // Saturday the 6th is a race, with six days of recovery. In the next week Benen A and Bovenlichaam B share the
  // Friday, the hills are on Saturday and a long run on Sunday. Moving Benen A to the Saturday empties the full day but
  // puts two heavy leg days on one day.
  const MON = '2027-03-08';
  const row = (id: string, templateId: string, offset: number): PlannedSession => ({ id, templateId, scheduledDate: addDays(MON, offset), weekStartDate: MON, status: 'planned', order: offset });
  const layout = (): PlannedSession[] => [
    { id: 'race2', templateId: 'tpl_race', scheduledDate: '2027-03-06', weekStartDate: '2027-03-01', status: 'planned', order: 9 },
    row('rest', 'tpl_herstel', 0),
    row('up-a', 'tpl_upper_a', 1),
    row('easy', 'tpl_easy_run', 3),
    row('z-low', 'tpl_lower_a', 4),
    row('a-up-b', 'tpl_upper_b', 4),
    row('hills', 'tpl_hills_descent', 5),
    row('long', 'tpl_long_run', 6),
  ];
  const go = (list: PlannedSession[]) => repairWeeks({ sessions: list, logs: [], templates, today: '2027-02-15', restDay: 1, goalDay: '2027-07-18', afterGoals: [{ date: '2027-03-06', days: 6 }], dailyTimeBudget });

  it('Benen A does not land on the day of Heuvel afdaling', () => {
    const r = go(layout());
    const low = r.sessions.find((s) => s.id === 'z-low')!;
    const hills = r.sessions.find((s) => s.id === 'hills')!;
    expect(low.scheduledDate).not.toBe(hills.scheduledDate);
    expect(r.repairs.filter((x) => x.sessionId === 'z-low' && x.to === hills.scheduledDate)).toEqual([]);
  });

  it('a move that puts the same two heavy leg days closer together does not count as better', () => {
    const r = go(layout());
    const gap = (list: PlannedSession[]) => Math.abs(daysBetween(list.find((s) => s.id === 'z-low')!.scheduledDate, list.find((s) => s.id === 'hills')!.scheduledDate));
    expect(gap(r.sessions)).toBeGreaterThanOrEqual(gap(layout()));
  });
});

// The recovery after a closing, with rest days, a calm part and the noun of the goal. The trek ends on the 25th: rest
// on the 26th and the 27th, calm up to the 28th and recovery up to the 1st.
describe('AFTER-GOAL: the recovery after a closed goal', () => {
  const closing = [{ date: '2026-10-11', days: 7, restDays: 2, calmDays: 3, noun: 'tocht' as const }];
  const go = (list: PlannedSession[]) => repairWeeks(input(list, { afterGoals: closing, dailyTimeBudget }));
  const rest = (list: PlannedSession[]) => validateWeeks(input(list, { afterGoals: closing })).filter((f) => f.rule === 'AFTER-GOAL' && f.afterRest);

  it('on a rest day there is only a recovery training or walking, with the word tocht', () => {
    const list = rest(sessions);
    expect(list.map((f) => f.subjectId)).toEqual([`${MONDAY}-0`, `${MONDAY}-1`]);
    expect(list[0].message).toBe('Rustige duurloop 1 dag na je tocht, dan rust je (ma 12-10).');
    const walk = set(sessions, `${MONDAY}-0`, { templateId: 'tpl_herstel' });
    expect(rest(walk).map((f) => f.subjectId)).toEqual([`${MONDAY}-1`]);
  });

  it('what is on a rest day shifts out of the recovery of those days, or drops', () => {
    const r = go(sessions);
    expect(rest(r.sessions)).toEqual([]);
    for (const id of [`${MONDAY}-0`, `${MONDAY}-1`]) {
      const fix = r.repairs.find((x) => x.rule === 'AFTER-GOAL' && x.sessionId === id)!;
      expect(fix.removed ? fix.reason : fix.to > '2026-10-13').toBeTruthy();
      if (fix.removed) expect(fix.reason).toBe('je rust na je tocht');
    }
  });

  it('heavy leg strength in the easy part drops, with the word tocht', () => {
    const r = go(sessions);
    expect(r.repairs.find((x) => x.sessionId === `${MONDAY}-2`)).toMatchObject({ removed: true, reason: 'je herstelt nog van je tocht' });
    expect(r.sessions.some((s) => s.id === `${MONDAY}-2` && s.scheduledDate <= '2026-10-14')).toBe(false);
  });

  it('a race without closing keeps the old recovery, without rest days', () => {
    expect(found(withRace).some((f) => f.afterRest)).toBe(false);
    expect(found(withRace).every((f) => f.message.includes('na je wedstrijd') || !f.message.includes('na je'))).toBe(true);
  });
});

// Strength on a rest day goes instead of moving, nothing moves to a rest day, and a reason without a text of its own
// names the goal.
describe('AFTER-GOAL after a closing: strength out, never to a rest day, the right word', () => {
  const closing = [{ date: '2026-10-11', days: 7, restDays: 2, calmDays: 3, noun: 'tocht' as const }];
  const go = (list: PlannedSession[], goals: CheckInput['afterGoals'] = closing) => repairWeeks(input(list, { afterGoals: goals, dailyTimeBudget }));
  const restDays = ['2026-10-12', '2026-10-13'];

  it('strength on a rest day drops, a run shifts', () => {
    const r = go(sessions);
    expect(r.repairs.find((x) => x.sessionId === `${MONDAY}-1`)).toMatchObject({ removed: true, reason: 'je rust na je tocht' });
    expect(r.repairs.find((x) => x.sessionId === `${MONDAY}-0`)?.removed).toBeUndefined();
  });

  it('no training of the system ends up on a rest day', () => {
    const r = go(sessions);
    expect(r.sessions.filter((s) => restDays.includes(s.scheduledDate) && s.templateId !== 'tpl_herstel')).toEqual([]);
  });

  it('a repair without its own reason says tocht; an ordinary race keeps wedstrijd', () => {
    for (const x of go(sessions).repairs.filter((x) => x.rule === 'AFTER-GOAL')) expect(x.reason ?? '', x.sessionId).not.toContain('wedstrijd');
    expect(REPAIR_REASON['AFTER-GOAL']).toContain('je wedstrijd');
  });
});

// Heavy leg strength goes in the whole recovery after a closing, also after the calm part and also when it is short.
// Recovery from the 25th: rest on the 26th and the 27th, calm on the 28th only.
describe('AFTER-GOAL after a closing: no heavy leg day in the whole recovery', () => {
  const closing = [{ date: '2026-10-11', days: 7, restDays: 2, calmDays: 1, noun: 'wedstrijd' as const }];
  const legs = set(sessions, `${MONDAY}-2`, { scheduledDate: '2026-10-15', plannedMinutes: shortOf('tpl_lower_a') });

  it('also short and after the easy part it is a report, not without a closing', () => {
    expect(validateWeeks(input(legs, { afterGoals: closing, restDay: 1 })).some((f) => f.rule === 'AFTER-GOAL' && f.subjectId === `${MONDAY}-2`)).toBe(true);
    expect(validateWeeks(input(legs, { afterGoals: [{ date: '2026-10-11', days: 7 }], restDay: 1 })).some((f) => f.rule === 'AFTER-GOAL' && f.subjectId === `${MONDAY}-2`)).toBe(false);
  });

  it('it drops, not shortened and not moved', () => {
    const r = repairWeeks(input(legs, { afterGoals: closing, dailyTimeBudget, restDay: 1 }));
    expect(r.repairs.find((x) => x.sessionId === `${MONDAY}-2`)).toMatchObject({ removed: true, reason: 'je herstelt nog van je wedstrijd' });
    expect(r.sessions.some((s) => s.id === `${MONDAY}-2`)).toBe(false);
  });
});

describe('afterGoalWindows: in the planner the recovery runs up to and including Sunday', () => {
  it('until on Friday: the days up to the Monday of Fit stay part of the piece Terug', () => {
    const goal = {
      id: 'g', name: '10 km', createdAt: '', updatedAt: '', status: 'completed', targetDate: '2027-02-27',
      requirements: [{ id: 'd', kind: 'distance', scope: 'SINGLE_SESSION', target: { amount: 10, unit: 'km' } }],
      closing: { outcome: 'done', closedAt: '2027-02-28T08:00:00.000Z', next: 'direction', recovery: { from: '2027-02-28', noHardUntil: '2027-03-02', until: '2027-03-05' } },
    } as unknown as TrainingGoal;
    const [w] = afterGoalWindows([goal], undefined, undefined, '2027-02-28');
    expect(addDays(w.date, w.days)).toBe('2027-03-07');
    expect(afterGoalWindows([goal], undefined, undefined, '2027-03-08')).toEqual([]);
  });
});
