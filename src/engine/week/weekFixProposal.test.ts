import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { weekConcerns } from './weekConcerns';
import { adviceSessionIds, planWeekFix, weekNotice, weekNoticeConcerns } from './weekFixProposal';
import { validateWeeks, type CheckInput } from './weekValidator';
import { repairWeeks } from './weekRepair';

const { templates } = buildDefaultProgramData();
const TODAY = '2026-10-21';
const MONDAY = '2026-10-26';
const lock = { by: 'proposal' as const, at: '2026-10-20T10:00:00.000Z' };
const week = (ids: string[]): PlannedSession[] => ids.map((templateId, i) => ({ id: `w-${i}`, templateId, scheduledDate: addDays(MONDAY, i), weekStartDate: MONDAY, status: 'moved', order: i, lock }));
const input = (sessions: PlannedSession[], over: Partial<CheckInput> = {}): CheckInput => ({ sessions, logs: [], templates, today: TODAY, restDay: 4, goalDay: '2027-08-01', ...over });
// A training every day, all locked by an accepted proposal, and the rest day is Thursday.
const FULL = ['tpl_long_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_easy_run', 'tpl_upper_b', 'tpl_hills_descent', 'tpl_long_run'];

describe('mayMove', () => {
  it('without the option the check does not touch your training', () => {
    expect(repairWeeks(input(week(FULL), { reportYours: true })).repairs).toEqual([]);
  });
  it('with the option it repairs only that training, and only the one of yours', () => {
    const list = week(FULL).map((s) => (s.id === 'w-3' ? { ...s, scheduledDate: '2026-10-29' } : s));
    const r = repairWeeks(input(list, { reportYours: true, mayMove: ['w-3'] }));
    expect(r.repairs.every((x) => x.sessionId === 'w-3')).toBe(true);
    expect(r.repairs.length).toBeGreaterThan(0);
    const past = repairWeeks(input(week(FULL), { reportYours: true, mayMove: ['w-3'], today: '2026-10-30' }));
    expect(past.repairs).toEqual([]);
  });
});

describe('planWeekFix, a week without a rest day', () => {
  const sessions = week(FULL);
  const concerns = weekConcerns(input(sessions), MONDAY);
  const rest = concerns.find((c) => c.rule === 'REST-DAY')!;

  it('proposes to let the Rustige duurloop on Thursday lapse, with Akkoord and without moving anything', () => {
    const advice = planWeekFix(input(sessions), rest, MONDAY)!;
    expect(advice).toMatchObject({ ruleId: 'WEEK-CHECK', trigger: 'plan_update', title: 'Je week heeft geen lege dag' });
    expect(advice.id).toBe('weekfix:REST-DAY:w-3:2026-10-29');
    expect(advice.effect).toBe('Laat de rustige duurloop op donderdag 29 gaan. Dan heb je donderdag vrij.');
    expect(advice.proposal!.changes).toEqual([expect.objectContaining({ plannedSessionId: 'w-3', action: 'remove', fromDate: '2026-10-29' })]);
    expect(advice.proposal!.changes[0].restore).toBeUndefined();
  });

  it('after Akkoord there is no rest day report anymore', () => {
    const advice = planWeekFix(input(sessions), rest, MONDAY)!;
    const after = applyPlanChangeItems(advice.proposal!.changes, sessions, () => 'x', { by: 'proposal', at: 'nu' }).sessions;
    expect(validateWeeks({ ...input(after), reportYours: true }).some((f) => f.rule === 'REST-DAY')).toBe(false);
    expect(weekConcerns(input(after), MONDAY).some((c) => c.rule === 'REST-DAY')).toBe(false);
  });

  it('leaves the planning itself untouched: without Akkoord everything stays', () => {
    const copy = JSON.stringify(sessions);
    planWeekFix(input(sessions), rest, MONDAY);
    expect(JSON.stringify(sessions)).toBe(copy);
  });

  it('a long run, hard run or leg day on the rest day is never just let lapse', () => {
    const hard = week(['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_hills_descent', 'tpl_upper_b', 'tpl_easy_run', 'tpl_easy_run']);
    const c = weekConcerns(input(hard), MONDAY).find((x) => x.rule === 'REST-DAY')!;
    const advice = planWeekFix(input(hard), c, MONDAY);
    for (const o of advice?.options ?? [advice!]) {
      const removed = (o.proposal ?? advice!.proposal)!.changes.filter((x) => x.action === 'remove').map((x) => x.plannedSessionId);
      expect(removed).not.toContain('w-3');
      expect(removed).not.toContain('w-2');
    }
  });

  it('two full long runs: the later one becomes the short version', () => {
    const long = concerns.find((c) => c.rule === 'ONE-LONG')!;
    const advice = planWeekFix(input(sessions), long, MONDAY)!;
    expect(advice.proposal!.changes).toEqual([expect.objectContaining({ plannedSessionId: 'w-6', action: 'move', fromDate: '2026-11-01', toDate: '2026-11-01', plannedMinutes: expect.any(Number) })]);
    expect(advice.effect).toMatch(/^Lange duurloop op zondag 1 wordt de korte versie, \d+ minuten\.$/);
  });

  it('a week without a solution gives no proposal', () => {
    const noShort = templates.map((t) => (t.id === 'tpl_long_run' ? { ...t, durationVariants: { ...t.durationVariants, short: undefined } } : t));
    const long = weekConcerns(input(sessions, { templates: noShort }), MONDAY).find((c) => c.rule === 'ONE-LONG')!;
    expect(planWeekFix(input(sessions, { templates: noShort }), long, MONDAY)).toBeNull();
  });
});

