import { describe, it, expect } from 'vitest';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { planPass } from '../planning/planPass';
import { emptyDayText, restDaysToBringBack, REST_BACK_RULE } from './restDayBack';
import type { PlannedSession, SessionLog } from '../../models/training';

const { templates } = buildDefaultProgramData();

// A test run on Tuesday with a lot of standing still, seen on Wednesday.
const testLog: SessionLog = {
  id: 'log-test', templateId: 'tpl_test_run', type: 'cardio', completedDate: '2026-11-03', completedAt: '2026-11-03T10:00:00Z', variant: 'full', durationMinutes: 38, rpe: 9, source: 'manual',
  cardioData: { durationMinutes: 38, distanceKm: 6.1, source: 'manual' },
  bestEffort: { km: 5, minutes: 27.25, wholeKm: 6.1, wholeMinutes: 38, accepted: true, v: 2, stops: 5, stoppedSec: 124 },
} as SessionLog;

const lockUser = { by: 'user' as const, at: '2026-10-27T08:00:00Z' };
const lockProposal = { by: 'proposal' as const, proposalId: 'planchange-retest', at: '2026-11-04T08:00:00Z' };
const planned = (id: string, templateId: string, scheduledDate: string, weekStartDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0 });
// The usual week: Herstel on Monday the 2nd, the fixed rest day.
const standard = (): PlannedSession[] => [
  planned('upA', 'tpl_upper_a', '2026-11-04', '2026-11-02'),
  { ...planned('legs', 'tpl_lower_a', '2026-11-05', '2026-11-02'), lock: lockUser },
  planned('upB', 'tpl_upper_b', '2026-11-06', '2026-11-02'),
  planned('hills', 'tpl_hill_intervals', '2026-11-07', '2026-11-02'),
  planned('long', 'tpl_long_run', '2026-11-08', '2026-11-02'),
  planned('walk', 'tpl_herstel', '2026-11-09', '2026-11-09'),
  planned('upA2', 'tpl_upper_a', '2026-11-10', '2026-11-09'),
];
const inputs = (over: Partial<AdviceInputs> = {}): AdviceInputs => ({
  logs: [testLog], plannedSessions: standard(), templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-04', restDay: 1, ...over,
});
const restBack = (over: Partial<AdviceInputs> = {}) => computeAdvice(inputs(over)).find((a) => a.ruleId === REST_BACK_RULE);

// TEST-RETRY took Herstel away from Monday the 2nd for the long run.
function afterRetry(): PlannedSession[] {
  const retry = computeAdvice(inputs()).find((a) => a.ruleId === 'TEST-RETRY')!;
  expect(retry.proposal!.changes.find((c) => c.plannedSessionId === 'walk')).toMatchObject({ action: 'remove' });
  return applyPlanChangeItems(retry.proposal!.changes, standard(), undefined, lockProposal).sessions;
}
// Then the test and the long run went elsewhere, so Monday is empty again.
const moveAway = (sessions: PlannedSession[], id: string, to: string) => sessions.map((s) => (s.id === id ? { ...s, scheduledDate: to, weekStartDate: '2026-11-09', status: 'moved' as const, lock: lockUser } : s));

