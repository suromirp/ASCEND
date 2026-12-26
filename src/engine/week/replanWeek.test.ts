import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { betterTestDay, illnessHeld, replanPreview, replanSummary, replanWeek, weekDiff } from './replanWeek';
import { previewProposal, sheetAnswer } from '../planning/proposalPreview';
import sheetSource from '../../components/planning/ProposalSheet.tsx?raw';
import { planPass } from '../planning/planPass';
import { validateWeeks } from './weekValidator';

// The week of Monday the 2nd, seen on Wednesday.
const { templates, program } = buildDefaultProgramData();
const MON = '2026-11-02';
const TODAY = '2026-11-04';
const d = (i: number) => `2026-11-0${2 + i}`;
const s = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: MON, status: 'planned', order: 0, ...extra });
const log = (plannedSessionId: string, templateId: string, date: string): SessionLog => ({ id: `log-${plannedSessionId}`, plannedSessionId, templateId, type: 'cardio', completedDate: date, variant: 'full', durationMinutes: 40 } as SessionLog);
const yours = { by: 'user' as const, at: '2026-11-03T08:00:00.000Z' };
const byProposal = { by: 'proposal' as const, proposalId: 'p1', at: '2026-11-03T08:00:00.000Z' };

// The plan of this week: legs on Monday, easy on Tuesday, tempo on Wednesday, upper body on Thursday, hills on Saturday
// and the long run on Sunday.
const fresh = () => [
  s('f1', 'tpl_lower_a', d(0)),
  s('f2', 'tpl_easy_run', d(1)),
  s('f3', 'tpl_tempo_run', d(2)),
  s('f4', 'tpl_upper_a', d(3)),
  s('f5', 'tpl_hill_intervals', d(5)),
  s('f6', 'tpl_long_run', d(6)),
];

// The messy week: Monday and Tuesday done, you moved the tempo to Thursday and the long run to Saturday while another
// one stands on Sunday, and a proposal skipped the hills.
const messy = () => [
  s('lower', 'tpl_lower_a', d(0)),
  s('easy', 'tpl_easy_run', d(1)),
  s('tempo', 'tpl_tempo_run', d(3), { status: 'moved', movedFromDate: d(2), lock: yours }),
  s('upper', 'tpl_upper_a', d(3)),
  s('hills', 'tpl_hill_intervals', d(5), { status: 'skipped', lock: byProposal }),
  s('long1', 'tpl_long_run', d(5), { status: 'moved', movedFromDate: d(6), lock: yours }),
  s('long2', 'tpl_long_run', d(6), { plannedMinutes: 75, lock: byProposal }),
];
const doneLogs = [log('lower', 'tpl_lower_a', d(0)), log('easy', 'tpl_easy_run', d(1))];
const run = (sessions: PlannedSession[], extra: Partial<Parameters<typeof replanWeek>[0]> = {}) =>
  replanWeek({ sessions, fresh: fresh(), weekStart: MON, today: TODAY, logs: doneLogs, templates, ...extra });
const at = (out: PlannedSession[], date: string) => out.filter((x) => x.scheduledDate === date && x.status !== 'skipped').map((x) => x.templateId).sort();

