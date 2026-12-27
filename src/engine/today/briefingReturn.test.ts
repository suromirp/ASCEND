import { describe, expect, it } from 'vitest';
import { BRIEFING_RETURN_MS, briefingReturnFor, type BriefingReturn } from './briefingReturn';

const AT = 1_000_000;
const MARK: BriefingReturn = { origin: 'sheet', templateId: 'tpl-run', date: '2026-11-15', sessionId: 'ps-1', path: '/week', at: AT };
const here = (over: Partial<Parameters<typeof briefingReturnFor>[1]> = {}): Parameters<typeof briefingReturnFor>[1] => ({ path: '/week', back: true, now: AT + 60_000, origin: 'sheet', ...over });

describe('briefingReturnFor: Terug from the page opens the Briefing again', () => {
  it('back on the same page within half an hour: the Briefing opens', () => {
    expect(briefingReturnFor(MARK, here())).toEqual({ open: MARK, keep: false });
  });
  it('no step back (the tab bar, a link): do not open, and the marker is used up', () => {
    expect(briefingReturnFor(MARK, here({ back: false }))).toEqual({ open: undefined, keep: false });
  });
  it('another page, away too long or a clock that jumped back: do not open', () => {
    expect(briefingReturnFor(MARK, here({ path: '/' })).open).toBeUndefined();
    expect(briefingReturnFor({ ...MARK, entry: 'a' }, here({ entry: 'b' })).open).toBeUndefined();
    expect(briefingReturnFor(MARK, here({ now: AT + BRIEFING_RETURN_MS + 1 })).open).toBeUndefined();
    expect(briefingReturnFor(MARK, here({ now: AT - 1 })).open).toBeUndefined();
  });
  it('another layer on the same page leaves the marker for the right layer', () => {
    expect(briefingReturnFor(MARK, here({ origin: 'mission' }))).toEqual({ open: undefined, keep: true });
  });
  it('the sheet of a training without a planned training cannot open', () => {
    expect(briefingReturnFor({ ...MARK, sessionId: undefined }, here()).open).toBeUndefined();
  });
  it('the evening card opens only its own marker, with a planned training', () => {
    const evening: BriefingReturn = { ...MARK, origin: 'evening' };
    expect(briefingReturnFor(evening, here({ origin: 'evening' })).open).toBe(evening);
    for (const origin of ['mission', 'sheet'] as const) expect(briefingReturnFor(evening, here({ origin }))).toEqual({ open: undefined, keep: true });
    expect(briefingReturnFor({ ...evening, sessionId: undefined }, here({ origin: 'evening' })).open).toBeUndefined();
  });
  it('no marker: nothing', () => {
    expect(briefingReturnFor(undefined, here())).toEqual({ open: undefined, keep: false });
  });
});


describe('briefingReturnFor: the right layer', () => {
  it('another training on the same layer leaves the marker; the same step opens', () => {
    expect(briefingReturnFor(MARK, here({ accepts: (m) => m.templateId === 'tpl-other' }))).toEqual({ open: undefined, keep: true });
    expect(briefingReturnFor({ ...MARK, entry: 'k1' }, here({ entry: 'k1', accepts: () => true })).open?.entry).toBe('k1');
  });
});
