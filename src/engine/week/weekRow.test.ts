import { describe, expect, it } from 'vitest';
import { doneOnOtherDay, rowExtra } from './weekRow';

// The second line of a day row in Week: at most one thing, in a fixed order of priority.
describe('the one thing in the second line', () => {
  it('five things at once: only the item from Let op, as a warning', () => {
    expect(rowExtra({ concern: '1 dag voor Lange duurloop', moved: true, movedFrom: '2026-11-11', fixed: true, legs: true, pairNote: 'bewust na een rustige loop' }))
      .toEqual({ text: '1 dag voor Lange duurloop', warn: true });
  });

  it('"aangepast" is always there when there is a line, also beside an item from Let op (the number on the row)', () => {
    expect(rowExtra({ concern: 'op je rustdag', adjusted: true })).toEqual({ text: 'op je rustdag', warn: true, also: 'aangepast' });
    // Missed on a row with a grip has no mark on the right, so "gemist" comes first with "aangepast" next to it.
    expect(rowExtra({ missed: true, adjusted: true })).toEqual({ text: 'gemist', warn: false, also: 'aangepast' });
  });

  it('then the rank: adjusted, moved from, fixed appointment, heavy legs, the allowed pair; quiet, without colour', () => {
    expect(rowExtra({ catchNote: 'verplaatst van wo 28', legs: true })).toEqual({ text: 'verplaatst van wo 28', warn: false });
    expect(rowExtra({ adjusted: true, moved: true, fixed: true })).toEqual({ text: 'aangepast', warn: false });
    expect(rowExtra({ moved: true, movedFrom: '2026-11-11', fixed: true })).toEqual({ text: 'verplaatst van wo 11', warn: false });
    expect(rowExtra({ moved: true })?.text).toBe('verplaatst');
    expect(rowExtra({ fixed: true, legs: true })?.text).toBe('vaste afspraak');
    expect(rowExtra({ legs: true, pairNote: 'p' })?.text).toBe('zware benen');
    expect(rowExtra({ pairNote: 'bewust na een rustige loop' })?.text).toBe('bewust na een rustige loop');
    expect(rowExtra({})).toBeUndefined();
  });

  it('done: no more "verplaatst", but still "aangepast"', () => {
    expect(rowExtra({ done: true, moved: true, catchNote: 'verplaatst van wo 28' })).toBeUndefined();
    expect(rowExtra({ done: true, adjusted: true })?.text).toBe('aangepast');
  });

  it('missed with a grip: the word missed, before the rest', () => {
    expect(rowExtra({ missed: true, legs: true })).toEqual({ text: 'gemist', warn: false });
    expect(rowExtra({ missed: true, concern: 'c' })?.warn).toBe(true);
  });
});

// A training done on another day than planned stays on the planned day in Week, and the row says when it was done.
describe('done on another day', () => {
  const session = { id: 'p1', scheduledDate: '2026-11-12' };

  it('the row says "gedaan vr 13"', () => {
    expect(rowExtra({ done: true, doneOn: 'vr 13', legs: true, fixed: true })).toEqual({ text: 'gedaan vr 13', warn: false });
    expect(rowExtra({ done: true, doneOn: 'vr 13', adjusted: true })).toEqual({ text: 'gedaan vr 13', warn: false, also: 'aangepast' });
    expect(rowExtra({ done: true, doneOn: 'vr 6 nov' })).toEqual({ text: 'gedaan vr 6 nov', warn: false });
    expect(rowExtra({ done: true, doneOn: 'vr 13', concern: 'c' })?.warn).toBe(true);
    // Only when it is done: an open row with an old day says nothing about done.
    expect(rowExtra({ doneOn: 'vr 13' })).toBeUndefined();
  });

  it('the same day as in the chart: a log from another day does, the same day and MacroFactor past midnight do not', () => {
    expect(doneOnOtherDay(session, { completedDate: '2026-11-13', plannedSessionId: 'p1', source: 'manual' })).toBe('vr 13');
    expect(doneOnOtherDay(session, { completedDate: '2026-11-10', plannedSessionId: 'p1', source: 'garmin' })).toBe('di 10');
    // Six days away is still without the month, and from seven days with it: a log linked afterwards would otherwise
    // read as the same week.
    expect(doneOnOtherDay(session, { completedDate: '2026-11-18', plannedSessionId: 'p1', source: 'manual' })).toBe('wo 18');
    expect(doneOnOtherDay(session, { completedDate: '2026-11-19', plannedSessionId: 'p1', source: 'manual' })).toBe('do 19 nov');
    expect(doneOnOtherDay(session, { completedDate: '2026-10-12', plannedSessionId: 'p1', source: 'manual' })).toBe('ma 12 okt');
    expect(doneOnOtherDay(session, { completedDate: '2026-11-12', plannedSessionId: 'p1', source: 'manual' })).toBeUndefined();
    expect(doneOnOtherDay(session, { completedDate: '2026-11-11', plannedSessionId: 'p1', source: 'macrofactor' })).toBeUndefined();
    expect(doneOnOtherDay(session, undefined)).toBeUndefined();
  });
});

describe('a missed session with a lapsed catch-up row', () => {
  it('"overgeslagen" stays in front, "inhalen vervallen" is added', () => {
    expect(rowExtra({ skipped: true, catchDropped: true })).toEqual({ text: 'overgeslagen', warn: false, also: 'inhalen vervallen' });
    expect(rowExtra({ skipped: true })).toEqual({ text: 'overgeslagen', warn: false });
  });
});
