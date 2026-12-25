// A proposal late in the evening must not put a training on today, because it would show as missed at once. For a new
// placement today counts only until the evening starts (the setting "Avond begint om", advice 20:00).
import { describe, it, expect } from 'vitest';
import { placementStartDate } from '../../today/eveningBefore';
import { computeStrengthPlacementPlanForCommittedRange } from './strengthScheduling';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { PlannedSession } from '../../../models/training';
import type { TrainingAvailability } from '../../../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';

// A Tuesday, in local time.
const at = (h: number, m: number) => new Date(2026, 11, 15, h, m);

describe('placementStartDate', () => {
  it('19:59 still counts today, 20:00 starts on tomorrow', () => {
    expect(placementStartDate('2026-12-15', at(19, 59), '20:00')).toBe('2026-12-15');
    expect(placementStartDate('2026-12-15', at(20, 0), '20:00')).toBe('2026-12-16');
    expect(placementStartDate('2026-12-15', at(23, 1), '20:00')).toBe('2026-12-16');
  });
  it('follows the chosen time', () => {
    expect(placementStartDate('2026-12-15', at(20, 30), '21:00')).toBe('2026-12-15');
    expect(placementStartDate('2026-12-15', at(19, 0), '19:00')).toBe('2026-12-16');
  });
  it('Sunday evening starts on Monday of the next week', () => {
    expect(placementStartDate('2026-12-20', new Date(2026, 11, 20, 22, 0), '20:00')).toBe('2026-12-21');
  });
});

describe('strength block in the confirmed weeks at 23:01', () => {
  const { templates } = buildDefaultProgramData();
  const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] };
  const strategy: StrengthProgramStrategy = {
    id: 'blok', source: 'macrofactor_workouts', startDate: '2026-12-14', sessionsPerWeek: 2, splitType: 'upper_lower',
    sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'], status: 'active', createdAt: '2026-12-14T00:00:00.000Z', updatedAt: '2026-12-14T00:00:00.000Z',
  };
  const sessions: PlannedSession[] = [
    { id: 'e1', templateId: 'tpl_easy_run', scheduledDate: '2026-12-17', weekStartDate: '2026-12-14', status: 'planned', order: 0 },
    { id: 'l1', templateId: 'tpl_long_run', scheduledDate: '2026-12-20', weekStartDate: '2026-12-14', status: 'planned', order: 0 },
  ];

  const added = (asOf: string) => computeStrengthPlacementPlanForCommittedRange(strategy, sessions, templates, availability, [], asOf, [], null, undefined)
    .changes.map((c) => JSON.stringify(c));

  it('with the start on tomorrow nothing comes on Tuesday', () => {
    const start = placementStartDate('2026-12-15', at(23, 1), '20:00');
    expect(added(start).some((c) => c.includes('2026-12-15'))).toBe(false);
    expect(added(start).length).toBeGreaterThan(0);
  });

  it('with the start on today Tuesday is still possible (that was the leak)', () => {
    expect(added('2026-12-15').some((c) => c.includes('2026-12-15'))).toBe(true);
  });
});
