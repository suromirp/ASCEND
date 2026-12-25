import { describe, expect, it } from 'vitest';
import type { WeeklyIntention } from '../../models/checkIn';
import { intentionForWeek, isWeeklyIntention, mergeIntentions } from './weeklyQuestion';

describe('restoring answers', () => {
  const e = (weekStart: string, extra: Partial<WeeklyIntention> = {}): WeeklyIntention => ({ weekStart, questionId: 'WQ-basis-01', question: 'Als ...?', ...extra });

  it('finds the answer of its own week, for the week review', () => {
    const list = [e('2026-10-19', { answer: 'a' }), e('2026-10-26', { answer: 'b' })];
    expect(intentionForWeek(list, '2026-10-26')?.answer).toBe('b');
    expect(intentionForWeek(list, '2026-11-02')).toBeUndefined();
    expect(intentionForWeek(undefined, '2026-10-19')).toBeUndefined();
  });

  it('unions the weeks and lets the device win, but an answer beats a postponed week', () => {
    const incoming = [e('2026-10-19', { answer: 'uit de back-up' }), e('2026-10-26', { answer: 'alleen in de back-up' })];
    const current = [e('2026-10-19', { laterOn: '2026-10-20' }), e('2026-11-02', { answer: 'alleen op het toestel' })];
    expect(mergeIntentions(incoming, current)).toEqual([
      e('2026-10-19', { answer: 'uit de back-up' }),
      e('2026-10-26', { answer: 'alleen in de back-up' }),
      e('2026-11-02', { answer: 'alleen op het toestel' }),
    ]);
    const both = mergeIntentions([e('2026-10-19', { answer: 'oud' })], [e('2026-10-19', { answer: 'nieuw' })]);
    expect(both?.[0].answer).toBe('nieuw');
  });

  it('is undefined when neither side has any', () => {
    expect(mergeIntentions(undefined, undefined)).toBeUndefined();
  });

  it('accepts a good record and refuses a damaged one', () => {
    expect(isWeeklyIntention(e('2026-10-19', { answer: 'ok' }))).toBe(true);
    expect(isWeeklyIntention(e('2026-10-19'))).toBe(true);
    expect(isWeeklyIntention({ weekStart: 'maandag', questionId: 'a', question: 'b' })).toBe(false);
    expect(isWeeklyIntention({ weekStart: '2026-10-19', questionId: '', question: 'b' })).toBe(false);
    expect(isWeeklyIntention({ weekStart: '2026-10-19', questionId: 'a', question: 'b', answer: 42 })).toBe(false);
    expect(isWeeklyIntention(null)).toBe(false);
    expect(isWeeklyIntention([])).toBe(false);
  });
});
