// The flat version of a hill training in the leg load ahead. Made-up trainings.
import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { earlierTodayPoints, legDaySignals } from './legDayEase';
import { fatigueEvents, legFatigueOn } from './legFatigue';

const { templates } = buildDefaultProgramData();
const today = '2026-11-02';
const row = (id: string, templateId: string, scheduledDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: today, status: 'planned', order: 0 });
const plannedSessions = [row('hills', 'tpl_hill_intervals', '2026-11-03'), row('long', 'tpl_long_run', '2026-11-07')];
const base = { logs: [], plannedSessions, templates, today };
const flat = { hills: 'hill_blocks_flat', long: 'long_run_flat' };

describe('the flat version you chose', () => {
  it('has no climb and no descent ahead, and keeps its minutes', () => {
    const hilly = fatigueEvents(base);
    const events = fatigueEvents({ ...base, places: flat });
    for (const e of events) expect(e).toMatchObject({ descentM: 0, climbM: 0 });
    expect(events.map((e) => e.minutes)).toEqual(hilly.map((e) => e.minutes));
    expect(hilly[0].descentM).toBeGreaterThan(0);
  });

  it('lowers the index the day after, without damage of descending and with the effort kept', () => {
    const was = legFatigueOn('2026-11-04', base).contributions[0];
    const now = legFatigueOn('2026-11-04', { ...base, places: flat }).contributions[0];
    expect(was.damage).toBeGreaterThan(0);
    expect(now.damage).toBe(0);
    expect(now.intensity).toBe(was.intensity);
    expect(now.strength).toBeGreaterThan(0);
  });

  it('another way, or the flat way of another training, changes nothing', () => {
    const others: Record<string, string>[] = [{ hills: 'incline_treadmill_intervals' }, { hills: 'long_run_flat' }, { other: 'hill_blocks_flat' }];
    for (const places of others) {
      expect(fatigueEvents({ ...base, places })).toEqual(fatigueEvents(base));
    }
  });

  it('counts on the heavy leg day too, the day after and on the same day', () => {
    const deps = { ...base, injuries: [], checkIns: [] };
    expect(legDaySignals('2026-11-04', { ...deps, places: flat }).baseIndex).toBeLessThan(legDaySignals('2026-11-04', deps).baseIndex);
    expect(earlierTodayPoints('2026-11-03', { ...base, places: flat }).points).toBeLessThan(earlierTodayPoints('2026-11-03', base).points);
  });
});