describe('weekNotice next to the proposals of Vandaag', () => {
  const sessions = week(FULL);
  const advice = (id: string, changeId: string) => ({
    id, trigger: 'plan_update' as const, ruleId: 'TEST-RETRY', title: 't', effect: 'e', why: 'w', priority: 1,
    proposal: { id: 'p', trigger: 'plan_check' as const, issue: 'i', changes: [{ plannedSessionId: changeId, action: 'move' as const, fromDate: '2026-10-29', toDate: '2026-10-30', reason: 'r', generatedBy: [] }], alternatives: [], consequences: '', explanation: '', createdAt: '' },
  });

  it('collects the ids from changes, options and the test of TEST-MAKE-ROOM', () => {
    const a = { ...advice('testroom:t-9', 'w-1'), options: [{ label: 'x', effect: 'y', proposal: advice('x', 'w-2').proposal }] };
    expect([...adviceSessionIds([a])].sort()).toEqual(['t-9', 'w-1', 'w-2']);
  });

  it('gives no proposal of its own when Vandaag already has one for the same training', () => {
    const open = weekNotice(input(sessions), MONDAY, true);
    expect(Object.keys(open.fixes)).toContain('REST-DAY:w-3');
    const taken = adviceSessionIds([advice('a', 'w-3')]);
    const n = weekNotice(input(sessions), MONDAY, true, taken);
    expect(n.fixes['REST-DAY:w-3']).toBeUndefined();
    expect(n.covered).toContain('REST-DAY:w-3');
    expect(n.concerns.length).toBe(open.concerns.length);
  });

  it('leaves a proposal when it concerns another training', () => {
    const n = weekNotice(input(sessions), MONDAY, true, adviceSessionIds([advice('a', 'ander')]));
    expect(n.covered).toEqual([]);
    expect(n.fixes['REST-DAY:w-3']).toBeDefined();
  });

  // Covered is the training of the concern itself, and not another training that the proposal of Week would touch as
  // well. When the proposal of Week touches a training of a proposal on Vandaag it does not come, because two proposals
  // never pull at the same training. But then Week does not say either that Vandaag already has a proposal for it.
  it('a proposal on Vandaag for another training does not cover the report, also when the own proposal touches that training', () => {
    const other = week(['tpl_long_run', 'tpl_long_run', 'tpl_upper_a', 'tpl_easy_run', 'tpl_intervals', 'tpl_hills_descent', 'tpl_lower_a']);
    const on = input(other, { restDay: 2 });
    const open = weekNotice(on, MONDAY, true);
    expect([...adviceSessionIds([open.fixes['REST-DAY:w-1']])]).toContain('w-3');
    const taken = adviceSessionIds([advice('a', 'w-3')]);
    const n = weekNotice(on, MONDAY, true, taken);
    expect(n.covered).not.toContain('REST-DAY:w-1');
    const fix = n.fixes['REST-DAY:w-1'];
    if (fix) expect([...adviceSessionIds([fix])]).not.toContain('w-3');
    // The fast half says the same as the full one.
    expect(weekNoticeConcerns(on, MONDAY, taken).covered).toEqual(n.covered);
  });

  it('the test of TEST-MAKE-ROOM counts too when the test itself does not move', () => {
    const n = weekNotice(input(sessions), MONDAY, true, adviceSessionIds([advice('testroom:w-3', 'w-0')]));
    expect(n.covered).toContain('REST-DAY:w-3');
  });
});

