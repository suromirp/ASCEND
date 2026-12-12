import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { MODE_NO_CAP_LINE, MODE_SLIM_LINE, MODE_VAST_LINE, strengthBlockView } from './strengthBlock';

// Trainingen kiezen in het Krachtblok: de keuze is een verzameling, het aantal per week is het aantal trainingen
// (docs/onderhoud/2026-12-04-krachtblok-fix-ontwerp.md, randgevallen 1 tot 8, 11 en 12). Alles nagemaakt.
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

describe('de feitregel en de tijdsgrens', () => {
  it('11. noemt het jaar van het einde alleen in een ander jaar', () => {
    expect(view(strategy({ startDate: '2026-12-04', plannedEndDate: '2027-01-29' }), '2026-12-04').factLine).toBe('3 keer per week, blok tot 29 januari 2027');
  });

  it('11. een open blok zonder einde heeft geen deel over het einde', () => {
    expect(view(strategy({ plannedBlockWeeks: undefined, plannedEndDate: undefined }), '2026-11-20').factLine).toBe('3 keer per week');
  });

  it('11. een voorbij blok blijft "blok voorbij sinds" zeggen', () => {
    expect(view(strategy(), '2026-12-29').factLine).toBe('3 keer per week, blok voorbij sinds 28 december');
  });

  it('12. zonder grens is capActive onwaar en zegt de regel het eerlijk', () => {
    const v = view(strategy(), '2026-11-20');
    expect(v.capActive).toBe(false);
    expect(v.modeLine).toBe(MODE_NO_CAP_LINE);
  });

  it('12. een gekozen grens van 60 geeft capActive waar, en de regel hangt aan de modus', () => {
    const vast = view(strategy(), '2026-11-20', { forgeCapStrength: 60 });
    expect(vast.capActive).toBe(true);
    expect(vast.modeLine).toBe(MODE_VAST_LINE);
    expect(view(strategy(), '2026-11-20', { forgeCapStrength: 60 }, { forgeMode: 'slim' }).modeLine).toBe(MODE_SLIM_LINE);
  });
});
