import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import type { DailyTimeBudget, Weekday } from '../../models/goalEngineConfig';
import { withOpenDays } from './openDays';
import { withSwapVerdicts } from './weekSwap';
import { proposeMove } from '../planning/scheduleProposals';
import { dayAtY, ghostTop, decideMove, dayVerdicts, dragEligibility, namesClosedDays, nextDroppable, TEST_ASK_REASON, LEAVE_ASK_REASON, PLACED_ASK_REASON, newConcernLines, type DragContext } from './weekDrag';

const { templates, program } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-09-28';
// A Tuesday.
const ASOF = '2026-09-29';
const s = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: MON, status: 'planned', order: 0, ...extra });
const day = (m: number): DailyTimeBudget => ({ preferredMinutes: m, softFlexMinutes: 15 });
const roomy: Partial<Record<Weekday, DailyTimeBudget>> = { mon: day(300), tue: day(300), wed: day(300), thu: day(300), fri: day(300), sat: day(300), sun: day(300) };
const ctx = (sessions: PlannedSession[], over: Partial<DragContext> = {}): DragContext => ({ sessions, templates, logs: [], program, dailyTimeBudget: roomy, sameDayPairingPreference: 'automatic', asOf: ASOF, move: {}, ...over });
const kinds = (c: DragContext, id: string) => Object.fromEntries(dayVerdicts(c, id, MON).map((v) => [v.date, v.kind]));
const lock = { by: 'user' as const, at: '2026-09-20T10:00:00.000Z' };

describe('dragEligibility', () => {
  const t = (id: string) => byId.get(id)!;
  const today = '2026-09-29';
  it('an ordinary training of tomorrow is allowed', () => {
    expect(dragEligibility(s('a', 'tpl_easy_run', '2026-09-30'), t('tpl_easy_run'), { logged: false, today })).toEqual({ ok: true, askAlways: false });
  });
  it('a training of today that is not logged yet is allowed, a logged one is not', () => {
    expect(dragEligibility(s('a', 'tpl_easy_run', today), t('tpl_easy_run'), { logged: false, today }).ok).toBe(true);
    expect(dragEligibility(s('a', 'tpl_easy_run', today), t('tpl_easy_run'), { logged: true, today })).toEqual({ ok: false, reason: 'history' });
  });
  it('yesterday is history', () => {
    expect(dragEligibility(s('a', 'tpl_easy_run', '2026-09-28'), t('tpl_easy_run'), { logged: false, today })).toEqual({ ok: false, reason: 'history' });
  });
  it('a skipped training is not', () => {
    expect(dragEligibility(s('a', 'tpl_easy_run', '2026-09-30', { status: 'skipped' }), t('tpl_easy_run'), { logged: false, today })).toEqual({ ok: false, reason: 'skipped' });
  });
  it('a recovery walk is not', () => {
    expect(dragEligibility(s('a', 'tpl_herstel', '2026-09-30'), t('tpl_herstel'), { logged: false, today })).toEqual({ ok: false, reason: 'rest' });
  });
  it('a race is not', () => {
    expect(dragEligibility(s('a', 'tpl_race', '2026-10-03'), t('tpl_race'), { logged: false, today })).toEqual({ ok: false, reason: 'race' });
  });
  it('a test is allowed, but always asks for Akkoord', () => {
    expect(dragEligibility(s('a', 'tpl_test_run', '2026-10-01'), t('tpl_test_run'), { logged: false, today })).toEqual({ ok: true, askAlways: true });
  });
  it('a training that a period set down is allowed, with Akkoord and a reason of its own', () => {
    const placed = s('a', 'tpl_mountain_hike', '2026-10-01', { leave: { periodId: 'p', role: 'placed' } });
    expect(dragEligibility(placed, t('tpl_mountain_hike'), { logged: false, today })).toEqual({ ok: true, askAlways: PLACED_ASK_REASON });
    expect(PLACED_ASK_REASON).not.toBe(LEAVE_ASK_REASON);
  });
  it('what a period let lapse has no row and no handle', () => {
    const dropped = s('a', 'tpl_hill_intervals', '2026-10-01', { status: 'skipped', leave: { periodId: 'p', role: 'dropped' } });
    expect(dragEligibility(dropped, t('tpl_hill_intervals'), { logged: false, today })).toEqual({ ok: false, reason: 'skipped' });
  });
  it('a training that only moved aside for a vacation is allowed, with Akkoord', () => {
    const moved = s('a', 'tpl_hill_intervals', '2026-10-01', { leave: { periodId: 'p', role: 'moved' } });
    expect(dragEligibility(moved, t('tpl_hill_intervals'), { logged: false, today })).toEqual({ ok: true, askAlways: LEAVE_ASK_REASON });
  });
  it('a training you moved yourself may move again', () => {
    const own = s('a', 'tpl_easy_run', '2026-10-01', { status: 'moved', movedFromDate: '2026-09-30', lock });
    expect(dragEligibility(own, t('tpl_easy_run'), { logged: false, today })).toEqual({ ok: true, askAlways: false });
  });
});

