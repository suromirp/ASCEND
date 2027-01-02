import { relayoutForRestDay } from './restDayRelayout';
import { describe, it, expect } from 'vitest';
import { arrangeWeekForRestDay } from './restDay';
import { openDaysWith, withOpenDays } from './openDays';
import { buildDefaultProgramData } from '../../data/defaultProgram';

const { templates } = buildDefaultProgramData();
const pattern = templates.filter((t) => t.defaultDayOfWeek);
const days = (restDay?: 1 | 2 | 3 | 4 | 5) => Object.fromEntries(arrangeWeekForRestDay(pattern, templates, restDay).map((t) => [t.id, t.defaultDayOfWeek]));

describe('arrangeWeekForRestDay', () => {
  it('leaves the usual week alone on Monday', () => {
    expect(days(1)).toEqual(days(undefined));
    expect(days(undefined).tpl_herstel).toBe(1);
  });

  it('puts the rest day where you want it and keeps the weekend', () => {
    for (const r of [2, 3, 4, 5] as const) {
      const d = days(r);
      expect(d.tpl_herstel).toBe(r);
      expect(d.tpl_hill_intervals).toBe(6);
      expect(d.tpl_long_run).toBe(7);
      // Every weekday is used once.
      expect(new Set(Object.values(d)).size).toBe(7);
    }
  });

  it('keeps heavy legs 72 hours after a Sunday hike and the two upper body days apart', () => {
    for (const r of [2, 3, 4, 5] as const) {
      const d = days(r);
      expect(d.tpl_lower_a).toBeGreaterThanOrEqual(3);
      expect(Math.abs(d.tpl_upper_a! - d.tpl_upper_b!)).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('a new rest day in the evening', () => {
  it('moves nothing to today any more', () => {
    const row = { id: 'a', templateId: 'tpl_easy_run', scheduledDate: '2026-11-05', weekStartDate: '2026-11-02', status: 'planned' as const, order: 0 };
    const to = (placeFrom?: string) => relayoutForRestDay([row], { today: '2026-11-02', placeFrom, logged: new Set(), slotDays: new Map([['tpl_easy_run', 1]]), templates }).map((s) => s.scheduledDate);
    expect(to()).toEqual(['2026-11-02']);
    expect(to('2026-11-03')).toEqual([]);
  });

  it('brings nothing heavy to a calm day after illness', () => {
    const row = (templateId: string) => ({ id: 'a', templateId, scheduledDate: '2026-11-05', weekStartDate: '2026-11-02', status: 'planned' as const, order: 0 });
    // Fever, better on Monday: nothing heavy before Thursday.
    const calm = openDaysWith(undefined, [{ id: 'i', kind: 'below_neck', startDate: '2026-11-01', endDate: '2026-11-02' }], '2026-11-02');
    const to = (templateId: string) => withOpenDays(calm, () => relayoutForRestDay([row(templateId)], { today: '2026-11-02', logged: new Set(), slotDays: new Map([[templateId, 3]]), templates })).map((s) => s.scheduledDate);
    expect(to('tpl_upper_a')).toEqual([]);
    expect(to('tpl_easy_run')).toEqual(['2026-11-04']);
  });
});