describe('replanWeek', () => {
  it('a crooked week becomes the plan again, also what you moved yourself', () => {
    const out = run(messy()).sessions;
    expect(at(out, d(2))).toEqual(['tpl_tempo_run']);
    expect(at(out, d(3))).toEqual(['tpl_upper_a']);
    expect(at(out, d(5))).toEqual(['tpl_hill_intervals']);
    expect(at(out, d(6))).toEqual(['tpl_long_run']);
    // One long run: the row that already stood on Sunday, without a lock and without a fixed length.
    const long = out.filter((x) => x.templateId === 'tpl_long_run');
    expect(long).toHaveLength(1);
    expect(long[0]).toMatchObject({ id: 'long2', status: 'planned' });
    expect(long[0].lock).toBeUndefined();
    expect(long[0].plannedMinutes).toBeUndefined();
    // The tempo belongs to the plan again, on its own day.
    const tempo = out.find((x) => x.id === 'tempo')!;
    expect(tempo).toMatchObject({ scheduledDate: d(2), status: 'planned' });
    expect(tempo.lock).toBeUndefined();
    expect(tempo.movedFromDate).toBeUndefined();
  });

  it('a training that a proposal let go comes back when it belongs in the plan', () => {
    const hills = run(messy()).sessions.find((x) => x.id === 'hills')!;
    expect(hills).toMatchObject({ status: 'planned', scheduledDate: d(5) });
    expect(hills.lock).toBeUndefined();
  });

  it('what you skipped yourself stays skipped', () => {
    const rows = messy().map((x) => (x.id === 'hills' ? { ...x, lock: yours } : x));
    const out = run(rows).sessions;
    expect(out.find((x) => x.id === 'hills')).toEqual(rows.find((x) => x.id === 'hills'));
    expect(at(out, d(5))).toEqual([]);
  });

  it('logged and past days stay exactly as they were', () => {
    const rows = [...messy(), s('missed', 'tpl_upper_b', d(1), { status: 'moved', movedFromDate: d(0), lock: yours })];
    const out = run(rows).sessions;
    for (const id of ['lower', 'easy', 'missed']) expect(out.find((x) => x.id === id)).toEqual(rows.find((x) => x.id === id));
    // Another week is not touched.
    const other = s('next', 'tpl_long_run', '2026-11-15', { lock: yours, status: 'moved', movedFromDate: '2026-11-14' });
    expect(run([...rows, other]).sessions.find((x) => x.id === 'next')).toEqual(other);
  });

  it('a logged training that came from later in the week takes its place in the plan', () => {
    // The hills were already done on Tuesday, so no second one comes on Saturday.
    const rows = [s('lower', 'tpl_lower_a', d(0)), s('hillsDone', 'tpl_hill_intervals', d(1), { status: 'moved', movedFromDate: d(5), lock: yours })];
    const out = run(rows, { logs: [log('lower', 'tpl_lower_a', d(0)), log('hillsDone', 'tpl_hill_intervals', d(1))] }).sessions;
    expect(out.filter((x) => x.templateId === 'tpl_hill_intervals')).toHaveLength(1);
  });

  it('today counts when nothing is logged yet', () => {
    const out = run([s('lower', 'tpl_lower_a', d(0)), s('easy', 'tpl_easy_run', d(1))]).sessions;
    expect(at(out, TODAY)).toEqual(['tpl_tempo_run']);
    // Logged today: that row stays as it is and no second one comes.
    const done = s('tempoNow', 'tpl_tempo_run', TODAY, { lock: yours });
    const logged = run([s('lower', 'tpl_lower_a', d(0)), done], { logs: [...doneLogs, log('tempoNow', 'tpl_tempo_run', TODAY)] }).sessions;
    expect(logged.filter((x) => x.templateId === 'tpl_tempo_run')).toEqual([done]);
  });

  it('a training that is open in Forge stays', () => {
    const rows = messy();
    const out = run(rows, { keepIds: new Set(['tempo']) }).sessions;
    expect(out.find((x) => x.id === 'tempo')).toEqual(rows.find((x) => x.id === 'tempo'));
    expect(out.filter((x) => x.templateId === 'tpl_tempo_run')).toHaveLength(1);
  });

  it('a fixed sport stays on its day', () => {
    const fixed = s('padel', 'sport_padel', d(4), { fixed: { sport: 'padel' as never, day: 5, intensity: 'moderate' }, lock: yours });
    const out = run([...messy(), fixed]).sessions;
    expect(out.find((x) => x.id === 'padel')).toEqual(fixed);
  });

  it('a vacation day keeps counting: what the vacation moved stays and takes its place', () => {
    const moved = s('upperLeave', 'tpl_upper_a', d(4), { status: 'moved', movedFromDate: d(3), leave: { periodId: 'v1', role: 'moved', from: d(3) } as never });
    const rows = [...messy().filter((x) => x.id !== 'upper'), moved];
    const out = run(rows).sessions;
    expect(out.find((x) => x.id === 'upperLeave')).toEqual(moved);
    expect(out.filter((x) => x.templateId === 'tpl_upper_a' && x.status !== 'skipped')).toHaveLength(1);
  });

  it('a race stays, a test stays and takes the place of a hard run', () => {
    const race = s('race', 'tpl_race', d(6), { lock: byProposal });
    const test = s('test', 'tpl_test_run', d(4), { lock: byProposal });
    const rows = [...messy(), race, test];
    const result = run(rows);
    expect(result.sessions.find((x) => x.id === 'race')).toEqual(race);
    expect(result.sessions.find((x) => x.id === 'test')).toEqual(test);
    expect(result.testIds).toEqual(['test']);
    // The test took the place of the nearest hard run, the hills of Saturday, so one hard run remains.
    expect(result.sessions.filter((x) => ['tpl_tempo_run', 'tpl_hill_intervals'].includes(x.templateId) && x.status !== 'skipped').map((x) => x.templateId)).toEqual(['tpl_tempo_run']);
  });

  it('a hard Saturday run that the preparation of a race made from strides keeps the place of the hills', () => {
    const intervals = (extra: Partial<PlannedSession> = {}) => s('quality', 'tpl_intervals', d(0), { raceEase: { templateId: 'tpl_strides_run' }, blockQuiet: true, ...extra });
    const rest = messy().filter((x) => x.id !== 'hills');
    const hills = (out: PlannedSession[]) => out.filter((x) => x.templateId === 'tpl_hill_intervals' && x.status !== 'skipped');
    expect(hills(run([...rest, intervals()], { logs: [...doneLogs, log('quality', 'tpl_intervals', d(0))] }).sessions)).toEqual([]);
    expect(hills(run([...rest, intervals({ scheduledDate: d(5), status: 'skipped', lock: yours })]).sessions)).toEqual([]);
  });

  it('a test on the place of the hard Saturday run keeps the easy run beside it', () => {
    const rows = [...messy().filter((x) => !['hills', 'easy'].includes(x.id)), s('easy2', 'tpl_easy_run', d(4)), s('test', 'tpl_test_run', d(5), { blockQuiet: true })];
    const out = run(rows, { blockTest: true, fresh: [...fresh().filter((x) => x.id !== 'f2'), s('f2', 'tpl_easy_run', d(4))], logs: [log('lower', 'tpl_lower_a', d(0))] }).sessions.filter((x) => x.status !== 'skipped');
    expect(out.find((x) => x.id === 'test')).toMatchObject({ scheduledDate: d(5) });
    expect(out.some((x) => x.templateId === 'tpl_hill_intervals')).toBe(false);
    expect(out.some((x) => x.templateId === 'tpl_easy_run' && x.scheduledDate === d(4))).toBe(true);
  });

  it('sick: today and tomorrow stay as they are', () => {
    const held = illnessHeld([{ id: 'z1', kind: 'below_neck', startDate: TODAY }], TODAY, templates);
    const rows = [...messy(), s('tempoSkip', 'tpl_tempo_run', TODAY, { status: 'skipped', lock: byProposal })].filter((x) => x.id !== 'tempo');
    const out = run(rows, { held }).sessions;
    expect(out.find((x) => x.id === 'tempoSkip')).toMatchObject({ status: 'skipped' });
    expect(at(out, TODAY)).toEqual([]);
  });

  it('building up after illness: heavy stays away until it is allowed again', () => {
    const held = illnessHeld([{ id: 'z1', kind: 'below_neck', startDate: '2026-10-30', endDate: '2026-11-03' }], TODAY, templates);
    expect(held(TODAY, 'tpl_tempo_run')).toBe(true);
    expect(held(TODAY, 'tpl_recovery_run')).toBe(false);
  });

  it('after the planning round there is no double long run and no leg day within 48 hours anymore', () => {
    const laid = run(messy()).sessions;
    const ctx = { today: TODAY, logs: doneLogs, templates, program, blocks: [], restDay: 1, newId: (() => { let n = 0; return () => `n${n++}`; })() };
    const settled = planPass(laid, ctx).sessions;
    const findings = validateWeeks({ sessions: settled, logs: doneLogs, templates, today: TODAY, restDay: 1, program }, new Set([MON]));
    expect(findings.filter((f) => f.rule === 'ONE-LONG' || f.rule === 'LEG-SPACING')).toEqual([]);
  });

  // The week of Monday the 16th, seen on Wednesday. You caught up the long run of last Saturday on Tuesday, and a
  // holiday moved the hill sprints with descending to Friday and Bovenlichaam B to Saturday. The long run of this week
  // is on Sunday, and the pattern has the hill intervals on Saturday.
  it('a caught up training of last week and a moved Saturday variant make no double hills', () => {
    const W = '2026-11-16';
    const e = (i: number) => `2026-11-${16 + i}`;
    const row = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ ...s(id, templateId, date, extra), weekStartDate: W });
    const pattern = [
      row('p1', 'tpl_lower_a', e(0)), row('p2', 'tpl_easy_run', e(1)), row('p3', 'tpl_tempo_run', e(2)),
      row('p4', 'tpl_upper_a', e(3)), row('p5', 'tpl_upper_b', e(4)), row('p6', 'tpl_hill_intervals', e(5)), row('p7', 'tpl_long_run', e(6)),
    ];
    const leave = (from: string) => ({ periodId: 'v1', role: 'moved', from }) as never;
    const rows = [
      row('lower', 'tpl_lower_a', e(0)),
      row('longCatch', 'tpl_long_run', e(1), { lock: yours, catchUp: { fromId: 'longPrev', fromDate: '2026-11-14' } }),
      row('tempo', 'tpl_tempo_run', e(2)),
      row('upperA', 'tpl_upper_a', e(3)),
      row('hills', 'tpl_hills_descent', e(4), { status: 'moved', movedFromDate: e(5), leave: leave(e(5)) }),
      row('upperB', 'tpl_upper_b', e(5), { status: 'moved', movedFromDate: e(4), leave: leave(e(4)) }),
      row('long', 'tpl_long_run', e(6)),
    ];
    const out = replanWeek({ sessions: rows, fresh: pattern, weekStart: W, today: e(2), logs: [log('lower', 'tpl_lower_a', e(0)), log('longCatch', 'tpl_long_run', e(1))], templates }).sessions;
    const openRows = out.filter((x) => x.scheduledDate >= e(2) && x.status !== 'skipped');
    // Every training of the pattern once: the moved hills count as the Saturday.
    expect(openRows.filter((x) => ['tpl_hill_intervals', 'tpl_hills_descent'].includes(x.templateId)).map((x) => x.id)).toEqual(['hills']);
    // The long run of this week stays, and the catch-up of last week does not take its place.
    expect(openRows.filter((x) => x.templateId === 'tpl_long_run').map((x) => x.id)).toEqual(['long']);
    // Nothing changes: what is there already is the plan.
    expect(weekDiff(rows, out, W)).toMatchObject({ writes: [], removedIds: [] });
  });

  // The pattern as `patternSessions` makes it: rest on Monday, upper body A on Tuesday, legs on Wednesday, easy on
  // Thursday, upper body B on Friday, hills on Saturday and long on Sunday.
  it('with the real pattern: the moved hills and the catch-up of last week give no extra row', () => {
    const W = '2026-11-16';
    const e = (i: number) => `2026-11-${16 + i}`;
    const row = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ ...s(id, templateId, date, extra), weekStartDate: W });
    const pattern = [
      row('p2', 'tpl_upper_a', e(1)), row('p3', 'tpl_lower_a', e(2)), row('p4', 'tpl_easy_run', e(3)),
      row('p5', 'tpl_upper_b', e(4)), row('p6', 'tpl_hill_intervals', e(5)), row('p7', 'tpl_long_run', e(6)),
    ];
    const leave = (from: string) => ({ periodId: 'v1', role: 'moved', from }) as never;
    const rows = [
      row('longCatch', 'tpl_long_run', e(1), { lock: yours, catchUp: { fromId: 'longPrev', fromDate: '2026-11-14' } }),
      row('upperA', 'tpl_upper_a', e(1)),
      row('lower', 'tpl_lower_a', e(2)),
      row('easy', 'tpl_easy_run', e(3)),
      row('hills', 'tpl_hills_descent', e(4), { status: 'moved', movedFromDate: e(5), leave: leave(e(5)) }),
      row('upperB', 'tpl_upper_b', e(5), { status: 'moved', movedFromDate: e(4), leave: leave(e(4)) }),
      row('long', 'tpl_long_run', e(6)),
    ];
    const out = replanWeek({ sessions: rows, fresh: pattern, weekStart: W, today: e(2), logs: [log('longCatch', 'tpl_long_run', e(1))], templates }).sessions;
    expect(weekDiff(rows, out, W)).toMatchObject({ writes: [], removedIds: [] });
    expect(out.filter((x) => x.scheduledDate >= e(2)).map((x) => x.id).sort()).toEqual(['easy', 'hills', 'long', 'lower', 'upperB']);
  });

  // Easy and tempo share one place in the pattern. The easy run of Tuesday was caught up and logged on Wednesday while
  // the tempo of Wednesday is still open, so the tempo stays.
  it('a caught up easy run never takes the place of the tempo', () => {
    const rows = [
      s('lower', 'tpl_lower_a', d(0)),
      s('easyOld', 'tpl_easy_run', d(1), { status: 'skipped', lock: yours }),
      s('easyNew', 'tpl_easy_run', d(2), { lock: yours, catchUp: { fromId: 'easyOld', fromDate: d(1) } }),
      s('tempo', 'tpl_tempo_run', d(2)),
      s('upper', 'tpl_upper_a', d(3)),
      s('hills', 'tpl_hill_intervals', d(5)),
      s('long', 'tpl_long_run', d(6)),
    ];
    const out = run(rows, { logs: [log('lower', 'tpl_lower_a', d(0)), log('easyNew', 'tpl_easy_run', d(2))] }).sessions;
    expect(out.filter((x) => x.templateId === 'tpl_tempo_run' && x.status !== 'skipped').map((x) => x.id)).toEqual(['tempo']);
    expect(weekDiff(rows, out, MON).removedIds).toEqual([]);
  });
});

