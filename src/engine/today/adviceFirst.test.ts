import { describe, expect, it } from 'vitest';
import type { Advice } from './adviceShared';
import {
  FIRST_SHEET_MAX_SNOOZES, FIRST_SHEET_RULES, firstSheetAdvice, mayShowFirstSheet, mergeFirstSheet, readFirstSheet,
  pausedToday, planProposal, forgetFirstSheetShown, rememberFirstSheetNotNow, rememberFirstSheetShown, type FirstSheetMap, type FirstSheetState,
} from './adviceFirst';
import { oneAnswerPerDay } from './oneAnswerPerDay';

const TODAY = '2026-11-26';
const advice = (ruleId: string, id: string, over: Partial<Advice> = {}): Advice => ({
  id, ruleId, trigger: 'plan_update', title: ruleId, effect: '', why: '', priority: 3, ...over,
});
const reentry = advice('REENTRY', 'reentry:2026-11-24', { reentry: { from: TODAY, until: '2026-12-02', factor: 0.75 } });
const catchUp = advice('MISSED-CATCH-UP', 'missed:p-1', { trigger: 'session_missed', proposal: { id: 'x', trigger: 'session_skipped', issue: '', changes: [{ plannedSessionId: 'p-1', action: 'move', fromDate: '2026-11-20', toDate: TODAY }], alternatives: [], consequences: '', explanation: '', createdAt: '' } });
const state = (over: Partial<FirstSheetState> = {}): FirstSheetState => ({
  on: true, today: TODAY, hasPlan: true, trainingOpen: false, draftOpen: false, otherSheetOpen: false, paused: false, ...over,
});

describe('the class', () => {
  it('is small: the return, waves without a goal and the ladder', () => {
    expect(FIRST_SHEET_RULES).toEqual(['REENTRY', 'NO-GOAL-WAVES', 'BEGINNER-LADDER']);
  });

  it('with REENTRY plus catching up only REENTRY', () => {
    expect(firstSheetAdvice([catchUp, reentry], state())?.id).toBe(reentry.id);
    expect(firstSheetAdvice([catchUp], state())).toBeUndefined();
  });

  it('chooses by the order of the class, not by the list', () => {
    const ladder = advice('BEGINNER-LADDER', 'ladder:2026-11-23', { priority: 9 });
    const waves = advice('NO-GOAL-WAVES', 'nogoal-waves', { priority: 1 });
    expect(firstSheetAdvice([ladder, waves], state())?.id).toBe('nogoal-waves');
    expect(firstSheetAdvice([ladder, waves, reentry], state())?.id).toBe(reentry.id);
  });

  it('advice that waits for another does not come as a sheet', () => {
    expect(firstSheetAdvice([{ ...reentry, blockedBy: 'iets' }], state())).toBeUndefined();
  });
});

describe('when not', () => {
  it('not with an open training, an open draft, another sheet, without a plan, in a break or with the setting off', () => {
    for (const over of [{ trainingOpen: true }, { draftOpen: true }, { otherSheetOpen: true }, { hasPlan: false }, { paused: true }, { on: false }]) {
      expect(firstSheetAdvice([reentry], state(over))).toBeUndefined();
    }
    expect(firstSheetAdvice([reentry], state())?.id).toBe(reentry.id);
  });
});

describe('a running break', () => {
  it('vacation or sickness today: a break; past or reported better: not', () => {
    expect(pausedToday(TODAY, [{ id: 'v', kind: 'no_training', startDate: '2026-11-20', endDate: '2026-11-28' }], undefined)).toBe(true);
    expect(pausedToday(TODAY, [{ id: 'v', kind: 'no_training', startDate: '2026-11-10', endDate: '2026-11-20' }], undefined)).toBe(false);
    expect(pausedToday(TODAY, undefined, [{ id: 'z', kind: 'below_neck', startDate: '2026-11-25' }])).toBe(true);
    expect(pausedToday(TODAY, undefined, [{ id: 'z', kind: 'below_neck', startDate: '2026-11-20', endDate: '2026-11-23' }])).toBe(false);
    expect(pausedToday(TODAY, undefined, undefined)).toBe(false);
  });
});

