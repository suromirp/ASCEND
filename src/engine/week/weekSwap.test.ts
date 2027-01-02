import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { DailyTimeBudget, Weekday } from '../../models/goalEngineConfig';
import { dayVerdicts, type DragContext } from './weekDrag';
import { lockLevel, type CheckInput } from './weekValidator';
import { repairWeeks } from './weekRepair';
import { planPass } from '../planning/planPass';
import { restoredRow } from '../running/testMoveRestore';
import { checkSwap, decideSwap, legsCloseAfterSwap, swapOptions, swapRows, SWAP_LEGS, SWAP_TEST, withSwapVerdicts } from './weekSwap';

// The week starts on a Monday, seen on Tuesday.
const { templates, program } = buildDefaultProgramData();
const MON = '2026-09-28';
const ASOF = '2026-09-29';
const s = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: MON, status: 'planned', order: 0, ...extra });
const day = (m: number): DailyTimeBudget => ({ preferredMinutes: m, softFlexMinutes: 15 });
const roomy: Partial<Record<Weekday, DailyTimeBudget>> = { mon: day(300), tue: day(300), wed: day(300), thu: day(300), fri: day(300), sat: day(300), sun: day(300) };
const ctx = (sessions: PlannedSession[], over: Partial<DragContext> = {}): DragContext => ({ sessions, templates, logs: [], program, dailyTimeBudget: roomy, sameDayPairingPreference: 'automatic', asOf: ASOF, move: {}, ...over });
const lock = { by: 'user' as const, at: '2026-09-29T10:00:00.000Z' };

// Benen A on Wednesday, an easy run on Thursday, upper body on Saturday and the long run on Sunday.
const week = () => [
  s('lowerA', 'tpl_lower_a', '2026-09-30'),
  s('easy', 'tpl_easy_run', '2026-10-01'),
  s('upperA', 'tpl_upper_a', '2026-10-03'),
  s('long', 'tpl_long_run', '2026-10-04'),
];

