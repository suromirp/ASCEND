import { describe, it, expect } from 'vitest';
import { weekHighlights, joinNames } from './weekHighlights';
import type { WeekReview } from './weekReview';

const base: WeekReview = {
  weekStart: '2026-10-26', title: 'Week 1 van 4, basisfase', done: 2, planned: 5, plannedWeek: { done: 2, planned: 5 }, minutes: 116, perSport: ['Hardlopen: 8,6 km'], missed: [], missedTemplateIds: [],
  keyPlanned: 1, keyDone: 1, heavier: 0, pain: [], lighter: 0, effort: { easy: 80, hard: 36, uncounted: 0 }, running: false, todayLeft: 0, advice: [],
};

describe('joinNames', () => {
  it('puts "en" between the last two', () => {
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B en C');
    expect(joinNames(['A'])).toBe('A');
  });
});

describe('weekHighlights', () => {
  it('puts pain first and at most two lines', () => {
    const h = weekHighlights({ ...base, pain: ['knie 2 keer'], missed: ['Benen A'], missedTemplateIds: ['x'], heavier: 2, advice: ['x'] });
    expect(h).toHaveLength(2);
    expect(h[0].tone).toBe('warning');
    expect(h[0].text).toContain('knie 2 keer');
    expect(h[1].text).toContain('Benen A');
  });

  it('pain already listed under Lichaam does not ask you to report it', () => {
    const h = weekHighlights({ ...base, pain: ['knie'], painKnown: true });
    expect(h[0].text).toBe('Pijn deze week: knie. Het staat bij Lichaam, daar houdt je planning er rekening mee.');
  });

  it('names a key session that was left undone', () => {
    const h = weekHighlights({ ...base, missed: ['Lange duurloop'], keyMissedName: 'Lange duurloop' });
    expect(h[0].text).toContain('De lange duurloop is de belangrijkste');
  });

  it('gives the advice when there is nothing else, and nothing without advice', () => {
    expect(weekHighlights({ ...base, advice: ['Alles gedaan wat gepland stond. Zo bouw je op.'] })[0].text).toContain('Alles gedaan');
    expect(weekHighlights(base)).toEqual([]);
  });

  it('says nothing was left undone when nothing for today is left undone', () => {
    const h = weekHighlights({ ...base, running: true, todayLeft: 2 });
    expect(h.some((x) => /liggen/.test(x.text))).toBe(false);
  });
});
