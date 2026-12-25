import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { MODE_NO_CAP_LINE, MODE_SLIM_LINE, MODE_FIXED_LINE, strengthBlockView } from './strengthBlock';

// The choice of trainings is a set, and the number per week is the number of trainings.
const TEMPLATES = [
  { id: 't_a', name: 'Bovenlichaam A', type: 'strength' as const, durationVariants: { full: 60 } },
  { id: 't_b', name: 'Benen A', type: 'strength' as const, durationVariants: { full: 60 } },
  { id: 't_c', name: 'Bovenlichaam B', type: 'strength' as const, durationVariants: { full: 60 } },
];
const EXISTING = ['t_a', 't_b', 't_c'];

function strategy(over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy {
  return {
    id: 's1',
    source: 'manual',
    startDate: '2026-11-02',
    plannedBlockWeeks: 8,
    plannedEndDate: '2026-12-28',
    sessionsPerWeek: 3,
    splitType: 'upper_lower',
    sessionTemplateIds: [...EXISTING],
    status: 'active',
    createdAt: '2026-11-02T08:00:00.000Z',
    updatedAt: '2026-11-02T08:00:00.000Z',
    ...over,
  };
}

const view = (s: StrengthProgramStrategy, today: string, caps: { forgeCapStrength?: unknown } = {}, strengthModel?: unknown) =>
  strengthBlockView({ strategies: [s], templates: TEMPLATES, strengthModel, caps, today });

describe('the fact line and the time limit', () => {
  it('names the year of the end only in another year', () => {
    expect(view(strategy({ startDate: '2026-12-04', plannedEndDate: '2027-01-29' }), '2026-12-04').factLine).toBe('3 keer per week, blok tot 29 januari 2027');
  });

  it('an open block without an end has no part about the end', () => {
    expect(view(strategy({ plannedBlockWeeks: undefined, plannedEndDate: undefined }), '2026-11-20').factLine).toBe('3 keer per week');
  });

  it('a past block keeps saying "blok voorbij sinds"', () => {
    expect(view(strategy(), '2026-12-29').factLine).toBe('3 keer per week, blok voorbij sinds 28 december');
  });

  it('without a limit capActive is false and the line says so honestly', () => {
    const v = view(strategy(), '2026-11-20');
    expect(v.capActive).toBe(false);
    expect(v.modeLine).toBe(MODE_NO_CAP_LINE);
  });

  it('a chosen limit of 60 gives capActive true, and the line depends on the mode', () => {
    const fixed = view(strategy(), '2026-11-20', { forgeCapStrength: 60 });
    expect(fixed.capActive).toBe(true);
    expect(fixed.modeLine).toBe(MODE_FIXED_LINE);
    expect(view(strategy(), '2026-11-20', { forgeCapStrength: 60 }, { forgeMode: 'slim' }).modeLine).toBe(MODE_SLIM_LINE);
  });
});
