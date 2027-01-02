import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import type { PlanChangeItem } from '../../models/planChange';
import { previewProposal, sheetAnswer, visiblyChanged } from './proposalPreview';

// Made-up week from a Monday on. Every proposal that visibly changes a row needs a line for it in the sheet, and
// only then "Akkoord" is allowed.
const { templates } = buildDefaultProgramData();
const s = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-11-16', status: 'planned', order: 0, ...extra });
const week = () => [s('legs', 'tpl_lower_a', '2026-11-17'), s('easy', 'tpl_easy_run', '2026-11-19'), s('long', 'tpl_long_run', '2026-11-22')];
const answer = (items: PlanChangeItem[], sessions = week()) => {
  const data = previewProposal(items, sessions, templates);
  return { data, answer: sheetAnswer({ items, data, extraLines: 0 }) };
};

describe('a different length on the same day', () => {
  it('the short version after a trek (as in trek.test.ts): a line with the minutes, and Akkoord', () => {
    const item: PlanChangeItem = { plannedSessionId: 'legs', action: 'move', fromDate: '2026-11-17', toDate: '2026-11-17', plannedMinutes: 45, reason: 'Iets eerder dan gewenst na je tocht, daarom de korte versie.' };
    const { data, answer: a } = answer([item]);
    expect(data.moves).toEqual([{ name: expect.any(String), action: 'length', to: '2026-11-17', sessionId: 'legs', minutes: 45 }]);
    expect(a.canAccept).toBe(true);
    expect(data.weeks.map((w) => w.weekStart)).toEqual(['2026-11-16']);
  });

  it('a goal or setting with only a different length (horizonChange, restore): a line, and Akkoord', () => {
    const sessions = week().map((x) => (x.id === 'long' ? { ...x, plannedMinutes: 90 } : x));
    const item: PlanChangeItem = { plannedSessionId: 'long', action: 'move', fromDate: '2026-11-22', toDate: '2026-11-22', restore: true, plannedMinutes: 75, reason: 'Past bij je nieuwe doel.' };
    const { data, answer: a } = answer([item], sessions);
    expect(data.moves).toEqual([{ name: expect.any(String), action: 'length', to: '2026-11-22', sessionId: 'long', minutes: 75 }]);
    expect(a.canAccept).toBe(true);
  });

  it('a move and a length in one proposal: both in the list', () => {
    const items: PlanChangeItem[] = [
      { plannedSessionId: 'easy', action: 'move', fromDate: '2026-11-19', toDate: '2026-11-20' },
      { plannedSessionId: 'legs', action: 'move', fromDate: '2026-11-17', toDate: '2026-11-17', plannedMinutes: 45 },
    ];
    const { data, answer: a } = answer(items);
    expect(data.moves.map((m) => [m.action, m.sessionId])).toEqual([['move', 'easy'], ['length', 'legs']]);
    expect(a.canAccept).toBe(true);
  });
});

describe('a different mark of a vacation or trek', () => {
  it('a line, and Akkoord', () => {
    const sessions = week().map((x) => (x.id === 'easy' ? { ...x, lock: { by: 'user' as const, at: 'x' }, leave: { periodId: 'v1', role: 'moved' as const, from: '2026-11-18' } } : x));
    const item: PlanChangeItem = { plannedSessionId: 'easy', action: 'keep', leave: null };
    const { data, answer: a } = answer([item], sessions);
    expect(data.moves).toEqual([{ name: expect.any(String), action: 'mark', to: '2026-11-19', sessionId: 'easy', leaveOn: false }]);
    expect(a.canAccept).toBe(true);
  });
});

