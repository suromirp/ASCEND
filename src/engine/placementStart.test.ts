// I-459: een krachtblokvoorstel om 23:01 zette een training op vandaag, die meteen als gemist stond.
// Vandaag telt voor een nieuwe plaatsing alleen tot de avond begint (Avond begint om, advies 20:00).
import { describe, it, expect } from 'vitest';
import { placementStartDate } from './eveningBefore';
import { computeStrengthPlacementPlanForCommittedRange } from './strengthScheduling';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession } from '../models/training';
import type { TrainingAvailability } from '../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../models/strengthProgram';

const at = (h: number, m: number) => new Date(2026, 11, 15, h, m); // dinsdag 15 december, lokale tijd

describe('placementStartDate', () => {
  it('19:59 telt vandaag nog, 20:00 begint op morgen', () => {
    expect(placementStartDate('2026-12-15', at(19, 59), '20:00')).toBe('2026-12-15');
    expect(placementStartDate('2026-12-15', at(20, 0), '20:00')).toBe('2026-12-16');
    expect(placementStartDate('2026-12-15', at(23, 1), '20:00')).toBe('2026-12-16');
  });
  it('volgt de gekozen tijd', () => {
    expect(placementStartDate('2026-12-15', at(20, 30), '21:00')).toBe('2026-12-15');
    expect(placementStartDate('2026-12-15', at(19, 0), '19:00')).toBe('2026-12-16');
  });
  it('zondagavond begint op maandag van de volgende week', () => {
    expect(placementStartDate('2026-12-20', new Date(2026, 11, 20, 22, 0), '20:00')).toBe('2026-12-21');
  });
});

describe('krachtblok in de bevestigde weken om 23:01', () => {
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

  it('met de start op morgen komt er niets op dinsdag', () => {
    const start = placementStartDate('2026-12-15', at(23, 1), '20:00');
    expect(added(start).some((c) => c.includes('2026-12-15'))).toBe(false);
    expect(added(start).length).toBeGreaterThan(0);
  });

  it('met de start op vandaag kan dinsdag nog wel (zo was het lek)', () => {
    expect(added('2026-12-15').some((c) => c.includes('2026-12-15'))).toBe(true);
  });
});
