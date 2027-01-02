import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import moveActions from '../../state/moveActions.ts?raw';
import type { PlannedSession } from '../../models/training';
import { proposeMove } from '../planning/scheduleProposals';
import { decideMove, dayVerdicts, type DragContext } from './weekDrag';
import { catchUpEligibility, catchUpNoteFor, catchUpPause, caughtUpNoteFor, catchUpRows, qualifiesForCatchUp, caughtUpMap, droppedCatchUps, movedOutOfWeek, validCatchUp } from './catchUp';

const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const t = (id: string) => byId.get(id)!;
// A Tuesday.
const TODAY = '2026-09-29';
const MON = '2026-09-28';
const s = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: date < MON ? '2026-09-21' : MON, status: 'planned', order: 0, ...extra });
const args = { logged: false, today: TODAY, caughtUp: false };
const lock = { by: 'user' as const, at: '2026-09-29T08:00:00.000Z' };
const change = (toDate: string, over = {}) => ({ sessionId: 'old', templateId: 'tpl_easy_run', templateName: 'x', fromDate: '2026-09-28', toDate, ...over });

describe('catchUpEligibility', () => {
  it('a missed training of yesterday is allowed', () => {
    expect(catchUpEligibility(s('a', 'tpl_easy_run', '2026-09-28'), t('tpl_easy_run'), args)).toEqual({ ok: true });
  });
  it('a missed training of the week before is allowed, of two weeks back is not', () => {
    expect(catchUpEligibility(s('a', 'tpl_easy_run', '2026-09-23'), t('tpl_easy_run'), args).ok).toBe(true);
    expect(catchUpEligibility(s('a', 'tpl_easy_run', '2026-09-18'), t('tpl_easy_run'), args)).toEqual({ ok: false, reason: 'old' });
  });
  it('today and later is just moving', () => {
    expect(catchUpEligibility(s('a', 'tpl_easy_run', TODAY), t('tpl_easy_run'), args)).toEqual({ ok: false, reason: 'future' });
  });
  it('a logged, skipped or already caught up training is not', () => {
    expect(catchUpEligibility(s('a', 'tpl_easy_run', '2026-09-28'), t('tpl_easy_run'), { ...args, logged: true })).toEqual({ ok: false, reason: 'logged' });
    expect(catchUpEligibility(s('a', 'tpl_easy_run', '2026-09-28', { status: 'skipped' }), t('tpl_easy_run'), args)).toEqual({ ok: false, reason: 'skipped' });
    expect(catchUpEligibility(s('a', 'tpl_easy_run', '2026-09-28'), t('tpl_easy_run'), { ...args, caughtUp: true })).toEqual({ ok: false, reason: 'done' });
  });
  it('no recovery walk, race, test or vacation and trek', () => {
    expect(catchUpEligibility(s('a', 'tpl_herstel', '2026-09-28'), t('tpl_herstel'), args)).toEqual({ ok: false, reason: 'rest' });
    expect(catchUpEligibility(s('a', 'tpl_race', '2026-09-28'), t('tpl_race'), args)).toEqual({ ok: false, reason: 'race' });
    expect(catchUpEligibility(s('a', 'tpl_test_run', '2026-09-28'), t('tpl_test_run'), args)).toEqual({ ok: false, reason: 'test' });
    expect(catchUpEligibility(s('a', 'tpl_easy_run', '2026-09-28', { leave: { periodId: 'x', role: 'placed' } }), t('tpl_easy_run'), args)).toEqual({ ok: false, reason: 'leave' });
  });
});