describe('checkSwap', () => {
  it('two sessions that swap days without a conflict are clean', () => {
    const c = checkSwap(ctx(week()), 'easy', 'upperA');
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.asks).toEqual([]);
    expect(c.proposal.swap).toBe(true);
    expect(c.proposal.resolved).toBe(true);
    expect(c.proposal.changes.map((x) => [x.sessionId, x.fromDate, x.toDate])).toEqual([
      ['easy', '2026-10-01', '2026-10-03'],
      ['upperA', '2026-10-03', '2026-10-01'],
    ]);
    expect(decideSwap(c).action).toBe('apply');
  });

  it('leg strength the day before the long endurance run asks for Akkoord, with the dry fact', () => {
    const c = checkSwap(ctx(week()), 'lowerA', 'upperA');
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.asks.length).toBeGreaterThan(0);
    expect(c.asks[0]).toMatch(/op zaterdag 3 oktober valt dicht op Lange duurloop/);
    expect(c.asks[0]).toContain('Liefst 48 uur ertussen.');
    const d = decideSwap(c);
    expect(d.action).toBe('ask');
    expect(d.proposal.resolved).toBe(false);
    expect(d.proposal.reason).toBe(c.asks.join(' '));
  });

  it('a walk of a trek does not trade days, so a training lands beside it', () => {
    const trek = [{ id: 't', kind: 'trek' as const, startDate: '2026-10-03', endDate: '2026-10-03' }];
    const rows = week().map((x) => (x.id === 'upperA' ? { ...x, templateId: 'tpl_easy_run', leave: { periodId: 't', role: 'placed' as const } } : x));
    const c = ctx(rows, { move: { leave: trek } });
    expect(checkSwap(c, 'easy', 'upperA').ok).toBe(false);
    expect(checkSwap(c, 'upperA', 'easy').ok).toBe(false);
    const day = withSwapVerdicts(c, 'easy', dayVerdicts(c, 'easy', MON)).find((v) => v.date === '2026-10-03');
    expect(day).toMatchObject({ droppable: true, ask: true });
    expect(day?.swapWithId).toBeUndefined();
  });

  it('your rest day asks for Akkoord', () => {
    const c = checkSwap(ctx(week(), { move: { restDay: 6 } }), 'easy', 'upperA');
    expect(c.ok && c.asks).toEqual(['Zaterdag 3 oktober is je rustdag.']);
  });

  it('a day where the time does not fit asks for Akkoord', () => {
    const c = checkSwap(ctx(week(), { dailyTimeBudget: { ...roomy, thu: day(20) } }), 'easy', 'upperA');
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.asks).toHaveLength(1);
    expect(c.asks[0]).toMatch(/^Bovenlichaam .* duurt \d+ min, meer dan je op donderdag 1 oktober wilt trainen\.$/);
  });

  it('a test is only swapped with Akkoord', () => {
    const sessions = [s('test', 'tpl_test_run', '2026-10-02'), s('upperA', 'tpl_upper_a', '2026-10-03')];
    const c = checkSwap(ctx(sessions), 'test', 'upperA');
    expect(c.ok && c.asks).toEqual([SWAP_TEST]);
    // Only a test: Akkoord stays the main button, as when moving.
    const d = decideSwap(c);
    expect(d.action).toBe('ask');
    expect(d.proposal.resolved).toBe(true);
  });

  it('a conflict, your rest day or too little time: Liever niet is the main button (resolved false)', () => {
    const clash = checkSwap(ctx(week()), 'lowerA', 'upperA');
    const rest = checkSwap(ctx(week(), { move: { restDay: 6 } }), 'easy', 'upperA');
    const time = checkSwap(ctx(week(), { dailyTimeBudget: { ...roomy, thu: day(20) } }), 'easy', 'upperA');
    for (const c of [clash, rest, time]) {
      if (!c.ok) throw new Error('verwacht ok');
      expect(c.hard).toBe(true);
      expect(decideSwap(c).proposal.resolved).toBe(false);
    }
    const clean = checkSwap(ctx(week()), 'easy', 'upperA');
    if (!clean.ok) throw new Error('verwacht ok');
    expect(decideSwap(clean, { legsClose: true }).proposal.resolved).toBe(false);
  });

  it('a swap that puts together two sessions you had better not combine says so quietly', () => {
    // An easy run is next to a tempo run on Thursday, and the intervals take its place.
    const sessions = [s('int', 'tpl_intervals', '2026-09-29'), s('easy', 'tpl_easy_run', '2026-10-01'), s('tempo', 'tpl_tempo_run', '2026-10-01')];
    const c = checkSwap(ctx(sessions), 'int', 'easy');
    if (!c.ok) throw new Error('verwacht ok');
    expect(c.hints).toEqual(['Intervallen komt op donderdag 1 oktober samen met Tempoloop. Beter niet op één dag.']);
    expect(swapOptions(ctx(sessions), 'int').find((o) => o.session.id === 'easy')?.hint).toBe(c.asks.length > 0 ? 'vraagt eerst Akkoord' : 'beter niet op één dag');
  });

  it('not: the same day, another week, logged, past, a rest walk, a race', () => {
    const logs: SessionLog[] = [{ id: 'l', plannedSessionId: 'easy', templateId: 'tpl_easy_run', type: 'run', variant: 'full', completedDate: '2026-10-01', completedAt: '2026-10-01T08:00:00.000Z', source: 'manual', durationMinutes: 40 } as unknown as SessionLog];
    const sessions = [
      ...week(),
      s('upperB', 'tpl_upper_b', '2026-10-01'),
      s('next', 'tpl_easy_run', '2026-10-06', { weekStartDate: '2026-10-05' }),
      s('past', 'tpl_upper_b', '2026-09-28'),
      s('walk', 'tpl_herstel', '2026-10-02'),
      s('race', 'tpl_race', '2026-10-02'),
    ];
    expect(checkSwap(ctx(sessions), 'easy', 'upperB').ok).toBe(false);
    expect(checkSwap(ctx(sessions), 'upperA', 'next').ok).toBe(false);
    expect(checkSwap(ctx(sessions, { logs }), 'easy', 'upperA').ok).toBe(false);
    expect(checkSwap(ctx(sessions), 'past', 'upperA').ok).toBe(false);
    expect(checkSwap(ctx(sessions), 'walk', 'upperA').ok).toBe(false);
    expect(checkSwap(ctx(sessions), 'race', 'upperA').ok).toBe(false);
  });

  it('to a vacation day asks first', () => {
    const c = checkSwap(ctx(week(), { move: { leave: [{ id: 'v', kind: 'no_training', startDate: '2026-10-03', endDate: '2026-10-03' }] } }), 'easy', 'upperA');
    expect(c.ok).toBe(true);
    expect(JSON.stringify(c)).toContain('je hebt dan vakantie.');
  });

  it('two heavy leg days back to back that the rules do not see as a conflict also ask', () => {
    const c = checkSwap(ctx(week()), 'easy', 'upperA');
    if (!c.ok) throw new Error('verwacht ok');
    const d = decideSwap(c, { legsClose: true });
    expect(d.action).toBe('ask');
    expect(d.proposal.reason).toContain(SWAP_LEGS);
  });

  it('when a conflict of the 48 hours already says it, not once more', () => {
    const c = checkSwap(ctx(week()), 'lowerA', 'upperA');
    if (!c.ok) throw new Error('verwacht ok');
    expect(decideSwap(c, { legsClose: true }).proposal.reason).not.toContain(SWAP_LEGS);
  });

  it('no thought dashes in the sentences', () => {
    const c = checkSwap(ctx(week(), { move: { restDay: 6 } }), 'lowerA', 'upperA');
    if (!c.ok) throw new Error('verwacht ok');
    expect(c.asks.join(' ') + c.proposal.reason).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('swapOptions', () => {
  it('only sessions of the same week that may move, on another day', () => {
    const sessions = [
      ...week(),
      s('walk', 'tpl_herstel', '2026-10-02'),
      s('past', 'tpl_upper_b', '2026-09-28'),
      s('skipped', 'tpl_upper_b', '2026-10-02', { status: 'skipped' }),
      s('next', 'tpl_easy_run', '2026-10-06', { weekStartDate: '2026-10-05' }),
    ];
    const options = swapOptions(ctx(sessions), 'easy');
    expect(options.map((o) => o.session.id)).toEqual(['lowerA', 'upperA', 'long']);
    expect(options.find((o) => o.session.id === 'upperA')?.tone).toBe('ok');
  });

  it('nothing for a session that may not move itself', () => {
    expect(swapOptions(ctx([...week(), s('walk', 'tpl_herstel', '2026-10-02')]), 'walk')).toEqual([]);
  });
});

describe('withSwapVerdicts', () => {
  it('a day with exactly one session that may move becomes Ruilen', () => {
    const c = ctx(week());
    const v = withSwapVerdicts(c, 'easy', dayVerdicts(c, 'easy', MON));
    const sat = v.find((x) => x.date === '2026-10-03')!;
    expect(sat).toMatchObject({ kind: 'swap', droppable: true, tone: 'ok', swapWithId: 'upperA' });
    expect(sat.chip).toBe('Ruilen');
    expect(sat.line).toMatch(/^Zaterdag 3 oktober\. Ruilen met /);
    // A free day stays a free day.
    expect(v.find((x) => x.date === '2026-10-02')?.kind).toBe('free');
  });

  it('a swap that conflicts is amber', () => {
    const c = ctx(week());
    const sat = withSwapVerdicts(c, 'lowerA', dayVerdicts(c, 'lowerA', MON)).find((x) => x.date === '2026-10-03')!;
    expect(sat).toMatchObject({ kind: 'swap', tone: 'warn', ask: true });
    // One fact and the short question. The chip is always short, and the name is in the sheet.
    expect(sat.line).toMatch(/^Zaterdag 3 oktober\. [^.]+\.(?: [^.]+\.)? Als je loslaat, komt eerst de vraag\.$/);
  });

  it('two sessions on the day: just move as before', () => {
    const sessions = [...week(), s('tempo', 'tpl_tempo_run', '2026-10-03')];
    const c = ctx(sessions);
    const before = dayVerdicts(c, 'easy', MON);
    const sat = (v: typeof before) => v.find((x) => x.date === '2026-10-03');
    expect(sat(withSwapVerdicts(c, 'easy', before))).toEqual(sat(before));
  });

  it('a session that may not move on the day: just move', () => {
    const sessions = [...week(), s('walk', 'tpl_herstel', '2026-10-02')];
    const c = ctx(sessions);
    const fri = withSwapVerdicts(c, 'easy', dayVerdicts(c, 'easy', MON)).find((x) => x.date === '2026-10-02')!;
    expect(fri.kind).toBe('shared');
  });

  it('a missed session you catch up never swaps', () => {
    const sessions = [s('missed', 'tpl_easy_run', '2026-09-28'), s('upperA', 'tpl_upper_a', '2026-10-03')];
    const c = ctx(sessions);
    const before = dayVerdicts(c, 'missed', MON);
    expect(withSwapVerdicts(c, 'missed', before)).toEqual(before);
  });
});

describe('swapRows', () => {
  it('both get your slot and where they came from', () => {
    const [a, b] = swapRows(s('easy', 'tpl_easy_run', '2026-10-01'), s('upperA', 'tpl_upper_a', '2026-10-03'), lock);
    expect(a).toMatchObject({ id: 'easy', scheduledDate: '2026-10-03', status: 'moved', movedFromDate: '2026-10-01', lock });
    expect(b).toMatchObject({ id: 'upperA', scheduledDate: '2026-10-01', status: 'moved', movedFromDate: '2026-10-03', lock });
  });

  it('back on its own day it belongs to the plan again, as with Verplaatsen', () => {
    const [a] = swapRows(s('easy', 'tpl_easy_run', '2026-10-03', { status: 'moved', movedFromDate: '2026-10-01', lock }), s('upperA', 'tpl_upper_a', '2026-10-01'), lock);
    expect(a).toMatchObject({ scheduledDate: '2026-10-01', status: 'planned', movedFromDate: undefined, lock: undefined });
  });

  it('a row of yours that the plan removed keeps wasYours when swapping and swapping back', () => {
    const mine = { ...lock, wasYours: true as const };
    const orig = s('easy', 'tpl_easy_run', '2026-10-01', { lock: mine });
    const [away] = swapRows(orig, s('upperA', 'tpl_upper_a', '2026-10-03'), lock);
    expect(away.lock).toEqual(mine);
    const [back] = swapRows(away, s('upperA', 'tpl_upper_a', '2026-10-01'), lock);
    expect(back).toMatchObject({ scheduledDate: '2026-10-01', status: 'planned', lock: mine });
  });

  it('the whole chain Toch doen, swap, swap back starts at restoredRow and keeps wasYours', () => {
    const planLock = { by: 'proposal' as const, proposalId: 'p1', at: '2026-09-28T09:00:00.000Z' };
    // The plan took the row away, skipped with the lock of a proposal, and you choose Toch doen.
    const skipped = s('easy', 'tpl_easy_run', '2026-10-01', { status: 'skipped', lock: planLock });
    const doneAgain = restoredRow(skipped, '2026-10-01', lock);
    expect(doneAgain).toMatchObject({ status: 'planned', scheduledDate: '2026-10-01', lock: { ...lock, wasYours: true } });
    const upper = s('upperA', 'tpl_upper_a', '2026-10-03');
    const [away, upperAway] = swapRows(doneAgain, upper, lock);
    expect(away).toMatchObject({ scheduledDate: '2026-10-03', status: 'moved', movedFromDate: '2026-10-01', lock: { ...lock, wasYours: true } });
    const [back, upperBack] = swapRows(away, upperAway, lock);
    expect(back).toMatchObject({ scheduledDate: '2026-10-01', status: 'planned', movedFromDate: undefined, lock: { ...lock, wasYours: true } });
    expect(upperBack).toMatchObject({ scheduledDate: '2026-10-03', status: 'planned', movedFromDate: undefined, lock: undefined });
  });

  it.each([
    ['by your Toch doen after your own skip', restoredRow(s('legs', 'tpl_lower_a', '2026-10-01', { status: 'skipped' }), '2026-10-01', lock)],
    ['by a proposal you accepted', s('legs', 'tpl_lower_a', '2026-10-01', { plannedMinutes: 45, lock: { by: 'proposal', proposalId: 'p1', at: '2026-09-28T09:00:00.000Z' } })],
  ])('a row fixed on its own day %s is fixed again after swapping back', (_name, fixed) => {
    const [away, upperAway] = swapRows(fixed, s('upperA', 'tpl_upper_a', '2026-10-03'), lock);
    const [back, upperBack] = swapRows(away, upperAway, lock);
    expect(back).toMatchObject({ scheduledDate: '2026-10-01', status: 'planned', movedFromDate: undefined, lock });
    expect(back.plannedMinutes).toBe(fixed.plannedMinutes);
    expect(upperBack.lock).toBeUndefined();
  });

  it('the week follows the day', () => {
    const [a] = swapRows(s('a', 'tpl_easy_run', '2026-10-04'), s('b', 'tpl_upper_a', '2026-09-29'), lock);
    expect(a.weekStartDate).toBe(MON);
  });
});

describe('legsCloseAfterSwap', () => {
  // Hill sprints on Monday and the long run on Saturday, both placed that way by you.
  const M = '2026-10-05';
  const row = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: M, status: 'planned', order: 0, ...over });
  const input = (sessions: PlannedSession[]): CheckInput => ({ sessions, logs: [], templates, today: M, restDay: 7, goalDay: '2027-08-01' });
  it('a swap that puts hills and the long endurance run side by side outside their own days counts', () => {
    const sessions = [
      row('hills', 'tpl_hills_descent', '2026-10-05', { status: 'moved', movedFromDate: '2026-10-10', lock }),
      row('easy', 'tpl_easy_run', '2026-10-06'),
      row('long', 'tpl_long_run', '2026-10-09', { plannedMinutes: 45 }),
    ];
    expect(legsCloseAfterSwap(input(sessions), 'easy', 'long')).toBe(true);
    expect(legsCloseAfterSwap(input(sessions), 'hills', 'easy')).toBe(false);
  });
});