describe('weekDiff', () => {
  it('a new row of a training that goes away keeps the id: a move', () => {
    const stored = [s('a', 'tpl_easy_run', d(2)), s('b', 'tpl_upper_a', d(3))];
    const after = [s('new1', 'tpl_easy_run', d(4)), s('b', 'tpl_upper_a', d(3))];
    const diff = weekDiff(stored, after, MON);
    expect(diff.writes).toEqual([s('a', 'tpl_easy_run', d(4))]);
    expect(diff.removedIds).toEqual([]);
    expect(diff.addedIds).toEqual([]);
    expect(diff.before).toEqual([stored[0]]);
  });

  it('nothing else: no difference', () => {
    const stored = [s('a', 'tpl_easy_run', d(2))];
    expect(weekDiff(stored, stored, MON)).toEqual({ before: [], writes: [], removedIds: [], addedIds: [] });
  });

  it('gone and new', () => {
    const stored = [s('a', 'tpl_easy_run', d(2))];
    const diff = weekDiff(stored, [s('n', 'tpl_upper_a', d(3))], MON);
    expect(diff.removedIds).toEqual(['a']);
    expect(diff.addedIds).toEqual(['n']);
  });
});

describe('betterTestDay', () => {
  it('stays unless another day gives fewer problems', () => {
    expect(betterTestDay('x', ['y', 'z'], (dd) => ({ x: 1, y: 1, z: 2 } as Record<string, number>)[dd])).toBe('x');
    expect(betterTestDay('x', ['y', 'z'], (dd) => ({ x: 2, y: 1, z: 0 } as Record<string, number>)[dd])).toBe('z');
    expect(betterTestDay('x', ['y'], (dd) => ({ x: 0, y: 0 } as Record<string, number>)[dd])).toBe('x');
  });
});