describe('catchUpRows', () => {
  const old = s('old', 'tpl_easy_run', '2026-09-28', { plannedMinutes: 40, order: 2 });
  const { skipped, added } = catchUpRows(old, '2026-10-01', lock, 'new1');
  it('the missed row is skipped and stays on its day', () => {
    expect(skipped).toMatchObject({ id: 'old', status: 'skipped', scheduledDate: '2026-09-28', lock });
  });
  it('the new row has the same template and the same length, your slot and the reference', () => {
    expect(added).toMatchObject({ id: 'new1', templateId: 'tpl_easy_run', scheduledDate: '2026-10-01', weekStartDate: MON, status: 'planned', plannedMinutes: 40, lock, catchUp: { fromId: 'old', fromDate: '2026-09-28' } });
    expect(added.movedFromDate).toBeUndefined();
  });
  it('the new row belongs to the week of its day', () => {
    expect(catchUpRows(old, '2026-10-05', lock, 'n').added.weekStartDate).toBe('2026-10-05');
  });
  it('the old row is not changed, only a copy', () => {
    expect(old.status).toBe('planned');
    expect(old.lock).toBeUndefined();
  });
});

describe('qualifiesForCatchUp', () => {
  const old = s('old', 'tpl_easy_run', '2026-09-28');
  it('only a move to today or later', () => {
    expect(qualifiesForCatchUp(old, t('tpl_easy_run'), change('2026-10-01'), args)).toBe(true);
    expect(qualifiesForCatchUp(old, t('tpl_easy_run'), change(TODAY), args)).toBe(true);
    expect(qualifiesForCatchUp(old, t('tpl_easy_run'), change('2026-09-28'), args)).toBe(false);
    expect(qualifiesForCatchUp(old, t('tpl_easy_run'), change('2026-10-01', { restore: true }), args)).toBe(false);
  });
  it('a training of tomorrow is no catch-up', () => {
    expect(qualifiesForCatchUp(s('old', 'tpl_easy_run', '2026-09-30'), t('tpl_easy_run'), change('2026-10-02', { fromDate: '2026-09-30' }), args)).toBe(false);
  });
});

describe('catching up goes the same way as moving', () => {
  it('a clean day is applied at once, a conflict asks for Akkoord', () => {
    const old = s('old', 'tpl_lower_a', '2026-09-28');
    const clean = decideMove(proposeMove([old], templates, 'old', '2026-10-01', [], undefined, undefined, 'automatic', TODAY));
    expect(clean.action).toBe('apply');
    const other = s('o', 'tpl_lower_b', '2026-10-02', { lock });
    const clash = decideMove(proposeMove([old, other], templates, 'old', '2026-10-01', [], undefined, undefined, 'automatic', TODAY));
    expect(clash.action).toBe('ask');
  });
});

describe('days while dragging', () => {
  const ctx = (sessions: PlannedSession[]): DragContext => ({ sessions, templates, logs: [], asOf: TODAY, move: {}, sameDayPairingPreference: 'automatic' });
  it('the days before today are not possible, its own day says it was there, the rest is possible', () => {
    const old = s('old', 'tpl_easy_run', '2026-09-28');
    const v = Object.fromEntries(dayVerdicts(ctx([old]), 'old', MON).map((x) => [x.date, x]));
    expect(v['2026-09-28'].kind).toBe('origin');
    expect(v['2026-09-28'].line).toContain('stond');
    expect(v['2026-10-01'].droppable).toBe(true);
    expect(v['2026-10-01'].tone).toBe('ok');
  });
  it('a day with a heavy leg day close by is amber and asks for Akkoord', () => {
    const old = s('old', 'tpl_lower_a', '2026-09-28');
    const other = s('o', 'tpl_lower_b', '2026-10-02', { lock });
    const v = dayVerdicts(ctx([old, other]), 'old', MON).find((x) => x.date === '2026-10-01')!;
    expect(v.kind).toBe('clash');
    expect(v.ask).toBe(true);
  });
});

describe('texts and references', () => {
  const added = s('n', 'tpl_easy_run', '2026-10-01', { catchUp: { fromId: 'old', fromDate: '2026-09-28' } });
  it('the new row says where it comes from, the old one where it went', () => {
    expect(catchUpNoteFor(added)).toBe('verplaatst van ma 28');
    expect(caughtUpNoteFor(added, { scheduledDate: '2026-09-28' })).toBe('verplaatst naar do 1');
    expect(catchUpNoteFor(s('x', 'tpl_easy_run', '2026-10-01'))).toBeUndefined();
  });
  it('which rows are caught up: not when the new row itself is skipped', () => {
    const gone = s('m', 'tpl_easy_run', '2026-10-02', { catchUp: { fromId: 'old2', fromDate: '2026-09-27' }, status: 'skipped' });
    expect([...caughtUpMap([added, gone]).keys()]).toEqual(['old']);
  });
});