describe('dayVerdicts', () => {
  const base = [s('lowerA', 'tpl_lower_a', '2026-09-30'), s('easy', 'tpl_easy_run', '2026-10-01'), s('long', 'tpl_long_run', '2026-10-04')];

  it('seven days: past, free, together and where it is now', () => {
    const k = kinds(ctx(base), 'easy');
    expect(k).toEqual({ '2026-09-28': 'blocked', '2026-09-29': 'free', '2026-09-30': 'shared', '2026-10-01': 'origin', '2026-10-02': 'free', '2026-10-03': 'free', '2026-10-04': 'shared' });
    const v = dayVerdicts(ctx(base), 'easy', MON);
    expect(v[0]).toMatchObject({ droppable: false, tone: 'none', chip: 'Dag is voorbij', line: 'Maandag 28 september is al voorbij.' });
    expect(v[1]).toMatchObject({ droppable: true, tone: 'ok', ask: false, chip: 'Lege dag', line: 'Dinsdag 29 september. Lege dag.' });
    expect(v[2].line).toMatch(/^Woensdag 30 september\. Samen met .*, samen \d+ min\./);
    expect(v[3]).toMatchObject({ droppable: true, chip: 'Hier staat hij nu' });
  });

  it('a third training on a day is never possible', () => {
    const full = [...base, s('upperA', 'tpl_upper_a', '2026-10-03'), s('tempo', 'tpl_tempo_run', '2026-10-03')];
    const v = dayVerdicts(ctx(full), 'easy', MON).find((x) => x.date === '2026-10-03')!;
    expect(v).toMatchObject({ kind: 'blocked', droppable: false, tone: 'none', chip: 'Vol', line: 'Zaterdag 3 oktober zit vol.' });
  });

  it('two heavy leg days within 48 hours is amber and asks for a proposal', () => {
    const legs = [s('lowerA', 'tpl_lower_a', '2026-09-30'), s('lowerB', 'tpl_lower_b', '2026-10-03')];
    const v = dayVerdicts(ctx(legs), 'lowerA', MON).find((x) => x.date === '2026-10-02')!;
    expect(v).toMatchObject({ kind: 'clash', droppable: true, tone: 'warn', ask: true });
    expect(v.chip.length).toBeLessThanOrEqual(28);
    expect(v.line).toContain('Dicht op');
    expect(v.line).toContain('ook werk voor je benen');
    expect(v.line).toContain('Liefst 48 uur ertussen');
    expect(v.line).toContain('krijg je een voorstel');
  });

  it('the day the plan leaves empty asks nothing: your own hand decides', () => {
    const v = dayVerdicts(ctx(base, { move: { restDay: 5 } }), 'easy', MON).find((x) => x.date === '2026-10-02')!;
    expect(v).toEqual(dayVerdicts(ctx(base), 'easy', MON).find((x) => x.date === '2026-10-02'));
    expect(v.ask).toBeFalsy();
    // Also with the stored rest row on it, which takes no place and no minutes.
    const withRow = [...base, s('rust', 'tpl_herstel', '2026-10-02')];
    for (const more of [{}, { dailyTimeBudget: { fri: day(60) } }, { sameDayPairingPreference: 'never' as const }]) {
      expect(dayVerdicts(ctx(withRow, more), 'easy', MON).find((x) => x.date === '2026-10-02')).toMatchObject({ kind: 'free', chip: 'Lege dag', ask: false });
    }
  });

  it('a day where the time does not fit is amber', () => {
    const v = dayVerdicts(ctx(base, { dailyTimeBudget: { wed: day(30) } }), 'easy', MON).find((x) => x.date === '2026-09-30')!;
    expect(v).toMatchObject({ kind: 'tight', tone: 'warn', ask: true });
    expect(v.askReason).toMatch(/^Samen \d+ min, meer dan je die dag wilt trainen\.$/);
  });

  it('the days after your goal and illness with a fever are not possible, vacation and trek ask first', () => {
    const c = ctx(base, {
      move: {
        leave: [{ id: 'v', kind: 'no_training', startDate: '2026-10-02', endDate: '2026-10-02' }, { id: 't', kind: 'trek', startDate: '2026-10-03', endDate: '2026-10-03' }],
        goalDay: '2026-10-04',
      },
    });
    const v = Object.fromEntries(dayVerdicts(c, 'easy', MON).map((x) => [x.date, x]));
    expect(v['2026-10-02']).toMatchObject({ kind: 'ask', droppable: true, tone: 'warn', ask: true, chip: 'Vakantie', askReason: 'Je hebt dan vakantie.', skipRules: ['LEAVE-OFF'] });
    expect(v['2026-10-02'].line).toBe('Vrijdag 2 oktober. Je hebt dan vakantie. Als je loslaat, komt eerst de vraag of je dat echt wilt.');
    expect(v['2026-10-03']).toMatchObject({ kind: 'ask', droppable: true, ask: true, chip: 'Tochtdag', askReason: 'Je bent dan op tocht.' });
    expect(v['2026-10-04']).toMatchObject({ droppable: false, chip: 'Na je doel' });
    const ill = dayVerdicts(ctx(base, { move: { illness: [{ id: 'i', kind: 'below_neck', startDate: '2026-09-28' }] } }), 'easy', MON);
    expect(ill.find((x) => x.date === '2026-09-30')).toMatchObject({ droppable: false, chip: 'Je bent ziek' });
  });

  it('a heavy training on the light day around a trek asks first', () => {
    const c = ctx([s('lowerA', 'tpl_lower_a', '2026-10-01')], { move: { leave: [{ id: 't', kind: 'trek', startDate: '2026-10-05', endDate: '2026-10-05' }] } });
    const v = dayVerdicts(c, 'lowerA', MON).find((x) => x.date === '2026-10-04')!;
    expect(v).toMatchObject({ kind: 'ask', droppable: true, ask: true, askReason: 'Rond je tocht houd je je benen liever fris.', skipRules: ['LEAVE-LIGHT'] });
  });

  it('a holiday on the day the plan leaves empty asks about the holiday alone', () => {
    const c = ctx(base, { move: { restDay: 5, leave: [{ id: 'v', kind: 'no_training', startDate: '2026-10-02', endDate: '2026-10-02' }] } });
    const v = dayVerdicts(c, 'easy', MON).find((x) => x.date === '2026-10-02')!;
    expect(v).toMatchObject({ kind: 'ask', chip: 'Vakantie', skipRules: ['LEAVE-OFF'] });
    expect(v.askReason).toBe('Je hebt dan vakantie.');
  });

  it('no thought dash anywhere in a sentence or label', () => {
    const c = ctx([...base, s('lowerB', 'tpl_lower_b', '2026-10-03')], { move: { restDay: 5, goalDay: '2026-10-04', leave: [{ id: 'v', kind: 'no_training', startDate: '2026-09-29', endDate: '2026-09-29' }] } });
    for (const id of ['easy', 'lowerA', 'long']) {
      for (const v of dayVerdicts(c, id, MON)) {
        expect(`${v.chip}${v.line}${v.askReason ?? ''}`).not.toMatch(/[–—]/);
        expect(v.chip.length).toBeLessThanOrEqual(28);
      }
    }
  });
});