describe('replanSummary', () => {
  it('says that what you moved yourself goes back too only when that is so, and nothing without a difference', () => {
    expect(replanSummary({ changes: 2, yours: true })).toContain('Ook wat je zelf verplaatste gaat terug naar het plan.');
    expect(replanSummary({ changes: 2 })).not.toContain('zelf verplaatste');
    expect(replanSummary({ changes: 2, yours: false })).toBe('De rest van deze week gaat terug naar hoe het plan hem maakt, vanaf vandaag.');
    expect(replanSummary({ changes: 0 })).toBeUndefined();
    expect(replanSummary({ changes: 1, caughtUp: ['Bovenlichaam A'] })).toContain('Dat geldt ook voor wat je inhaalde: Bovenlichaam A.');
    expect(replanSummary({ changes: 1, nextWeek: true })).toContain('week erna');
    expect(replanSummary({ changes: 1, testMove: { name: 'Testloop 5 km', toLabel: 'vr 6 nov' } })).toContain('Testloop 5 km blijft in de week en gaat naar vr 6 nov');
  });
});

// A proposal with 2 added (a new one and one that comes back), 2 moved and 2 that go.
describe('replanPreview', () => {
  const stored = [
    s('a', 'tpl_easy_run', d(2)),
    s('b', 'tpl_upper_a', d(3), { lock: yours }),
    s('c', 'tpl_long_run', d(4), { lock: yours }),
    s('e', 'tpl_lower_a', d(5)),
    s('back', 'tpl_hill_intervals', d(5), { status: 'skipped', lock: byProposal }),
    s('keep', 'tpl_upper_b', d(6)),
  ];
  const after = [
    s('a', 'tpl_easy_run', d(3)),
    s('c', 'tpl_long_run', d(6)),
    s('back', 'tpl_hill_intervals', d(5)),
    s('new', 'tpl_tempo_run', d(2)),
    s('keep', 'tpl_upper_b', d(6)),
  ];
  const diff = weekDiff(stored, after, MON);

  it('shows all six: two added, two moved, two that lapse', () => {
    expect(diff.writes.length + diff.removedIds.length).toBe(6);
    const p = replanPreview(stored, after, diff, templates);
    expect(p.moves.map((m) => m.action).sort()).toEqual(['add', 'add', 'move', 'move', 'remove', 'remove']);
    expect(p.weeks.map((w) => w.weekStart)).toEqual([MON]);
    // Every row has a line, so Akkoord is allowed with this list.
    const items = Array.from({ length: 6 }, (_, i) => ({ plannedSessionId: [...diff.writes.map((w) => w.id), ...diff.removedIds][i], action: 'move' as const }));
    expect(sheetAnswer({ items, data: p, extraLines: 0 })).toEqual({ showEmpty: false, canAccept: true, unshown: false });
  });

  it('a row that only becomes part of the plan again is in it too', () => {
    const only = weekDiff([s('x', 'tpl_easy_run', d(3), { lock: yours, plannedMinutes: 20 })], [s('x', 'tpl_easy_run', d(3))], MON);
    expect(replanPreview([s('x', 'tpl_easy_run', d(3), { lock: yours })], [s('x', 'tpl_easy_run', d(3))], only, templates).moves).toEqual([{ name: expect.any(String), action: 'reset', to: d(3), sessionId: 'x' }]);
  });

  it('a training that comes back is a valid item: the ordinary example shows it too', () => {
    const items = [{ plannedSessionId: 'back', action: 'add' as const, toDate: d(5), newSessionDraft: { templateId: 'tpl_hill_intervals', scheduledDate: d(5), weekStartDate: MON }, restore: true }];
    expect(previewProposal(items, stored, templates).moves).toEqual([{ name: expect.any(String), action: 'add', to: d(5), sessionId: 'back' }]);
  });
});