describe('planWeekFix, test run and long run on one day', () => {
  const userLock = { by: 'user' as const, at: '2026-10-20T10:00:00.000Z' };
  const sessions: PlannedSession[] = [
    { id: 't', templateId: 'tpl_test_run', scheduledDate: '2026-10-27', weekStartDate: MONDAY, status: 'planned', order: 0, lock: userLock },
    { id: 'l', templateId: 'tpl_long_run', scheduledDate: '2026-10-27', weekStartDate: MONDAY, status: 'planned', order: 1, lock: userLock },
  ];

  it('proposes the long run to another day, without changing anything silently', () => {
    const copy = JSON.stringify(sessions);
    const concern = weekConcerns(input(sessions), MONDAY).find((c) => c.rule === 'TEST-DAY')!;
    const advice = planWeekFix(input(sessions), concern, MONDAY);
    expect(JSON.stringify(sessions)).toBe(copy);
    expect(advice).not.toBeNull();
    // Only the long run goes along, never the test run, and only after Akkoord.
    expect(advice!.effect).toBe('Lange duurloop gaat van dinsdag 27 naar vrijdag 30.');
    expect(advice!.proposal!.changes.every((c) => c.plannedSessionId === 'l')).toBe(true);
    const after = applyPlanChangeItems(advice!.proposal!.changes, sessions, () => 'x', { by: 'proposal', at: 'nu' }).sessions;
    expect(validateWeeks({ ...input(after), reportYours: true }).some((f) => f.rule === 'TEST-DAY')).toBe(false);
  });
});

describe('planWeekFix, test day in a full week', () => {
  // The rest day is Monday but strength stands on it. On Tuesday the test run and a long run that you added, on
  // Wednesday a heavy leg day, then easy, upper body, hills and another long run on Sunday. Moving solves nothing
  // without causing something new, so removing is the last choice.
  const userLock = { by: 'user' as const, at: '2026-10-20T10:00:00.000Z' };
  const row = (id: string, templateId: string, day: number, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: addDays(MONDAY, day), weekStartDate: MONDAY, status: 'planned', order: day, ...over });
  const sessions: PlannedSession[] = [
    row('ma', 'tpl_upper_a', 0, { lock: userLock }),
    row('t', 'tpl_test_run', 1, { lock: userLock }),
    row('l', 'tpl_long_run', 1, { lock: userLock, order: 9 }),
    row('wo', 'tpl_lower_a', 2),
    row('do', 'tpl_easy_run', 3),
    row('vr', 'tpl_upper_b', 4),
    row('za', 'tpl_hills_descent', 5),
    row('zo', 'tpl_long_run', 6),
  ];
  const full = (over: Partial<CheckInput> = {}) => input(sessions, { restDay: 1, ...over });
  const concernOf = (i: CheckInput) => weekConcerns(i, MONDAY).find((c) => c.rule === 'TEST-DAY');
  const proposalsOf = (i: CheckInput) => {
    const c = concernOf(i);
    const advice = c ? planWeekFix(i, c, MONDAY) : null;
    return advice ? advice.options?.map((o) => o.proposal!) ?? [advice.proposal!] : [];
  };

  it('offers removing the long run on Tuesday, with Akkoord', () => {
    const copy = JSON.stringify(sessions);
    expect(concernOf(full())).toBeDefined();
    const all = proposalsOf(full());
    expect(JSON.stringify(sessions)).toBe(copy);
    const removal = all.find((p) => p.changes.some((c) => c.action === 'remove'))!;
    expect(removal).toBeDefined();
    expect(removal.changes).toEqual([expect.objectContaining({ plannedSessionId: 'l', action: 'remove', fromDate: '2026-10-27' })]);
    expect(removal.consequences).toBe('Laat de lange duurloop op dinsdag 27 gaan. Je houdt de lange duurloop op zondag 1.');
    // Never the test and never the long run of Sunday.
    for (const p of all) for (const c of p.changes) expect(['t', 'zo']).not.toContain(c.plannedSessionId);
    // Removing is the last choice.
    expect(all.at(-1)).toBe(removal);
    // In this week moving solves nothing, so removing is the only choice.
    expect(all).toHaveLength(1);
    const after = applyPlanChangeItems(removal.changes, sessions, () => 'x', { by: 'proposal', at: 'nu' }).sessions;
    expect(validateWeeks({ ...full({ sessions: after }), reportYours: true }).some((f) => f.rule === 'TEST-DAY')).toBe(false);
    expect(after.find((s) => s.id === 'zo')).toEqual(sessions.find((s) => s.id === 'zo'));
  });

  it('removes nothing without a second session with the same role in the week', () => {
    const i = input(sessions.filter((s) => s.id !== 'zo'), { restDay: 1 });
    for (const p of proposalsOf(i)) expect(p.changes.some((c) => c.action === 'remove')).toBe(false);
  });

  it('does not remove a training that the system planned this way', () => {
    const i = input(sessions.map((s) => (s.id === 'l' ? { ...s, lock: undefined } : s)), { restDay: 1 });
    for (const p of proposalsOf(i)) expect(p.changes.some((c) => c.action === 'remove')).toBe(false);
  });
});