describe('nextDroppable and dayAtY', () => {
  const v = dayVerdicts(ctx([s('easy', 'tpl_easy_run', '2026-10-01'), s('full1', 'tpl_upper_a', '2026-10-02'), s('full2', 'tpl_strides_run', '2026-10-02')]), 'easy', MON);
  it('skips days that are not possible', () => {
    expect(nextDroppable(v, '2026-10-01', 1)?.date).toBe('2026-10-03');
    expect(nextDroppable(v, '2026-10-01', -1)?.date).toBe('2026-09-30');
    expect(nextDroppable(v, '2026-10-04', 1)).toBeUndefined();
    expect(nextDroppable(v, '2026-09-29', -1)).toBeUndefined();
  });
  const rects = [{ date: 'a', top: 100, bottom: 200 }, { date: 'b', top: 210, bottom: 300 }, { date: 'c', top: 310, bottom: 400 }];
  it('the day under the finger, or the nearest', () => {
    expect(dayAtY(rects, 150)).toBe('a');
    expect(dayAtY(rects, 204)).toBe('a');
    expect(dayAtY(rects, 207)).toBe('b');
    expect(dayAtY(rects, 60)).toBe('a');
    expect(dayAtY(rects, 430)).toBe('c');
  });
  it('too far outside it is cancelling', () => {
    expect(dayAtY(rects, 40)).toBeUndefined();
    expect(dayAtY(rects, 460)).toBeUndefined();
    expect(dayAtY([], 100)).toBeUndefined();
  });
});