describe('sheetAnswer is strict', () => {
  it('a row that visibly changes without a line: no Akkoord', () => {
    const items: PlanChangeItem[] = [{ plannedSessionId: 'legs', action: 'move', fromDate: '2026-11-17', toDate: '2026-11-18' }];
    const data = previewProposal(items, week(), templates);
    expect(sheetAnswer({ items, data: { ...data, moves: [] }, extraLines: 1 }).canAccept).toBe(false);
    // A line for another row does not help.
    expect(sheetAnswer({ items, data: { ...data, moves: [{ name: 'Rustige duurloop', action: 'move', sessionId: 'easy' }] }, extraLines: 0 }).canAccept).toBe(false);
  });

  it('a new row without the line "erbij": no Akkoord', () => {
    const items: PlanChangeItem[] = [{ action: 'add', newSessionDraft: { templateId: 'tpl_upper_a', scheduledDate: '2026-11-18', weekStartDate: '2026-11-16' } }];
    const data = previewProposal(items, week(), templates);
    expect(sheetAnswer({ items, data, extraLines: 0 }).canAccept).toBe(true);
    expect(sheetAnswer({ items, data: { moves: [{ name: 'x', action: 'move', sessionId: 'easy' }], changedIds: [] }, extraLines: 0 }).canAccept).toBe(false);
  });

  it('a proposal that does nothing visible except fixing, with other lines: Akkoord stays', () => {
    const items: PlanChangeItem[] = [
      { plannedSessionId: 'easy', action: 'move', fromDate: '2026-11-19', toDate: '2026-11-20' },
      { plannedSessionId: 'long', action: 'move', fromDate: '2026-11-22', toDate: '2026-11-22' },
    ];
    expect(answer(items).answer.canAccept).toBe(true);
  });

  it('visiblyChanged: a lock does not count, a length and a mark do', () => {
    const a = s('a', 'tpl_easy_run', '2026-11-19');
    expect(visiblyChanged(a, { ...a, lock: { by: 'user', at: 'x' } })).toBe(false);
    expect(visiblyChanged(a, { ...a, plannedMinutes: 30 })).toBe(true);
    expect(visiblyChanged(a, { ...a, leave: { periodId: 'v', role: 'placed' } })).toBe(true);
    expect(visiblyChanged({ ...a, status: 'skipped' }, undefined)).toBe(false);
  });
});

describe('a proposal with only stored rest rows', () => {
  const rest = s('rust', 'tpl_herstel', '2026-11-16');
  const draft = { templateId: 'tpl_herstel', scheduledDate: '2026-11-18' } as PlanChangeItem['newSessionDraft'];
  const accepted = { showEmpty: true, canAccept: true, unshown: false };

  it('a fever or a holiday on a day that is empty already: the empty text, and Akkoord', () => {
    expect(answer([{ plannedSessionId: 'rust', action: 'remove', fromDate: '2026-11-16', reason: '' }], [...week(), rest]).answer).toEqual(accepted);
    expect(answer([{ plannedSessionId: 'rust', action: 'move', fromDate: '2026-11-16', toDate: '2026-11-18', reason: '' }], [...week(), rest]).answer).toEqual(accepted);
    expect(answer([{ action: 'add', newSessionDraft: draft, reason: '' }]).answer).toEqual(accepted);
  });

  it('beside a training that changes only the training has a line', () => {
    const { data, answer: a } = answer([{ plannedSessionId: 'rust', action: 'remove', reason: '' }, { plannedSessionId: 'easy', action: 'remove', reason: '' }], [...week(), rest]);
    expect(data.moves.map((m) => m.sessionId)).toEqual(['easy']);
    expect(a).toEqual({ showEmpty: false, canAccept: true, unshown: false });
  });

  it('a training that the plan dropped is not taken for a moved rest row', () => {
    const items: PlanChangeItem[] = [{ action: 'add', newSessionDraft: draft, reason: '' }];
    expect(sheetAnswer({ items, data: { moves: [], emptyIds: ['rust'], emptyNew: 0 }, extraLines: 0 }).canAccept).toBe(false);
  });

  it('a training without a line is still no Akkoord', () => {
    const items: PlanChangeItem[] = [{ plannedSessionId: 'easy', action: 'remove', reason: '' }];
    expect(sheetAnswer({ items, data: { moves: [], emptyIds: ['rust'] }, extraLines: 0 }).canAccept).toBe(false);
  });
});