describe('once per id, Niet nu at most three times', () => {
  it('an id already shown does not come back, also not the next day', () => {
    const shown = rememberFirstSheetShown(undefined, reentry.id, TODAY);
    expect(firstSheetAdvice([reentry], state({ memory: shown }))).toBeUndefined();
    expect(firstSheetAdvice([reentry], state({ memory: shown, today: '2026-11-27' }))).toBeUndefined();
    // A new return after a break has a new id, so it may show.
    const later = { ...reentry, id: 'reentry:2026-12-20' };
    expect(firstSheetAdvice([later], state({ memory: shown, today: '2026-12-20' }))?.id).toBe(later.id);
  });

  it('Niet nu: not again the same day, the next day yes, and after three times no more', () => {
    let memory: FirstSheetMap | undefined;
    const days = ['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'];
    const shownOn: string[] = [];
    for (const day of days) {
      if (!firstSheetAdvice([reentry], state({ memory, today: day }))) continue;
      shownOn.push(day);
      memory = rememberFirstSheetShown(memory, reentry.id, day);
      memory = rememberFirstSheetNotNow(memory, reentry.id, day);
      expect(firstSheetAdvice([reentry], state({ memory, today: day }))).toBeUndefined();
    }
    expect(shownOn).toEqual(['2026-11-26', '2026-11-27', '2026-11-28']);
    expect(memory?.[reentry.id]).toEqual({ shownOn: '2026-11-28', snoozes: FIRST_SHEET_MAX_SNOOZES });
  });

  it('Niet nu touches no answer: only its own folder changes', () => {
    const memory = rememberFirstSheetNotNow(rememberFirstSheetShown({}, reentry.id, TODAY), reentry.id, TODAY);
    expect(Object.keys(memory)).toEqual([reentry.id]);
    expect(mayShowFirstSheet(memory, reentry.id, '2026-11-27')).toBe(true);
  });
});

describe('a failed Akkoord', () => {
  it('the sheet comes back at the next opening, also the same day', () => {
    const shown = rememberFirstSheetShown(undefined, reentry.id, TODAY);
    expect(firstSheetAdvice([reentry], state({ memory: shown }))).toBeUndefined();
    const back = forgetFirstSheetShown(shown, reentry.id, undefined);
    expect(firstSheetAdvice([reentry], state({ memory: back }))?.id).toBe(reentry.id);
  });

  it('an earlier Niet nu stays counted', () => {
    const was = rememberFirstSheetNotNow(rememberFirstSheetShown({}, reentry.id, '2026-11-25'), reentry.id, '2026-11-25');
    const shown = rememberFirstSheetShown(was, reentry.id, TODAY);
    const back = forgetFirstSheetShown(shown, reentry.id, was);
    expect(back[reentry.id]).toEqual({ shownOn: '2026-11-25', snoozes: 1 });
  });
});

describe('opslag', () => {
  it('reads defensively: a broken line drops out and counts', () => {
    expect(readFirstSheet(undefined)).toEqual({ value: undefined, skipped: 0 });
    expect(readFirstSheet('kapot')).toEqual({ value: undefined, skipped: 1 });
    const read = readFirstSheet({ a: { shownOn: TODAY, snoozes: 1 }, b: { shownOn: 'gisteren', snoozes: 0 }, c: { shownOn: TODAY, snoozes: 9 }, d: null });
    expect(read).toEqual({ value: { a: { shownOn: TODAY, snoozes: 1 } }, skipped: 3 });
  });

  it('merging keeps the furthest state per id', () => {
    const merged = mergeFirstSheet({ a: { shownOn: '2026-11-26', snoozes: 1 } }, { a: { shownOn: '2026-11-25', snoozes: 2 }, b: { shownOn: '2026-11-20', snoozes: 0 } });
    expect(merged).toEqual({ a: { shownOn: '2026-11-26', snoozes: 2 }, b: { shownOn: '2026-11-20', snoozes: 0 } });
    expect(mergeFirstSheet(undefined, undefined)).toBeUndefined();
  });
});

describe('together with one answer per day', () => {
  it('the return with the missed training on the rest day holds back the catch-up of the same training, and comes as a sheet', () => {
    const withCatchUp = { ...reentry, reentryCatchUp: { sessionId: 'p-1', name: 'Rustige loop', fromDate: '2026-11-20', toDate: '2026-11-27' } };
    const list = oneAnswerPerDay([catchUp, withCatchUp]);
    expect(list.map((a) => a.id)).toEqual([reentry.id]);
    expect(firstSheetAdvice(list, state())?.waiting?.map((a) => a.id)).toEqual([catchUp.id]);
  });
});

describe('planProposal', () => {
  it('finds a proposal about the whole plan, not one about a single training', () => {
    expect(planProposal([catchUp, reentry])?.id).toBe(reentry.id);
    expect(planProposal([catchUp])).toBeUndefined();
    expect(planProposal([])).toBeUndefined();
  });

  it('leaves out one that waits for another', () => {
    expect(planProposal([{ ...reentry, blockedBy: 'iets' }])).toBeUndefined();
  });
});