describe('decideMove', () => {
  const week = [s('lowerA', 'tpl_lower_a', '2026-09-30'), s('easy', 'tpl_easy_run', '2026-10-01'), s('lowerB', 'tpl_lower_b', '2026-10-03')];
  const move = (id: string, to: string) => proposeMove(week, templates, id, to, [], program, roomy, 'automatic', ASOF);

  it('the same day is nothing', () => {
    expect(decideMove(move('easy', '2026-10-01')).action).toBe('none');
  });
  it('an ordinary move goes at once', () => {
    const d = decideMove(move('easy', '2026-10-02'));
    expect(d.action).toBe('apply');
    expect(d.proposal.changes).toHaveLength(1);
  });
  it('a cascade asks the sheet and keeps its own reason', () => {
    const p = move('lowerA', '2026-10-02');
    const d = decideMove(p);
    expect(p.changes.length).toBeGreaterThan(1);
    expect(d).toEqual({ action: 'ask', proposal: p });
  });
  it('a conflict that cannot be solved asks the sheet', () => {
    const p = { changes: [{ sessionId: 'x', templateId: 't', templateName: 'T', fromDate: '2026-10-01', toDate: '2026-10-02' }], reason: 'Let op.', resolved: false };
    expect(decideMove(p).action).toBe('ask');
  });
  it('a holiday or a full day is a question with its own reason', () => {
    const verdict = dayVerdicts(ctx(week, { move: { leave: [{ id: 'v', kind: 'no_training', startDate: '2026-10-02', endDate: '2026-10-02' }] } }), 'easy', MON).find((x) => x.date === '2026-10-02')!;
    const d = decideMove(move('easy', '2026-10-02'), { verdict });
    expect(d.action).toBe('ask');
    expect(d.proposal.resolved).toBe(false);
    expect(d.proposal.reason).toBe('Je hebt dan vakantie.');
  });
  it('a test always asks, also when everything is clean, with Akkoord next to Liever niet', () => {
    const d = decideMove(move('easy', '2026-10-02'), { askAlways: true });
    expect(d.action).toBe('ask');
    expect(d.proposal.resolved).toBe(true);
    expect(d.proposal.reason).toBe(TEST_ASK_REASON);
    // A training that moved aside for your holiday gets a sentence of its own, without a test run.
    expect(decideMove(move('easy', '2026-10-02'), { askAlways: LEAVE_ASK_REASON }).proposal.reason).toBe(LEAVE_ASK_REASON);
  });
  it('the action sheet passes nothing along and behaves as before', () => {
    const p = move('easy', '2026-10-02');
    expect(decideMove(p, {})).toEqual({ action: 'apply', proposal: p });
  });
});

