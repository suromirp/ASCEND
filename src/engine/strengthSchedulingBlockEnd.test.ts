import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionTemplate } from '../models/training';
import type { TrainingAvailability } from '../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { computeStrengthPlacementPlan } from './strengthScheduling';

// I-462: een blok plant alleen de weken tot zijn einddatum. Een week daarna met één los gepland ding (een losse week
// maanden later) kreeg anders de hele week blokrijen. Alles nagemaakt.
const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] };
const strength = (id: string): SessionTemplate => ({ id, name: id, type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate' } });
const easy: SessionTemplate = { id: 'tpl_easy', name: 'Easy', type: 'cardio', durationVariants: { full: 30 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'light', eccentricLoad: 'none', intensity: 'low' } };
const templates = [strength('tpl_kb_x_2_1'), strength('tpl_kb_x_2_2'), easy];
const weeks = ['2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12', '2027-03-01'];
const sessions: PlannedSession[] = weeks.map((w, i) => ({ id: `p${i}`, templateId: 'tpl_easy', scheduledDate: w, weekStartDate: w, status: 'planned', order: 0 }));
const block = (over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy => ({
  id: 'x', source: 'manual', startDate: '2026-09-21', plannedEndDate: '2026-10-05', plannedBlockWeeks: 2, sessionsPerWeek: 2, splitType: 'upper_lower',
  sessionTemplateIds: ['tpl_kb_x_2_1', 'tpl_kb_x_2_2'], status: 'active',
  createdAt: '2026-09-21T00:00:00.000Z', updatedAt: '2026-09-21T00:00:00.000Z', generated: true, ...over,
});

const weeksOf = (s: StrengthProgramStrategy) => [...new Set(computeStrengthPlacementPlan(s, sessions, templates, availability, '2026-09-09', [])
  .changes.filter((c) => c.action === 'add' && c.newSessionDraft).map((c) => c.newSessionDraft!.weekStartDate))].sort();

describe('een blok plant alleen binnen zijn einddatum', () => {
  it('weken vanaf de einddatum, ook de losse week maanden later, krijgen geen blokrijen', () => {
    expect(weeksOf(block())).toEqual(['2026-09-21', '2026-09-28']);
  });
  it('zonder einddatum geldt het zoals voorheen voor elke week', () => {
    expect(weeksOf(block({ plannedEndDate: undefined, plannedBlockWeeks: undefined }))).toEqual(weeks);
  });
});