describe('a training of yours or of a proposal on a vacation day', () => {
  const leave = [{ id: 'v', kind: 'no_training' as const, startDate: '2026-10-27', endDate: '2026-10-29' }];
  const base = (ids: string[]) => input(ids.map((templateId, i) => ({ id: `l-${i}`, templateId, scheduledDate: addDays(MONDAY, 1 + i), weekStartDate: MONDAY, status: 'moved' as const, order: i, lock })), { leave, reportYours: true });

  it('the silent week check leaves a test and a race that a proposal put on a vacation day', () => {
    const inp = base(['tpl_test_run', 'tpl_race']);
    const r = repairWeeks(inp);
    expect(r.repairs).toEqual([]);
    expect(r.sessions.map((s) => s.scheduledDate)).toEqual(inp.sessions.map((s) => s.scheduledDate));
  });

  it('strength of a proposal stays in the planning and becomes a report in Week with a proposal with Akkoord', () => {
    const inp = base(['tpl_easy_run', 'tpl_upper_b']);
    expect(repairWeeks({ ...inp, reportYours: false }).repairs).toEqual([]);
    const concerns = weekConcerns(inp, MONDAY).filter((c) => c.rule === 'LEAVE-OFF');
    expect(concerns.length).toBeGreaterThan(0);
    const advice = planWeekFix(inp, concerns[0], MONDAY);
    expect(advice).not.toBeNull();
    expect(advice!.proposal!.changes.length).toBeGreaterThan(0);
    expect(inp.sessions.every((s) => s.status === 'moved')).toBe(true);
  });

  it('a test on a vacation day is only a report, without a proposal that moves it', () => {
    const inp = base(['tpl_easy_run', 'tpl_test_run']);
    const concern = weekConcerns(inp, MONDAY).find((c) => c.rule === 'LEAVE-OFF' && c.finding.subjectId === 'l-1');
    expect(concern).toBeDefined();
    expect(planWeekFix(inp, concern!, MONDAY)).toBeNull();
  });
});