describe('REST-BACK: the rest day comes back when a proposal removed it', () => {
  it('after TEST-RETRY Herstel is on skipped with the slot of the proposal', () => {
    const walk = afterRetry().find((s) => s.id === 'walk')!;
    expect(walk.status).toBe('skipped');
    expect(walk.lock?.by).toBe('proposal');
  });

  it('says nothing while the long run is still on the rest day', () => {
    expect(restBack({ plannedSessions: afterRetry(), respondedIds: new Set(['retest:2026-11-03']) })).toBeUndefined();
  });

  it('proposes to put Herstel back as soon as the day is empty again', () => {
    const sessions = moveAway(afterRetry(), 'long', '2026-11-11');
    const a = restBack({ plannedSessions: sessions, respondedIds: new Set(['retest:2026-11-03']) })!;
    expect(a).toBeDefined();
    expect(a.id).toBe('restback:walk');
    // The title and the item name the same row: the name of what comes back.
    expect(a.title).toBe('Je herstelwandeling op maandag kan terug');
    expect(a.lead).toBe('Maandag 9 november staat weer leeg. Zet je hem terug?');
    expect(a.effect.startsWith('Met Akkoord')).toBe(true);
    expect(a.effect).toContain('Met Akkoord staat de herstelwandeling weer op maandag 9 november, zoals je week hem had.');
    expect(a.proposal!.issue).toBe(a.title);
    expect(a.proposal!.changes[0].reason).toContain('herstelwandeling');
    expect(`${a.title}${a.lead}${a.effect}${a.proposal!.consequences}${a.proposal!.changes[0].reason}`).not.toMatch(/rustdag/i);
    expect(a.effect).toContain('Liever niet');
    expect(`${a.title}${a.effect}${a.why}${a.brief}`).not.toMatch(/[\u2013\u2014]/);
    // One item: the skipped row itself comes back, without a second row next to it.
    expect(a.proposal!.changes).toHaveLength(1);
    expect(a.proposal!.changes[0]).toMatchObject({ plannedSessionId: 'walk', action: 'add', toDate: '2026-11-09', newSessionDraft: { templateId: 'tpl_herstel', scheduledDate: '2026-11-09', weekStartDate: '2026-11-09' } });
  });

  it('with Akkoord the same row is planned again, as its own row of the system', () => {
    const sessions = moveAway(afterRetry(), 'long', '2026-11-11');
    const a = restBack({ plannedSessions: sessions, respondedIds: new Set(['retest:2026-11-03']) })!;
    const { sessions: after, unsupported } = applyPlanChangeItems(a.proposal!.changes, sessions, () => 'nieuw', { by: 'proposal', at: 'x' });
    expect(unsupported).toEqual([]);
    expect(after).toHaveLength(sessions.length);
    const walk = after.find((s) => s.id === 'walk')!;
    expect(walk).toMatchObject({ status: 'planned', scheduledDate: '2026-11-09' });
    expect(walk.lock).toBeUndefined();
    // After that there is nothing left to ask.
    expect(restBack({ plannedSessions: after, respondedIds: new Set(['retest:2026-11-03']) })).toBeUndefined();
  });

  it('the planning round after Akkoord leaves Herstel on Monday 9 November, and REST-BACK and TEST-RETRY stay away', () => {
    const sessions = moveAway(afterRetry(), 'long', '2026-11-11');
    const a = restBack({ plannedSessions: sessions, respondedIds: new Set(['retest:2026-11-03']) })!;
    const applied = applyPlanChangeItems(a.proposal!.changes, sessions, () => 'nieuw', { by: 'proposal', at: 'x' }).sessions;
    let n = 0;
    const pass = planPass(applied, { today: '2026-11-04', logs: [testLog], templates, program: null, blocks: [], restDay: 1, newId: () => `pass-${n++}` });
    const walk = pass.sessions.find((s) => s.id === 'walk')!;
    expect(walk).toMatchObject({ status: 'planned', scheduledDate: '2026-11-09' });
    expect(pass.repairs.filter((r) => JSON.stringify(r).includes('"walk"'))).toEqual([]);
    // With a declined TEST-RETRY and also without that answer, TEST-RETRY must not come back, because the test is
    // already planned.
    for (const responded of [new Set(['retest:2026-11-03']), new Set<string>()]) {
      const after = computeAdvice(inputs({ plannedSessions: pass.sessions, respondedIds: responded }));
      expect(after.filter((x) => x.ruleId === REST_BACK_RULE || x.ruleId === 'TEST-RETRY')).toEqual([]);
    }
  });

  it('says nothing when you skipped the rest day yourself', () => {
    const sessions = standard().map((s) => (s.id === 'walk' ? { ...s, status: 'skipped' as const, lock: lockUser } : s));
    expect(restDaysToBringBack({ plannedSessions: sessions, logs: [testLog], templates, today: '2026-11-04', restDay: 1 })).toEqual([]);
    expect(restBack({ plannedSessions: sessions })).toBeUndefined();
  });

  it('says nothing with a skipped row without a slot or with the flag of a vacation', () => {
    const plain = standard().map((s) => (s.id === 'walk' ? { ...s, status: 'skipped' as const } : s));
    expect(restDaysToBringBack({ plannedSessions: plain, logs: [], templates, today: '2026-11-04', restDay: 1 })).toEqual([]);
    const leave = standard().map((s) => (s.id === 'walk' ? { ...s, status: 'skipped' as const, lock: lockProposal, leave: { periodId: 'p', role: 'dropped' as const } } : s));
    expect(restDaysToBringBack({ plannedSessions: leave, logs: [], templates, today: '2026-11-04', restDay: 1 })).toEqual([]);
  });

  it('says nothing when something was logged that day, the day is past or it is not your fixed rest day', () => {
    const sessions = moveAway(afterRetry(), 'long', '2026-11-11');
    const walked: SessionLog = { ...testLog, id: 'log-walk', templateId: 'tpl_easy_run', completedDate: '2026-11-09', completedAt: '2026-11-09T10:00:00Z', bestEffort: undefined } as SessionLog;
    const base = { plannedSessions: sessions, templates, restDay: 1 };
    expect(restDaysToBringBack({ ...base, logs: [walked], today: '2026-11-04' })).toEqual([]);
    expect(restDaysToBringBack({ ...base, logs: [], today: '2026-11-10' })).toEqual([]);
    expect(restDaysToBringBack({ ...base, logs: [], today: '2026-11-04', restDay: 7 })).toEqual([]);
  });

  it('says nothing when the week already has its rest on another day', () => {
    const sessions = [...moveAway(afterRetry(), 'long', '2026-11-11'), planned('walk2', 'tpl_herstel', '2026-11-12', '2026-11-09')];
    expect(restDaysToBringBack({ plannedSessions: sessions, logs: [], templates, today: '2026-11-04', restDay: 1 })).toEqual([]);
  });

  it('does not ask again after Liever niet and is silent when the setting is off', () => {
    const sessions = moveAway(afterRetry(), 'long', '2026-11-11');
    expect(restBack({ plannedSessions: sessions, respondedIds: new Set(['retest:2026-11-03', 'restback:walk']) })).toBeUndefined();
    expect(restBack({ plannedSessions: sessions, respondedIds: new Set(['retest:2026-11-03']), restDayBack: false })).toBeUndefined();
  });

  it('never touches history: a logged or past row does not come back', () => {
    const sessions = moveAway(afterRetry(), 'long', '2026-11-11');
    const logged: SessionLog = { ...testLog, id: 'log-h', templateId: 'tpl_herstel', type: 'recovery', plannedSessionId: 'walk', completedDate: '2026-11-09', completedAt: '2026-11-09T10:00:00Z', bestEffort: undefined } as SessionLog;
    expect(restDaysToBringBack({ plannedSessions: sessions, logs: [logged], templates, today: '2026-11-04', restDay: 1 })).toEqual([]);
  });
});