describe('the sheet: never Akkoord next to an empty list', () => {
  it('changes the sheet cannot show: no Akkoord and no "er verandert niets"', () => {
    const items = [{ plannedSessionId: 'a', action: 'move' as const, fromDate: d(2), toDate: d(3) }];
    expect(sheetAnswer({ items, data: { moves: [] }, extraLines: 0 })).toEqual({ showEmpty: false, canAccept: false, unshown: true });
    expect(sheetAnswer({ items, data: { moves: [], failed: true }, extraLines: 2 })).toEqual({ showEmpty: false, canAccept: false, unshown: true });
  });
  it('the empty text with Akkoord only when the proposal itself does nothing to the plan; answerless only Begrepen', () => {
    expect(sheetAnswer({ items: [], data: { moves: [] }, extraLines: 0 })).toEqual({ showEmpty: true, canAccept: true, unshown: false });
    expect(sheetAnswer({ answerless: true, items: [], data: { moves: [] }, extraLines: 0 })).toEqual({ showEmpty: true, canAccept: false, unshown: false });
  });
  it('ProposalSheet follows sheetAnswer: Akkoord is only in the branch where it may be, the empty text only with showEmpty', () => {
    const buttons = sheetSource.slice(sheetSource.indexOf('{answerless ? ('), sheetSource.indexOf('>Akkoord</PrimaryButton>'));
    expect(buttons).toContain('!answer.canAccept ? (');
    expect(buttons.indexOf('!answer.canAccept ? (')).toBeLessThan(buttons.lastIndexOf('<PrimaryButton'));
    expect(sheetSource).toContain('{answer.showEmpty && emptyText && (');
    expect(sheetSource).not.toContain('data.moves.length === 0 && (!extraLines');
  });
});