describe('planWeekFix, two heavy leg days with a second long run in the week', () => {
  // The rest day is Monday. An earlier proposal put the long run of the week before into this week, short (45 minutes)
  // and on Tuesday. You placed the hills on Monday, Bovenlichaam A on Wednesday and Benen A on Friday. The test run is
  // on Thursday, Saturday is free and the long run of the week is on Sunday. Saturday does not fit, between Benen A and
  // the long run. Moving solves nothing, but letting the long run of Tuesday go does, because the week keeps the one of
  // Sunday.
  const userLock = { by: 'user' as const, at: '2026-10-25T20:00:00.000Z' };
  const row = (id: string, templateId: string, day: number, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: addDays(MONDAY, day), weekStartDate: MONDAY, status: 'planned', order: day, ...over });
  const sessions: PlannedSession[] = [
    row('rust', 'tpl_herstel', 0, { status: 'skipped', lock }),
    row('heuvel', 'tpl_hills_descent', 0, { status: 'moved', lock: userLock, movedFromDate: addDays(MONDAY, 5) }),
    row('lang-kort', 'tpl_long_run', 1, { status: 'moved', lock: userLock, plannedMinutes: 45, movedFromDate: addDays(MONDAY, -1) }),
    row('boven-a', 'tpl_upper_a', 2, { status: 'moved', lock: userLock }),
    row('test', 'tpl_test_run', 3, { status: 'moved', lock, plannedMinutes: 45 }),
    row('rustig', 'tpl_easy_run', 3, { status: 'skipped', lock }),
    row('benen', 'tpl_lower_a', 4, { status: 'moved', lock: userLock }),
    row('boven-b', 'tpl_upper_b', 4, { order: 9 }),
    row('lang', 'tpl_long_run', 6),
  ];
  const at = (over: Partial<CheckInput> = {}) => input(sessions, { today: MONDAY, restDay: 1, ...over });
  const concernOf = (i: CheckInput) => weekConcerns(i, MONDAY).find((c) => c.rule === 'LEG-SPACING');
  const proposalsOf = (i: CheckInput) => {
    const c = concernOf(i);
    const advice = c ? planWeekFix(i, c, MONDAY) : null;
    return advice ? advice.options?.map((o) => o.proposal!) ?? [advice.proposal!] : [];
  };

  it('reports the hills and the long run in a row', () => {
    const c = concernOf(at());
    expect(c).toBeDefined();
    expect([...c!.finding.sessionIds].sort()).toEqual(['heuvel', 'lang-kort']);
  });

  it('Saturday does not solve it: too close to Benen A and to the long run of Sunday', () => {
    for (const id of ['heuvel', 'lang-kort']) {
      const moved = sessions.map((s) => (s.id === id ? { ...s, scheduledDate: addDays(MONDAY, 5) } : s));
      const after = validateWeeks({ ...at({ sessions: moved }), reportYours: true }, new Set([MONDAY]));
      expect(after.some((f) => f.rule === 'LEG-SPACING' && f.sessionIds.includes(id))).toBe(true);
    }
  });

  it('offers as last choice to let the extra long run of Tuesday go, with Akkoord', () => {
    const copy = JSON.stringify(sessions);
    const all = proposalsOf(at());
    expect(JSON.stringify(sessions)).toBe(copy);
    const removal = all.find((p) => p.changes.some((c) => c.action === 'remove'));
    expect(removal).toBeDefined();
    expect(all.at(-1)).toBe(removal);
    expect(removal!.changes).toEqual([expect.objectContaining({ plannedSessionId: 'lang-kort', action: 'remove', fromDate: addDays(MONDAY, 1) })]);
    expect(removal!.consequences).toBe('Laat de lange duurloop op dinsdag 27 gaan. Dan heb je dinsdag vrij. Je houdt de lange duurloop op zondag 1.');
    // Never the test, never the long run of Sunday and never something of the system itself.
    for (const p of all) for (const c of p.changes) expect(['test', 'lang', 'boven-b']).not.toContain(c.plannedSessionId);
    const after = applyPlanChangeItems(removal!.changes, sessions, () => 'x', { by: 'proposal', at: 'nu' }).sessions;
    expect(validateWeeks({ ...at({ sessions: after }), reportYours: true }, new Set([MONDAY])).some((f) => f.rule === 'LEG-SPACING')).toBe(false);
    expect(after.find((s) => s.id === 'lang')).toEqual(sessions.find((s) => s.id === 'lang'));
  });

  it('removes nothing when the week has no second long run', () => {
    const i = at({ sessions: sessions.filter((s) => s.id !== 'lang') });
    for (const p of proposalsOf(i)) expect(p.changes.some((c) => c.action === 'remove')).toBe(false);
  });

  it('does not remove the hills: those have no second in the week', () => {
    for (const p of proposalsOf(at())) expect(p.changes.some((c) => c.action === 'remove' && c.plannedSessionId === 'heuvel')).toBe(false);
  });

  it('always lets the shortest go: the full one first and the short one later gives no removal', () => {
    // The other way round: your full long run on Tuesday and a short one on Sunday.
    const swapped = sessions.map((s) => {
      if (s.id === 'lang-kort') { const { plannedMinutes: _drop, ...rest } = s; void _drop; return rest; }
      if (s.id === 'lang') return { ...s, plannedMinutes: 45 };
      return s;
    });
    const i = at({ sessions: swapped });
    expect(concernOf(i)).toBeDefined();
    for (const p of proposalsOf(i)) expect(p.changes.some((c) => c.action === 'remove')).toBe(false);
  });

  it('does not offer removing when moving gets something', () => {
    // Without Benen A on Friday and without the long run on Sunday, the long run of Tuesday can simply move, so no
    // removal. The second long run is then on Wednesday, with Bovenlichaam A on Thursday.
    const roomy = sessions
      .filter((s) => s.id !== 'benen' && s.id !== 'test' && s.id !== 'rustig')
      .map((s) => (s.id === 'lang' ? { ...s, scheduledDate: addDays(MONDAY, 3), lock: userLock, status: 'moved' as const } : s.id === 'boven-a' ? { ...s, scheduledDate: addDays(MONDAY, 4) } : s));
    const all = proposalsOf(at({ sessions: roomy }));
    expect(all.length).toBeGreaterThan(0);
    for (const p of all) expect(p.changes.some((c) => c.action === 'remove')).toBe(false);
  });

  it('a mountain trek you moved yourself never drops for a long run', () => {
    // On Saturday a mountain hike that you put there, the day after Benen A, and on Sunday the long run with the same
    // task 'long'.
    const hike: PlannedSession[] = [
      row('benen', 'tpl_lower_a', 4, { status: 'moved', lock: userLock }),
      row('berg', 'tpl_mountain_hike', 5, { status: 'moved', lock: userLock, plannedMinutes: 60 }),
      row('lang', 'tpl_long_run', 6),
      ...[0, 1, 2, 3].map((d) => row(`vol-${d}`, d % 2 ? 'tpl_upper_a' : 'tpl_upper_b', d, { status: 'moved', lock: userLock })),
    ];
    const i = at({ sessions: hike });
    expect(concernOf(i)).toBeDefined();
    for (const p of proposalsOf(i)) expect(p.changes.some((c) => c.action === 'remove' && c.plannedSessionId === 'berg')).toBe(false);
  });

  it('a walking day of a trek does not drop for another day of that trek', () => {
    const mark = { periodId: 'tocht', role: 'placed' as const, from: addDays(MONDAY, 5) };
    const trek: PlannedSession[] = [
      row('benen', 'tpl_lower_a', 4, { status: 'moved', lock: userLock }),
      row('tocht-1', 'tpl_mountain_hike', 5, { status: 'moved', lock: userLock, leave: mark }),
      row('tocht-2', 'tpl_mountain_hike', 6, { status: 'moved', lock: userLock, leave: { ...mark, from: addDays(MONDAY, 6) } }),
      ...[0, 1, 2, 3].map((d) => row(`vol-${d}`, d % 2 ? 'tpl_upper_a' : 'tpl_upper_b', d, { status: 'moved', lock: userLock })),
    ];
    expect(concernOf(at({ sessions: trek }))).toBeDefined();
    for (const p of proposalsOf(at({ sessions: trek }))) expect(p.changes.some((c) => c.action === 'remove' && c.plannedSessionId?.startsWith('tocht'))).toBe(false);
  });

  it('a long run with the mark of a vacation does not drop this way', () => {
    const marked = sessions.map((s) => (s.id === 'lang-kort' ? { ...s, leave: { periodId: 'vakantie', role: 'moved' as const, from: addDays(MONDAY, -1) } } : s));
    expect(concernOf(at({ sessions: marked }))).toBeDefined();
    for (const p of proposalsOf(at({ sessions: marked }))) expect(p.changes.some((c) => c.action === 'remove')).toBe(false);
  });
});
