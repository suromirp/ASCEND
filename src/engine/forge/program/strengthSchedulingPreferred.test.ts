import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import type { TrainingAvailability } from '../../../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { computeStrengthPlacementPlan } from './strengthScheduling';
import { isoWeekday } from '../../../utils/dates';

// The weekdays of the wizard go to the planner as a preference, only when the costs are equal. Without a preference
// it plans as before.
const ASOF = '2026-09-09';
const MONDAY = '2026-09-21';
const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] };
const upper = (id: string): SessionTemplate => ({ id, name: id, type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate' } });
const lower = (id: string): SessionTemplate => ({ id, name: id, type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high' } });
const easy: SessionTemplate = { id: 'tpl_easy', name: 'Easy', type: 'cardio', durationVariants: { full: 30 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'light', eccentricLoad: 'none', intensity: 'low' } };
const templates = [upper('tpl_kb_x_1_1'), lower('tpl_kb_x_1_2'), upper('tpl_kb_x_1_3'), easy];
const sessions: PlannedSession[] = [{ id: 'p_easy', templateId: 'tpl_easy', scheduledDate: '2026-09-23', weekStartDate: MONDAY, status: 'planned', order: 0 }];

function block(over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy {
  return {
    id: 'x', source: 'manual', startDate: '2026-09-01', sessionsPerWeek: 3, splitType: 'upper_lower_upper',
    sessionTemplateIds: ['tpl_kb_x_1_1', 'tpl_kb_x_1_2', 'tpl_kb_x_1_3'], status: 'active',
    createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z', generated: true, ...over,
  };
}

// Per training the weekday (0 is Monday) where the planner puts it.
function days(strategy: StrengthProgramStrategy): Record<string, number> {
  const plan = computeStrengthPlacementPlan(strategy, sessions, templates, availability, ASOF, []);
  const out: Record<string, number> = {};
  for (const c of plan.changes) if (c.action === 'add' && c.newSessionDraft) out[c.newSessionDraft.templateId] = isoWeekday(c.newSessionDraft.scheduledDate) - 1;
  return out;
}

describe('preferred days of the Krachtblok', () => {
  it('without a preference the planner chooses itself, with a preference the days of the wizard', () => {
    const free = days(block());
    expect(free).toEqual({ tpl_kb_x_1_1: 0, tpl_kb_x_1_2: 1, tpl_kb_x_1_3: 3 });
    const preferred = days(block({ preferredWeekdays: [1, 3, 5] }));
    expect(preferred).toEqual({ tpl_kb_x_1_1: 1, tpl_kb_x_1_2: 3, tpl_kb_x_1_3: 5 });
    expect(preferred).not.toEqual(free);
  });

  it('a list that does not match the trainings does not count', () => {
    expect(days(block({ preferredWeekdays: [1, 3] }))).toEqual(days(block()));
    expect(days(block({ preferredWeekdays: [1, 3, 9] }))).toEqual(days(block()));
  });
});

describe('draftStrategy keeps the weekdays of the example', () => {
  it('new trainings get the days, keeping keeps them, and without days an old preference lapses', async () => {
    const { draftStrategy } = await import('./strengthBlockDraft');
    const draft = { aim: 'hypertrofie' as const, days: 3, layout: 'auto' as const, minutes: 60, weeks: 8, levels: {} };
    const base = { over: false, today: '2026-09-21', id: 'nieuw', now: '2026-09-21T08:00:00.000Z' };
    const made = draftStrategy({ ...base, draft, current: undefined, templateIds: ['a', 'b', 'c'], weekdays: [0, 2, 4] });
    expect(made.preferredWeekdays).toEqual([0, 2, 4]);
    const kept = draftStrategy({ ...base, draft: { ...draft, layout: 'keep' }, current: made, templateIds: [] });
    expect(kept.preferredWeekdays).toEqual([0, 2, 4]);
    const redone = draftStrategy({ ...base, draft, current: made, templateIds: ['d', 'e', 'f'] });
    expect(redone.preferredWeekdays).toBeUndefined();
    expect(draftStrategy({ ...base, draft, current: undefined, templateIds: ['a', 'b'], weekdays: [0, 2, 4] }).preferredWeekdays).toBeUndefined();
  });
});
