import { describe, expect, it } from 'vitest';
import type { AnchorEntry } from '../../models/heartAnchor';
import { ackHeartNotice, heartNotices, undoHeartNotice } from './heartNotices';

// Everything is made up.
const TODAY = '2026-11-17';
const start: AnchorEntry[] = [
  { field: 'lthr', value: 170, source: 'zelf', changedOn: '2026-10-01' },
  { field: 'maxHr', value: 190, source: 'zelf', changedOn: '2026-10-01' },
];
const byTest: AnchorEntry = { field: 'lthr', value: 176, source: 'testloop', measuredOn: '2026-11-16', changedOn: TODAY, auto: true };
const byRuns: AnchorEntry = { field: 'maxHr', value: 194, source: 'eigen logs', measuredOn: '2026-11-10', changedOn: TODAY, auto: true };
const settings = (...added: AnchorEntry[]) => ({ heartRate: { lthr: 176, maxHr: 194 }, heartRateHistory: [...start, ...added] });

describe('the notice after a number changed by itself', () => {
  it('gives the old and the new number, what it rests on, and what moves with it', () => {
    const [lthr, max] = heartNotices(settings(byTest, byRuns), TODAY);
    expect(lthr).toMatchObject({ field: 'lthr', from: 170, to: 176, line: 'Je drempel ging van 170 naar 176, door je testloop van gisteren.' });
    expect(lthr.why).toBe('Je zones schuiven mee. Je trainingen en je plan blijven staan.');
    expect(max).toMatchObject({ field: 'maxHr', from: 190, to: 194 });
    // With a threshold the zones do not come from the maximum.
    expect(max.why).toBeUndefined();
  });

  it('a first number has nothing to go back to', () => {
    const [n] = heartNotices({ heartRate: { lthr: 176 }, heartRateHistory: [{ ...byTest, source: 'wedstrijd', measuredOn: '2026-10-30' }] }, TODAY);
    expect(n.line).toBe('Je drempel staat nu op 176, door je wedstrijd van 30 oktober.');
    expect(n.from).toBeUndefined();
    expect(undoHeartNotice({ heartRate: { lthr: 176 }, heartRateHistory: [byTest] }, n, TODAY)).toBeUndefined();
  });

  it('is silent about what you typed yourself and about your resting heart rate', () => {
    expect(heartNotices(settings(), TODAY)).toEqual([]);
    expect(heartNotices({ heartRate: { restingHr: 50 }, heartRateHistory: [{ field: 'restingHr', value: 50, source: 'ochtenden', changedOn: TODAY, auto: true }] }, TODAY)).toEqual([]);
  });

  it('Begrepen on one leaves the other, and an old back-up with one seen key still counts', () => {
    const s = settings(byTest, byRuns);
    const [lthr, max] = heartNotices(s, TODAY);
    const one = { ...s, ...ackHeartNotice(s, lthr) };
    expect(heartNotices(one, TODAY).map((n) => n.field)).toEqual(['maxHr']);
    expect(heartNotices({ ...one, ...ackHeartNotice(one, max) }, TODAY)).toEqual([]);
    expect(heartNotices({ ...s, anchorNoticeSeen: `maxHr:eigen logs:194:${TODAY}` }, TODAY).map((n) => n.field)).toEqual(['lthr']);
  });

  it('one tap back gives the old number and closes the notice', () => {
    const s = settings(byTest);
    const undone = undoHeartNotice(s, heartNotices(s, TODAY)[0], TODAY)!;
    expect(undone.heartRate.lthr).toBe(170);
    expect(undone.heartRateHistory.at(-1)).toMatchObject({ value: 170, back: true });
    expect(heartNotices({ ...s, ...undone }, TODAY)).toEqual([]);
  });

  it('going back brings no older notice to the front', () => {
    const line = (value: number, day: string): AnchorEntry => ({ field: 'lthr', value, source: 'testloop', measuredOn: day, changedOn: day, auto: true });
    const s = { heartRate: { lthr: 169 }, heartRateHistory: [line(163, '2026-03-05'), line(164, '2026-07-13'), line(169, TODAY)] };
    const [n] = heartNotices(s, TODAY);
    expect(heartNotices({ ...s, ...undoHeartNotice(s, n, TODAY)! }, TODAY)).toEqual([]);
  });
});