// The weekly review says that Week opnieuw plannen also puts a catch-up back (`MISSED_KEY_REPLAN_HINT`). This is that
// fact: an open catch-up of this week goes, and the old skipped row stays.
describe('Week opnieuw plannen and a catch-up of this week', () => {
  it('the open catch-up goes back to the plan, the old row stays skipped', () => {
    const rows = [
      s('lower', 'tpl_lower_a', d(0)),
      s('easy', 'tpl_easy_run', d(1)),
      s('tempoOld', 'tpl_tempo_run', d(2), { status: 'skipped', lock: yours }),
      s('upper', 'tpl_upper_a', d(3)),
      s('tempoNew', 'tpl_tempo_run', d(4), { lock: yours, catchUp: { fromId: 'tempoOld', fromDate: d(2) } }),
      s('hills', 'tpl_hill_intervals', d(5)),
      s('long', 'tpl_long_run', d(6)),
    ];
    const out = replanWeek({ sessions: rows, fresh: fresh(), weekStart: MON, today: d(3), logs: [log('lower', 'tpl_lower_a', d(0)), log('easy', 'tpl_easy_run', d(1))], templates }).sessions;
    expect(out.find((x) => x.id === 'tempoNew')).toBeUndefined();
    expect(out.find((x) => x.id === 'tempoOld')).toMatchObject({ status: 'skipped' });
    expect(weekDiff(rows, out, MON).removedIds).toEqual(['tempoNew']);
  });
});

