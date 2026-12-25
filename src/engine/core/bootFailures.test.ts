import { describe, it, expect } from 'vitest';
import { bootFailureDetails, bootFailureLine, noteBootOutcomes, type BootFailureRecord } from './bootFailures';

const AT = '2026-11-23T07:00:00.000Z';

describe('bootFailures: a repair step that fails every start, counted', () => {
  it('a first error counts one, a next start counts on', () => {
    const one = noteBootOutcomes(undefined, { failed: ['tidyOldProposals'], succeeded: [] }, AT);
    expect(one).toEqual({ tidyOldProposals: { count: 1, firstAt: AT, lastAt: AT } });
    const two = noteBootOutcomes(one, { failed: ['tidyOldProposals'], succeeded: [] }, '2026-11-24T07:00:00.000Z');
    expect(two?.tidyOldProposals).toEqual({ count: 2, firstAt: AT, lastAt: '2026-11-24T07:00:00.000Z' });
  });

  it('when the step succeeds again, it disappears from the counter; an empty counter is undefined', () => {
    const rec: BootFailureRecord = { tidyOldProposals: { count: 3, firstAt: AT, lastAt: AT } };
    expect(noteBootOutcomes(rec, { failed: [], succeeded: ['tidyOldProposals'] }, AT)).toBeUndefined();
  });

  it('nothing changed: the same value back, so that nothing needs to be written', () => {
    const rec: BootFailureRecord = { a: { count: 1, firstAt: AT, lastAt: AT } };
    expect(noteBootOutcomes(rec, { failed: [], succeeded: ['b'] }, AT)).toBe(rec);
    expect(noteBootOutcomes(undefined, { failed: [], succeeded: ['b'] }, AT)).toBeUndefined();
  });

  it('a broken value from storage counts as empty', () => {
    expect(noteBootOutcomes('rommel' as unknown as BootFailureRecord, { failed: ['a'], succeeded: [] }, AT)).toEqual({ a: { count: 1, firstAt: AT, lastAt: AT } });
    expect(noteBootOutcomes({ a: { count: 'x' } } as unknown as BootFailureRecord, { failed: ['a'], succeeded: [] }, AT)?.a.count).toBe(1);
  });

  it('the sentence: nothing without an error, the step with the most errors in a row first', () => {
    expect(bootFailureLine(undefined)).toBeUndefined();
    expect(bootFailureLine({})).toBeUndefined();
    expect(bootFailureLine({ tidyOldProposals: { count: 1, firstAt: AT, lastAt: AT } })).toBe('Een herstelstap bij het openen mislukte de laatste start. Je gegevens blijven staan; de volgende start probeert het opnieuw.');
    expect(bootFailureLine({ a: { count: 2, firstAt: AT, lastAt: AT }, b: { count: 5, firstAt: AT, lastAt: AT } })).toBe('2 herstelstappen bij het openen mislukten de laatste 5 starts op rij. Je gegevens blijven staan; de volgende start probeert het opnieuw.');
  });

  it('the sentence names no step name; that is behind Details', () => {
    const rec = { 'seedIfEmpty@1': { count: 3, firstAt: AT, lastAt: AT }, tidyOldProposals: { count: 1, firstAt: AT, lastAt: AT } };
    expect(bootFailureLine(rec)).not.toMatch(/seedIfEmpty|tidyOldProposals|@/);
    expect(bootFailureDetails(rec)).toEqual(['seedIfEmpty@1: de laatste 3 starts op rij', 'tidyOldProposals: de laatste start']);
    expect(bootFailureDetails(undefined)).toEqual([]);
  });
});
