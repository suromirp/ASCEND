import { describe, it, expect } from 'vitest';
import { asPlannedLog, canTickOffAsPlanned } from './asPlanned';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { makesHeavyLegDay } from '../planning/strengthStart';
import type { PlannedSession, SessionLog } from '../../models/training';
import { resolveEffectiveFullDuration } from '../planning/substitutions';

const { templates, program } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const ps = (templateId: string, date: string): PlannedSession => ({ id: `p-${templateId}`, templateId, scheduledDate: date, weekStartDate: date, status: 'planned', order: 0 });

describe('asPlannedLog', () => {
  it('logs the planned minutes and nothing made up', () => {
    const t = tpl('tpl_easy_run');
    const log = asPlannedLog(ps('tpl_easy_run', '2026-10-15'), t, program, '2026-10-15');
    expect(log.durationMinutes).toBe(resolveEffectiveFullDuration(t, '2026-10-15', program));
    expect(log.variant).toBe('full');
    expect(log.sport).toBe('running');
    expect(log.completedDate).toBeUndefined();
    expect(log.outdoorData).toBeUndefined();
  });

  it.each([45, 20, 30])('a walk of %i min logs what its row shows', (minutes) => {
    const row = { ...ps('tpl_walk', '2026-10-15'), plannedMinutes: minutes };
    expect(asPlannedLog(row, tpl('tpl_walk'), program, '2026-10-15').durationMinutes).toBe(minutes);
  });

  it('says that it was on the flat when you chose that, and nothing for another way', () => {
    const log = (place?: string) => asPlannedLog(ps('tpl_hills_descent', '2026-10-15'), tpl('tpl_hills_descent'), program, '2026-10-15', place);
    expect(log('hill_blocks_flat').cardioData).toEqual({ durationMinutes: log().durationMinutes, modality: 'hill_blocks_flat', source: 'manual' });
    expect(log().cardioData).toBeUndefined();
    expect(log('hill_repeats_outdoor').cardioData).toBeUndefined();
    // A long run keeps its numbers in the other block, and there is never a second one.
    const long = (place?: string) => asPlannedLog(ps('tpl_long_run', '2026-10-15'), tpl('tpl_long_run'), program, '2026-10-15', place);
    expect(long('long_run_flat').outdoorData).toMatchObject({ modality: 'long_run_flat', durationMinutes: long().durationMinutes });
    expect(long('long_run_flat').outdoorData?.elevationGainM).toBeUndefined();
    expect(long('long_run_flat').cardioData).toBeUndefined();
    expect(long().outdoorData?.modality).toBeUndefined();
    const logged = (place?: string) => ({ ...long(place), id: 'l', completedDate: '2026-10-15', completedAt: '2026-10-15T10:00:00Z', source: 'manual' }) as SessionLog;
    expect(makesHeavyLegDay(tpl('tpl_long_run'), logged('long_run_flat'))).toBe(false);
    expect(makesHeavyLegDay(tpl('tpl_long_run'), logged())).toBe(true);
    // A choice of before the kind changed.
    expect(log('long_run_flat').cardioData).toBeUndefined();
  });

  it('keeps the day for a training ticked off afterwards', () => {
    expect(asPlannedLog(ps('tpl_easy_run', '2026-10-13'), tpl('tpl_easy_run'), program, '2026-10-15').completedDate).toBe('2026-10-13');
  });

  it('is not offered for rest, nor for strength logged in MacroFactor', () => {
    expect(canTickOffAsPlanned(tpl('tpl_herstel'), false)).toBe(false);
    // A light recovery day is ticked off with its own short length.
    expect(canTickOffAsPlanned(tpl('tpl_herstel'), false, 'active')).toBe(true);
    expect(asPlannedLog(ps('tpl_herstel', '2026-10-12'), tpl('tpl_herstel'), program, '2026-10-12').durationMinutes).toBe(25);
    expect(canTickOffAsPlanned(tpl('tpl_upper_a'), true)).toBe(false);
    expect(canTickOffAsPlanned(tpl('tpl_upper_a'), false)).toBe(true);
    expect(canTickOffAsPlanned(tpl('tpl_long_run'), true)).toBe(true);
  });
});