describe('validCatchUp', () => {
  it('leaves out a hand-edited catch-up instead of crashing', () => {
    expect(validCatchUp({ fromId: 'a', fromDate: '2026-10-27' })).toBe(true);
    expect(validCatchUp({})).toBe(false);
    expect(validCatchUp('wo 28')).toBe(false);
    expect(validCatchUp({ fromId: 'a', fromDate: 'gisteren' })).toBe(false);
    const broken = { id: 'n', templateId: 't', scheduledDate: '2026-10-29', weekStartDate: '2026-10-26', status: 'planned', catchUp: {} } as unknown as PlannedSession;
    expect(caughtUpMap([broken]).size).toBe(0);
    expect(catchUpNoteFor(broken)).toBeUndefined();
  });
});

// The pause that `moveActions` passes along with a catch-up from a proposal.
describe('catchUpPause', () => {
  const missed = s('m', 'tpl_easy_run', '2026-09-22');
  const ch = change('2026-09-30', { sessionId: 'm', fromDate: '2026-09-22' });
  const base = { leave: undefined, illness: undefined, sessions: [missed], templates: byId, programStart: undefined };
  const ok = (pause: ReturnType<typeof catchUpPause>) => qualifiesForCatchUp(missed, t('tpl_easy_run'), ch, { ...args, pause });
  it('without a break the catch-up is allowed', () => {
    expect(ok(catchUpPause(base))).toBe(true);
  });
  it('sick, a period without training or before the start is not', () => {
    expect(ok(catchUpPause({ ...base, illness: [{ id: 'z', kind: 'below_neck', startDate: '2026-09-21', endDate: '2026-09-23' }] }))).toBe(false);
    expect(ok(catchUpPause({ ...base, leave: [{ id: 'p', kind: 'no_training', startDate: '2026-09-21', endDate: '2026-09-23' }] }))).toBe(false);
    expect(ok(catchUpPause({ ...base, programStart: '2026-09-25' }))).toBe(false);
  });
  it('moveActions passes this break along on a catch-up via a proposal, not one of its own', () => {
    expect(moveActions).toMatch(/catchUpPause\(\{/);
    expect(moveActions).not.toMatch(/raceDatesOf/);
  });
  it('the races come from the rows themselves', () => {
    const race = s('r', 'tpl_race', '2026-09-24');
    expect(catchUpPause({ ...base, sessions: [missed, race] }).races).toEqual(['2026-09-24']);
    expect(catchUpPause(base).races).toEqual([]);
  });
});

describe('droppedCatchUps', () => {
  const old = s('old', 'tpl_easy_run', MON, { status: 'skipped' });
  const added = (status: PlannedSession['status']) => s('new', 'tpl_easy_run', TODAY, { status, catchUp: { fromId: 'old', fromDate: MON } });
  it('a lapsed catch-up row disappears and says so at the old row', () => {
    const r = droppedCatchUps([old, added('skipped')]);
    expect([...r.hidden]).toEqual(['new']);
    expect([...r.olds]).toEqual(['old']);
  });
  it('a running catch-up row stays', () => {
    const r = droppedCatchUps([old, added('planned')]);
    expect(r.hidden.size + r.olds.size).toBe(0);
  });
  it('without the old row in the list the new one stays', () => {
    expect(droppedCatchUps([added('skipped')]).hidden.size).toBe(0);
  });
});

// A missed training that you moved, missed again and moved once more.
describe('a catch-up of a catch-up', () => {
  const NEXT = '2026-10-11';
  const chain = (lastDate: string, lastStatus: PlannedSession['status'] = 'planned') => [
    s('a', 'tpl_lower_a', '2026-09-26', { status: 'skipped' }),
    s('b', 'tpl_lower_a', '2026-10-01', { status: 'skipped', catchUp: { fromId: 'a', fromDate: '2026-09-26' } }),
    s('c', 'tpl_lower_a', lastDate, { status: lastStatus, weekStartDate: lastDate > '2026-10-04' ? '2026-10-05' : MON, catchUp: { fromId: 'b', fromDate: '2026-10-01' } }),
  ];
  const shown = (rows: PlannedSession[], week: string) => [...movedOutOfWeek(rows, week).values()].flat().map((m) => `${m.from.id} ${caughtUpNoteFor(m.to, m.from)}`);

  it('every old row points at the day it stands on now, and nothing lapsed', () => {
    const rows = chain(NEXT);
    expect([...caughtUpMap(rows)].map(([id, to]) => [id, to.id])).toEqual([['b', 'c'], ['a', 'c']]);
    const dropped = droppedCatchUps(rows);
    expect(dropped.hidden.size + dropped.olds.size).toBe(0);
  });
  it('each week it left says where it went, with the month', () => {
    expect(shown(chain(NEXT), MON)).toEqual(['b verplaatst naar zo 11 okt']);
    expect(shown(chain(NEXT), '2026-09-21')).toEqual(['a verplaatst naar zo 11 okt']);
    expect(shown(chain(NEXT), '2026-10-05')).toEqual([]);
    expect(catchUpNoteFor(chain(NEXT)[2])).toBe('verplaatst van do 1 okt');
  });
  it('within the week the new row says it, so the old day stays empty', () => {
    expect(shown(chain('2026-10-03'), MON)).toEqual([]);
    expect(shown(chain('2026-10-03'), '2026-09-21')).toEqual(['a verplaatst naar za 3 okt']);
  });
  it('twice in the same week it shows once, on its last day, in any order of the rows', () => {
    const rows = chain(NEXT).map((r) => (r.id === 'a' ? { ...r, scheduledDate: MON, weekStartDate: MON } : r));
    expect(shown(rows, MON)).toEqual(['b verplaatst naar zo 11 okt']);
    expect(shown([...rows].reverse(), MON)).toEqual(['b verplaatst naar zo 11 okt']);
  });
  it('skipped after all, only the first row is left as the missed training', () => {
    const rows = chain(NEXT, 'skipped');
    expect(caughtUpMap(rows).size).toBe(0);
    expect([...droppedCatchUps(rows).hidden]).toEqual(['b', 'c']);
    expect(droppedCatchUps(rows).olds.has('a')).toBe(true);
    expect(shown(rows, MON)).toEqual([]);
  });
  it('a file with a circle does not hang', () => {
    const rows = [s('a', 'tpl_lower_a', MON, { status: 'skipped', catchUp: { fromId: 'b', fromDate: MON } }), s('b', 'tpl_lower_a', MON, { status: 'skipped', catchUp: { fromId: 'a', fromDate: MON } }), s('c', 'tpl_lower_a', NEXT, { catchUp: { fromId: 'b', fromDate: MON } })];
    expect([...caughtUpMap(rows).keys()].sort()).toEqual(['a', 'b']);
  });
});

describe('an exercise that came back goes along within its week', () => {
  const forgeAdd = { kind: 'catchup' as const, proposalId: 'p', at: 'x', from: ['log'], add: [{ slot: 'ex1', templateId: 'tpl_lower_b', sets: 4, fromId: 'log' }] };
  const old = s('old', 'tpl_lower_a', MON, { forgeAdd });
  it('the same week keeps it, another week does not', () => {
    expect(catchUpRows(old, '2026-10-01', lock, 'n').added.forgeAdd).toEqual(forgeAdd);
    expect(catchUpRows(old, '2026-10-05', lock, 'n').added.forgeAdd).toBeUndefined();
  });
  it('a merge or a top-up belongs to the row that was missed', () => {
    expect(catchUpRows({ ...old, forgeAdd: { ...forgeAdd, kind: 'merge' } }, '2026-10-01', lock, 'n').added.forgeAdd).toBeUndefined();
  });
});