describe('in the evening nothing is placed on today', () => {
  it('what stands today stays, and the training of today that you moved on does not come back to today', () => {
    // The plan has the tempo today and you moved it to Thursday.
    expect(at(run(messy()).sessions, TODAY)).toEqual(['tpl_tempo_run']);
    const evening = run(messy(), { placeFrom: d(3) }).sessions;
    expect(at(evening, TODAY)).toEqual([]);
    expect(evening.find((x) => x.id === 'tempo')).toMatchObject({ scheduledDate: d(3), status: 'planned' });
    const here = messy().map((x) => (x.id === 'tempo' ? s('tempo', 'tpl_tempo_run', TODAY, { lock: yours, status: 'moved' }) : x));
    expect(run(here, { placeFrom: d(3) }).sessions.find((x) => x.id === 'tempo')).toEqual(here[2]);
  });

  it('on Sunday evening nothing changes, and the summary says from tomorrow', () => {
    const { sessions } = run(messy(), { today: d(6), placeFrom: '2026-11-09' });
    expect([...sessions].sort((a, b) => a.id.localeCompare(b.id))).toEqual([...messy()].sort((a, b) => a.id.localeCompare(b.id)));
    expect(replanSummary({ changes: 1, fromTomorrow: true })).toContain('vanaf morgen');
    expect(replanSummary({ changes: 1 })).toContain('vanaf vandaag');
  });
});
