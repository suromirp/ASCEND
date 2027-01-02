import { describe, it, expect } from 'vitest';
import { suggestMoveDates, type MoveContext } from './moveSuggestions';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { weekdayOf } from '../../utils/dates';
import { setDurationAdjustments } from '../planning/substitutions';
import { withOpenDays } from './openDays';
import type { DailyTimeBudget, Weekday } from '../../models/goalEngineConfig';

describe('suggestMoveDates', () => {
  const { templates, program } = buildDefaultProgramData();
  const MON = '2026-09-28';
  const s = (id: string, templateId: string, date: string, weekStart = MON): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: weekStart, status: 'planned', order: 0 });
  const week = [
    s('herstel', 'tpl_herstel', MON),
    s('upperA', 'tpl_upper_a', '2026-09-29'),
    s('lowerA', 'tpl_lower_a', '2026-09-30'),
    s('easy', 'tpl_easy_run', '2026-10-01'),
    s('upperB', 'tpl_upper_b', '2026-10-02'),
    s('hills', 'tpl_hill_intervals', '2026-10-03'),
    s('long', 'tpl_long_run', '2026-10-04'),
  ];
  const day = (m: number): DailyTimeBudget => ({ preferredMinutes: m, softFlexMinutes: Math.max(15, Math.round(m * 0.15)) });
  const budget: Partial<Record<Weekday, DailyTimeBudget>> = { mon: day(75), tue: day(90), wed: day(75), thu: day(100), fri: day(120), sat: day(200), sun: day(200) };

  it('offers a few one-tap days that keep 48 hours between heavy upper days, never in the past', () => {
    const suggestions = suggestMoveDates(week, templates, 'upperB', [], program, budget, 'automatic', '2026-10-01');
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.length).toBeLessThanOrEqual(3);
    for (const x of suggestions) {
      expect(x.date >= '2026-10-01').toBe(true);
      // Past.
      expect(x.date).not.toBe('2026-09-30');
      // Where it already is.
      expect(x.date).not.toBe('2026-10-02');
      expect(x.proposal.resolved).toBe(true);
      // Nothing else has to move.
      expect(x.proposal.changes).toHaveLength(1);
    }
    // Wednesday the 30th would be one day after Upper A, and is past anyway.
    expect(suggestions.map((x) => x.date)).not.toContain('2026-09-30');
  });

  it('a day you do not train comes last and says so, and stays yours to choose', () => {
    const open = { allowedDays: ['tue', 'thu', 'sat', 'sun'] as Weekday[], temporaryExceptions: [] };
    const ask = () => suggestMoveDates([s('easy', 'tpl_easy_run', '2026-10-01')], templates, 'easy', [], program, undefined, 'automatic', '2026-09-28', 9);
    const suggestions = withOpenDays(open, ask);
    const off = suggestions.map((x) => ['mon', 'wed', 'fri'].includes(weekdayOf(x.date)));
    expect(off).toContain(true);
    expect(off).toEqual([...off].sort((a, b) => Number(a) - Number(b)));
    expect(suggestions.map((x) => x.note)).toEqual(off.map((closed) => (closed ? 'Geen trainingsdag' : 'Lege dag')));
    // Three at a time, so with enough other days it is not offered at all.
    expect(withOpenDays(open, () => suggestMoveDates([s('easy', 'tpl_easy_run', '2026-10-01')], templates, 'easy', [], program, undefined, 'automatic', '2026-09-28')).every((x) => x.note === 'Lege dag')).toBe(true);
  });

  it('says it when the training gets shorter on the new day, and only then', () => {
    setDurationAdjustments([{ from: '2026-10-03', until: '2026-10-31', factor: 0.5 }]);
    const suggestions = suggestMoveDates([s('easy', 'tpl_easy_run', '2026-10-01')], templates, 'easy', [], program, undefined, 'automatic', MON, 14);
    setDurationAdjustments([]);
    for (const x of suggestions) {
      if (x.date < '2026-10-03') expect(x.note).toBe('Lege dag');
      else expect(x.note).toMatch(/^Lege dag\. Duurt dan \d+ min in plaats van \d+$/);
    }
    expect(new Set(suggestions.map((x) => x.date < '2026-10-03')).size).toBe(2);
  });

  it('says whether the day is free or shared', () => {
    const suggestions = suggestMoveDates(week, templates, 'upperB', [], program, budget, 'automatic', '2026-10-01');
    expect(suggestions.every((x) => (x.free && x.note === 'Lege dag') || (!x.free && /^Met .*, samen \d+ min$/.test(x.note)))).toBe(true);
  });

  // A free day is offered before a day that already holds a long training.
  it('puts the free days first, then the days it can share', () => {
    const now = [
      s('herstel', 'tpl_herstel', MON),
      s('easy', 'tpl_easy_run', '2026-10-01'),
      s('upperB', 'tpl_upper_b', '2026-10-02'),
      s('long', 'tpl_long_run', '2026-10-04'),
    ];
    const suggestions = suggestMoveDates(now, templates, 'upperB', [], program, budget, 'automatic', '2026-10-01');
    const free = suggestions.map((x) => x.free);
    expect(free).toContain(true);
    expect(free).toContain(false);
    expect(free.lastIndexOf(true)).toBeLessThan(free.indexOf(false));
  });

  it('without time per day, sharing a day in the same week beats waiting a week', () => {
    const next = week.map((x) => s(`n-${x.id}`, x.templateId, new Date(Date.parse(x.scheduledDate) + 7 * 86400000).toISOString().slice(0, 10), '2026-10-05'));
    const suggestions = suggestMoveDates([...week, ...next.filter((x) => x.templateId !== 'tpl_easy_run')], templates, 'easy', [], program, {}, 'automatic', '2026-10-01');
    // Shares Friday within 120 minutes, and goes before the empty Thursday of the next week.
    expect(suggestions[0].date).toBe('2026-10-02');
    expect(suggestions.every((x) => x.date < '2026-10-05')).toBe(true);
  });

  it('with no time set at all, a full 7-day week still gets suggestions that pair within 120 minutes', () => {
    const next = week.map((x) => s(`n-${x.id}`, x.templateId, new Date(Date.parse(x.scheduledDate) + 7 * 86400000).toISOString().slice(0, 10), '2026-10-05'));
    const suggestions = suggestMoveDates([...week, ...next], templates, 'upperB', [], program, {}, 'automatic', '2026-10-01');
    expect(suggestions.length).toBeGreaterThan(0);
    for (const x of suggestions) expect(x.note).toMatch(/^Met .*, samen \d+ min$/);
    expect(suggestMoveDates([...week, ...next], templates, 'upperB', [], program, {}, 'never', '2026-10-01')).toEqual([]);
  });

  // Not Sunday, next to the long run and Upper B, and not Monday, straight after the long run.
  it('never stacks the leg sessions on one day, never reverses the intended back-to-back, never a third session', () => {
    const now = [
      s('herstel', 'tpl_herstel', MON),
      s('lowerA', 'tpl_lower_a', '2026-09-30'),
      s('easy', 'tpl_easy_run', '2026-10-01'),
      s('hills', 'tpl_hill_intervals', '2026-10-03'),
      s('long', 'tpl_long_run', '2026-10-04'),
      s('upperB', 'tpl_upper_b', '2026-10-04'),
      s('n-herstel', 'tpl_herstel', '2026-10-05', '2026-10-05'),
    ];
    const dates = suggestMoveDates(now, templates, 'hills', [], program, budget, 'automatic', '2026-10-02').map((x) => x.date);
    expect(dates).toContain('2026-10-02');
    expect(dates).not.toContain('2026-10-04');
    expect(dates).not.toContain('2026-10-05');
  });

  // A holiday, the rest day, the day of the goal and an illness hold for the one-tap days too.
  describe('the days the planning keeps free', () => {
    const now = [
      s('herstel', 'tpl_herstel', MON),
      s('easy', 'tpl_easy_run', '2026-10-01'),
      s('upperB', 'tpl_upper_b', '2026-10-02'),
      s('long', 'tpl_long_run', '2026-10-04'),
    ];
    const dates = (context?: MoveContext) => suggestMoveDates(now, templates, 'upperB', [], program, budget, 'automatic', '2026-09-29', 7, context).map((x) => x.date);
    const free = dates();

    it('never a day of a holiday or a trek', () => {
      const day = free[0];
      const holiday = { id: 'v', kind: 'no_training' as const, startDate: day, endDate: day };
      expect(dates({ leave: [holiday] })).not.toContain(day);
      const trek = { id: 't', kind: 'trek' as const, startDate: free[1], endDate: free[1] };
      expect(dates({ leave: [trek] })).not.toContain(free[1]);
    });

    it('the day the plan leaves empty is a suggestion like any other', () => {
      const restDay = new Date(`${free[0]}T12:00:00Z`).getUTCDay() || 7;
      expect(dates({ restDay })).toEqual(free);
      // Also with the stored rest row on it: it takes no place, no minutes and no name.
      const row = { id: 'rust', templateId: 'tpl_herstel', scheduledDate: free[0], weekStartDate: free[0], status: 'planned' as const, order: 0 };
      const notes = suggestMoveDates([...now, row], templates, 'upperB', [], program, budget, 'never', '2026-09-29', 7, { restDay });
      expect(notes.find((x) => x.date === free[0])).toMatchObject({ free: true, note: 'Lege dag' });
    });

    it('never on or after the day of the main goal', () => {
      const goalDay = free[1];
      expect(dates({ goalDay }).every((d) => d < goalDay)).toBe(true);
    });

    it('not today or tomorrow while you are ill', () => {
      const ill = dates({ illness: [{ id: 'i', kind: 'below_neck' as const, startDate: '2026-09-28' }] });
      expect(ill).not.toContain('2026-09-29');
      expect(ill).not.toContain('2026-09-30');
    });
  });
});