// Two trainings done in the week, Saturday and Sunday skipped by you, and Monday free after TEST-RETRY.
describe('REST-BACK: no rest day back after two days of rest', () => {
  const done = (id: string, templateId: string, type: SessionLog['type'], date: string, plannedSessionId?: string): SessionLog => ({ ...testLog, id, templateId, type, plannedSessionId, completedDate: date, completedAt: `${date}T10:00:00Z`, bestEffort: undefined } as SessionLog);
  const restWeekend = (): PlannedSession[] => [
    planned('upA', 'tpl_upper_a', '2026-11-04', '2026-11-02'),
    { ...planned('legs', 'tpl_lower_a', '2026-11-07', '2026-11-02'), status: 'skipped', lock: lockUser },
    { ...planned('retest', 'tpl_test_run', '2026-11-08', '2026-11-02'), status: 'skipped', lock: lockUser, movedFromDate: '2026-11-07' },
    { ...planned('upB', 'tpl_upper_b', '2026-11-08', '2026-11-02'), status: 'skipped', lock: lockUser },
    { ...planned('walk', 'tpl_herstel', '2026-11-09', '2026-11-09'), status: 'skipped', lock: lockProposal },
    planned('upA2', 'tpl_upper_a', '2026-11-10', '2026-11-09'),
    planned('long', 'tpl_long_run', '2026-11-15', '2026-11-09'),
  ];
  const twoDone = [testLog, done('log-upA', 'tpl_upper_a', 'strength', '2026-11-04', 'upA')];
  const at = (over: Partial<AdviceInputs> = {}) => computeAdvice(inputs({ plannedSessions: restWeekend(), logs: twoDone, asOf: '2026-11-08', respondedIds: new Set(['retest:2026-11-03']), ...over }));

  it('gives no REST-BACK after a weekend without training', () => {
    expect(at().find((a) => a.ruleId === REST_BACK_RULE)).toBeUndefined();
    expect(restDaysToBringBack({ plannedSessions: restWeekend(), logs: twoDone, templates, today: '2026-11-08', restDay: 1 })).toEqual([]);
  });

  it('the catch-up proposal for the skipped test run does come, on that Monday', () => {
    const room = at().find((a) => a.ruleId === 'TEST-MAKE-ROOM')!;
    expect(room).toBeDefined();
    expect(room.proposal!.changes).toContainEqual(expect.objectContaining({ plannedSessionId: 'retest', action: 'move', toDate: '2026-11-09' }));
  });

  it('after an ordinary training day REST-BACK comes, with a missed long run that does not fit on Monday', () => {
    // Saturday is logged, and Sunday has a missed long run that SKIPPED-KEY-TO-REST or MISSED-CATCH-UP wants on Monday.
    const sessions = restWeekend().filter((s) => s.id !== 'retest');
    const logs = [...twoDone, done('log-run', 'tpl_easy_run', 'cardio', '2026-11-07')];
    const advice = computeAdvice(inputs({ plannedSessions: sessions, logs, asOf: '2026-11-08', respondedIds: new Set(['retest:2026-11-03']) }));
    expect(advice.find((a) => a.ruleId === REST_BACK_RULE)).toBeDefined();
    const withLong = [...sessions, planned('long0', 'tpl_long_run', '2026-11-07', '2026-11-02')];
    const advice2 = computeAdvice(inputs({ plannedSessions: withLong, logs: [...twoDone, done('log-run', 'tpl_easy_run', 'cardio', '2026-11-08')], asOf: '2026-11-08', respondedIds: new Set(['retest:2026-11-03']) }));
    expect(advice2.find((a) => a.ruleId === REST_BACK_RULE)).toBeUndefined();
  });

  it('a logged training on one of those two days does count as load', () => {
    // Something was done on Saturday without a plan: then the rest day may come back when nothing important is left to
    // catch up.
    const noTest = restWeekend().filter((s) => s.id !== 'retest');
    const logs = [...twoDone, done('log-run', 'tpl_easy_run', 'cardio', '2026-11-07')];
    expect(restDaysToBringBack({ plannedSessions: noTest, logs, templates, today: '2026-11-08', restDay: 1 }).map((s) => s.id)).toEqual(['walk']);
  });

  it('a recovery walk or a skipped training does not count as load', () => {
    const noTest = restWeekend().filter((s) => s.id !== 'retest');
    const logs = [...twoDone, done('log-walk', 'tpl_herstel', 'recovery', '2026-11-07')];
    expect(restDaysToBringBack({ plannedSessions: noTest, logs, templates, today: '2026-11-08', restDay: 1 })).toEqual([]);
  });

  it('a training still to come on the day before counts as load', () => {
    const noTest = restWeekend().filter((s) => s.id !== 'retest').map((s) => (s.id === 'upB' ? { ...s, status: 'planned' as const, lock: undefined } : s));
    expect(restDaysToBringBack({ plannedSessions: noTest, logs: twoDone, templates, today: '2026-11-08', restDay: 1 }).map((s) => s.id)).toEqual(['walk']);
  });

  it('a missed test or key training that fits on the day goes first, also after an ordinary training day', () => {
    // Sunday was trained as usual but the test run of Saturday was skipped, so Monday stays free to catch up.
    const sessions = restWeekend().map((s) => (s.id === 'upB' ? { ...s, status: 'planned' as const, lock: undefined } : s.id === 'retest' ? { ...s, scheduledDate: '2026-11-07' } : s));
    const logs = [...twoDone, done('log-upB', 'tpl_upper_b', 'strength', '2026-11-08', 'upB')];
    expect(restDaysToBringBack({ plannedSessions: sessions, logs, templates, today: '2026-11-08', restDay: 1 })).toEqual([]);
    // A test that a proposal dropped does not count as missed.
    const byProposal = sessions.map((s) => (s.id === 'retest' ? { ...s, lock: lockProposal } : s));
    expect(restDaysToBringBack({ plannedSessions: byProposal, logs, templates, today: '2026-11-08', restDay: 1 }).map((s) => s.id)).toEqual(['walk']);
  });

  it('reads the key training of your goal and keeps hard next to hard out (M2)', () => {
    // On Saturday a tempo run that you skipped, and a usual training on Sunday.
    const sessions = restWeekend().filter((s) => s.id !== 'retest').map((s) => (s.id === 'upB' ? { ...s, status: 'planned' as const, lock: undefined } : s.id === 'legs' ? { ...s, templateId: 'tpl_tempo_run' } : s));
    const logs = [...twoDone, done('log-upB', 'tpl_upper_b', 'strength', '2026-11-08', 'upB')];
    const base = { plannedSessions: sessions, logs, templates, today: '2026-11-08', restDay: 1 };
    // Without a goal a tempo run is no key training, so the rest day may come back.
    expect(restDaysToBringBack(base).map((s) => s.id)).toEqual(['walk']);
    // With a 10 km it is, and it fits on Monday, so the day stays free to catch up.
    expect(restDaysToBringBack({ ...base, keyFocus: { goal: 'run_race', variant: '10k' } })).toEqual([]);
    // With intervals on Tuesday it does not fit, hard next to hard, so the rest day comes back.
    const withIntervals = [...sessions, planned('int', 'tpl_intervals', '2026-11-10', '2026-11-09')];
    expect(restDaysToBringBack({ ...base, plannedSessions: withIntervals, keyFocus: { goal: 'run_race', variant: '10k' } }).map((s) => s.id)).toEqual(['walk']);
  });

  it('a missed leg day that does not make the 48 hours does not hold up the rest day', () => {
    // A missed mountain hike does not fit on Monday next to a heavy Benen A on Tuesday, so the rest day may come back.
    const sessions = [...restWeekend().filter((s) => s.id !== 'retest').map((s) => (s.id === 'upB' ? { ...s, status: 'planned' as const, lock: undefined } : s)), planned('legs2', 'tpl_lower_a', '2026-11-10', '2026-11-09')]
      .map((s) => (s.id === 'legs' ? { ...s, templateId: 'tpl_mountain_hike' } : s));
    const logs = [...twoDone, done('log-upB', 'tpl_upper_b', 'strength', '2026-11-08', 'upB')];
    // Without a leg day next to it, the mountain hike of Saturday fits on Monday and goes first.
    expect(restDaysToBringBack({ plannedSessions: sessions.filter((s) => s.id !== 'legs2'), logs, templates, today: '2026-11-08', restDay: 1 })).toEqual([]);
    // With a heavy Benen A on Tuesday it does not fit within 48 hours, so the rest day comes back.
    expect(restDaysToBringBack({ plannedSessions: sessions, logs, templates, today: '2026-11-08', restDay: 1 }).map((s) => s.id)).toEqual(['walk']);
  });
});