describe('a swapped pair stays in place', () => {
  // Benen A and Bovenlichaam A were swapped although Week asked first, so Benen A is on the day before the long run.
  const [lower, upper] = swapRows(s('lowerA', 'tpl_lower_a', '2026-09-30'), s('upperA', 'tpl_upper_a', '2026-10-03'), lock);
  const sessions = [lower, upper, s('easy', 'tpl_easy_run', '2026-10-01'), s('long', 'tpl_long_run', '2026-10-04')];

  it('both have your slot (level 1)', () => {
    expect(lockLevel(lower, new Set(), ASOF)).toBe(1);
    expect(lockLevel(upper, new Set(), ASOF)).toBe(1);
  });

  it('the week check does not move them', () => {
    const result = repairWeeks({ sessions, logs: [], templates, today: ASOF, restDay: 1, goalDay: '2027-08-01' });
    expect(result.sessions.find((x) => x.id === 'lowerA')?.scheduledDate).toBe('2026-10-03');
    expect(result.sessions.find((x) => x.id === 'upperA')?.scheduledDate).toBe('2026-09-30');
  });

  it('the planning round does not move them', () => {
    let n = 0;
    const result = planPass(sessions, { today: ASOF, logs: [], templates, program: null, blocks: [], restDay: 1, until: '2026-10-11', newId: () => `nieuw${++n}` });
    expect(result.sessions.find((x) => x.id === 'lowerA')).toMatchObject({ scheduledDate: '2026-10-03', lock });
    expect(result.sessions.find((x) => x.id === 'upperA')).toMatchObject({ scheduledDate: '2026-09-30', lock });
  });
});