describe('newConcernLines', () => {
  it('reports only what the move adds', () => {
    const sess = [s('a', 'tpl_tempo_run', '2026-10-01', { lock }), s('b', 'tpl_intervals', '2026-10-02', { lock })];
    const input = { sessions: sess, logs: [], templates, today: ASOF, restDay: 7, goalDay: '2027-08-01' };
    expect(newConcernLines(input, MON, 'b', '2026-10-03')).toEqual([]);
    const lines = newConcernLines(input, MON, 'b', '2026-10-01');
    expect(lines.length).toBeGreaterThan(0);
    expect(newConcernLines(input, MON, 'b', '2026-10-01', ['TWO-HARD-RUNS'])).toEqual([]);
  });
});

describe('decideMove: the own training stays on its day', () => {
  it('does nothing, also when there is more in the proposal', () => {
    const proposal = { resolved: true, reason: '', changes: [
      { plannedSessionId: 'a', fromDate: '2026-11-02', toDate: '2026-11-02' },
      { plannedSessionId: 'b', fromDate: '2026-11-03', toDate: '2026-11-04' },
    ] } as unknown as Parameters<typeof decideMove>[0];
    expect(decideMove(proposal).action).toBe('none');
  });
});

describe('ghostTop', () => {
  // The row you hold is 72 high, and the day under your finger starts at 360.
  it('puts the bottom of the card above the top of the day under your finger', () => {
    expect(ghostTop({ fingerY: 400, height: 72, targetTop: 360 }) + 72).toBeLessThanOrEqual(360);
  });

  it('gives the same card position within the same day, whatever your finger does', () => {
    const tops = [362, 380, 400, 430, 470].map((fingerY) => ghostTop({ fingerY, height: 72, targetTop: 360 }));
    expect(new Set(tops).size).toBe(1);
  });

  it('moves when you choose another day', () => {
    expect(ghostTop({ fingerY: 500, height: 72, targetTop: 450 })).not.toBe(ghostTop({ fingerY: 400, height: 72, targetTop: 360 }));
  });

  it('follows your finger, above your finger, without a day', () => {
    const a = ghostTop({ fingerY: 400, height: 72 });
    expect(a + 72).toBeLessThanOrEqual(400 - 12);
    expect(ghostTop({ fingerY: 420, height: 72 }) - a).toBe(20);
  });

  it('does not let the card go above the screen', () => {
    expect(ghostTop({ fingerY: 60, height: 72, targetTop: 40 })).toBeGreaterThanOrEqual(8);
  });
});

it('a day you do not train on says so when you drag, on an empty day, together and with a swap', () => {
  const c = ctx([s('a', 'tpl_easy_run', '2026-10-01'), s('b', 'tpl_upper_a', '2026-09-30')]);
  withOpenDays({ allowedDays: ['tue', 'thu'], temporaryExceptions: [] }, () => {
    const line = (swap: boolean, date: string) => {
      const verdicts = dayVerdicts(c, 'a', MON);
      return namesClosedDays(swap ? withSwapVerdicts(c, 'a', verdicts) : verdicts).find((v) => v.date === date)!.line;
    };
    expect(line(false, '2026-10-02')).toBe('Vrijdag 2 oktober. Geen trainingsdag.');
    expect(line(false, '2026-09-30')).toMatch(/^Woensdag 30 september\. Geen trainingsdag\. Samen met /);
    expect(line(true, '2026-09-30')).toMatch(/^Woensdag 30 september\. Geen trainingsdag\. Ruilen met /);
    expect(line(false, '2026-10-01')).not.toContain('Geen trainingsdag');
  });
});