describe('Week: an empty day on your fixed rest day', () => {
  it('is called Rustdag, with your fixed rest day as second line', () => {
    expect(emptyDayText('2026-11-09', 1)).toEqual({ rest: true, title: 'Rustdag', line: 'je vaste rustdag' });
  });

  it('another empty day stays Vrij, niets gepland', () => {
    expect(emptyDayText('2026-11-10', 1)).toEqual({ rest: false, title: 'Vrij', line: 'niets gepland' });
    expect(emptyDayText('2026-11-15', 7)).toMatchObject({ rest: true, title: 'Rustdag' });
    expect(emptyDayText('2026-11-09', undefined)).toMatchObject({ rest: false, title: 'Vrij' });
  });

  it('when the rest of that week is on another day (after REST-SWAP or REST-PULL), the empty rest day is just Vrij', () => {
    const byId = new Map(templates.map((t) => [t.id, t]));
    const moved = [planned('walk', 'tpl_herstel', '2026-11-10', '2026-11-09'), planned('easy', 'tpl_easy_run', '2026-11-12', '2026-11-09')];
    expect(emptyDayText('2026-11-09', 1, moved, byId)).toEqual({ rest: false, title: 'Vrij', line: 'niets gepland' });
    // A skipped Herstel elsewhere does not count as the rest of the week.
    const skipped = [{ ...moved[0], status: 'skipped' as const }, moved[1]];
    expect(emptyDayText('2026-11-09', 1, skipped, byId)).toMatchObject({ rest: true, title: 'Rustdag' });
    // Herstel in another week does not count either.
    const otherWeek = [planned('walk', 'tpl_herstel', '2026-11-17', '2026-11-16')];
    expect(emptyDayText('2026-11-09', 1, otherWeek, byId)).toMatchObject({ rest: true, title: 'Rustdag' });
  });
});
