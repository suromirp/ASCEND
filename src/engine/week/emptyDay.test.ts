import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { emptyDays, emptyDayWords } from './emptyDay';

const TODAY = '2026-11-04';
const own = { rest: false, line: '' };
const none = { today: TODAY, logged: new Set<string>(), sessions: [], templateById: new Map<string, SessionTemplate>() };

describe('what an empty day is', () => {
  const kind = emptyDays({
    today: TODAY,
    leave: [{ id: 'v', kind: 'no_training', startDate: '2026-11-07', endDate: '2026-11-07' }, { id: 'g', kind: 'no_gym', startDate: '2026-11-08', endDate: '2026-11-08' }],
    illness: [{ id: 'i', kind: 'below_neck', startDate: TODAY }],
    holidays: new Map([['2026-11-09', 'Feestdag']]),
  });

  it('is ill on the days of a fever you reported', () => {
    expect(['2026-11-03', TODAY, '2026-11-05', '2026-11-06'].map(kind)).toEqual(['rest', 'ill', 'ill', 'rest']);
  });
  it('is free on a holiday of yours and on a public holiday, and rest without a gym', () => {
    expect(['2026-11-07', '2026-11-08', '2026-11-09'].map(kind)).toEqual(['free', 'rest', 'free']);
  });
  it('a cold is no fever', () => {
    expect(emptyDays({ today: TODAY, illness: [{ id: 'i', kind: 'above_neck', startDate: TODAY }] })(TODAY)).toBe('rest');
  });
  it('says what it is in words, and that you recover only after a training', () => {
    const template = { id: 't', name: 'T', type: 'strength' } as SessionTemplate;
    const session: PlannedSession = { id: 's', templateId: 't', scheduledDate: '2026-11-03', weekStartDate: '2026-11-02', status: 'planned', order: 0 };
    const week = { ...none, sessions: [session], templateById: new Map([['t', template]]) };
    expect(emptyDayWords(TODAY, 'rest', own, { ...week, logged: new Set(['s']) })).toEqual({ title: 'Rust', line: 'je herstelt van je training' });
    // Missed the day before: nothing to recover from.
    expect(emptyDayWords(TODAY, 'rest', own, week).line).toBe('niets gepland');
    expect(emptyDayWords(TODAY, 'rest', own, none)).toEqual({ title: 'Rust', line: 'niets gepland' });
    expect(emptyDayWords('2026-11-09', 'free', own, { ...none, holidays: new Map([['2026-11-09', 'Feestdag']]) })).toEqual({ title: 'Vrije dag', line: 'Feestdag' });
    expect(emptyDayWords(TODAY, 'ill', own, none).title).toBe('Ziek');
  });
});
