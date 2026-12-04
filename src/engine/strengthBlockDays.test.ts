import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { MODE_NO_CAP_LINE, MODE_SLIM_LINE, MODE_VAST_LINE, daysChange, initialPicks, strengthBlockView } from './strengthBlock';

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
const base = { existingIds: EXISTING, today: '2026-11-20', id: 'nieuw', now: '2026-11-20T08:00:00.000Z' };

describe('daysChange en initialPicks', () => {
  it('1. zelfde trainingen in een andere volgorde is geen wijziging, de opgeslagen volgorde blijft', () => {
    const r = daysChange({ ...base, current: strategy(), over: false, pickedIds: ['t_c', 't_a', 't_b'] });
    expect(r.changed).toBe(false);
    expect(r.newBlock).toBe(false);
    expect(r.block?.sessionTemplateIds).toEqual(EXISTING);
  });

  it('2. een training erbij houdt id, begin en einde en telt het aantal mee', () => {
    const cur = strategy({ sessionsPerWeek: 2, sessionTemplateIds: ['t_a', 't_b'] });
    const r = daysChange({ ...base, current: cur, over: false, pickedIds: EXISTING });
    expect(r.changed).toBe(true);
    expect(r.added).toEqual(['t_c']);
    expect(r.removed).toEqual([]);
    expect(r.block).toMatchObject({ id: 's1', startDate: '2026-11-02', plannedEndDate: '2026-12-28', sessionsPerWeek: 3, sessionTemplateIds: EXISTING });
  });

  it('een training weg haalt hem uit het blok en telt het aantal terug', () => {
    const r = daysChange({ ...base, current: strategy(), over: false, pickedIds: ['t_a', 't_c'] });
    expect(r.removed).toEqual(['t_b']);
    expect(r.block).toMatchObject({ sessionsPerWeek: 2, sessionTemplateIds: ['t_a', 't_c'] });
  });

  it('alles uit is geen wijziging, voor een lopend en een voorbij blok: geen Akkoord, geen leeg blok', () => {
    const lopend = daysChange({ ...base, current: strategy(), over: false, pickedIds: [] });
    expect(lopend.changed).toBe(false);
    expect(lopend.block).toMatchObject({ sessionsPerWeek: 3, sessionTemplateIds: EXISTING });
    const voorbij = daysChange({ ...base, current: strategy({ plannedEndDate: '2026-11-10' }), over: true, pickedIds: [] });
    expect(voorbij.changed).toBe(false);
    expect(voorbij.newBlock).toBe(true);
  });

  it('15. een training uit en weer aan zetten is geen wijziging', () => {
    const r = daysChange({ ...base, current: strategy(), over: false, pickedIds: ['t_a', 't_b', 't_c'].filter((x) => x !== 't_b').concat('t_b') });
    expect(r.changed).toBe(false);
  });

  it('3. een voorbij blok met dezelfde trainingen is toch een nieuw blok van 56 dagen vanaf vandaag', () => {
    const r = daysChange({ ...base, current: strategy({ plannedEndDate: '2026-11-10' }), over: true, pickedIds: EXISTING });
    expect(r.newBlock).toBe(true);
    expect(r.changed).toBe(true);
    expect(r.added).toEqual([]);
    expect(r.block).toMatchObject({ id: 'nieuw', startDate: '2026-11-20', plannedEndDate: '2027-01-15', sessionsPerWeek: 3 });
  });

  it('4. op de einddag zelf loopt het blok nog, dus geen nieuw blok', () => {
    const v = view(strategy(), '2026-12-28');
    const r = daysChange({ ...base, current: strategy(), over: Boolean(v.overSince), pickedIds: EXISTING });
    expect(r.newBlock).toBe(false);
    expect(r.changed).toBe(false);
  });

  it('5. zonder blok is de beginkeuze leeg en komt een nieuw blok pas met een keuze', () => {
    expect(initialPicks(undefined, EXISTING)).toEqual([]);
    expect(daysChange({ ...base, current: undefined, over: false, pickedIds: [] }).changed).toBe(false);
    const r = daysChange({ ...base, current: undefined, over: false, pickedIds: ['t_b', 't_a'] });
    expect(r.newBlock).toBe(true);
    expect(r.block?.sessionTemplateIds).toEqual(['t_a', 't_b']);
  });

  it('6. een oude back-up met 2 per week en drie trainingen begint met de eerste twee', () => {
    const cur = strategy({ sessionsPerWeek: 2 });
    expect(initialPicks(cur, EXISTING)).toEqual(['t_a', 't_b']);
    expect(daysChange({ ...base, current: cur, over: false, pickedIds: ['t_a', 't_b'] }).changed).toBe(false);
    const r = daysChange({ ...base, current: cur, over: false, pickedIds: EXISTING });
    expect(r.block?.sessionsPerWeek).toBe(3);
    expect(r.block?.sessionTemplateIds).toEqual(EXISTING);
  });

  it('7. 5 per week met drie trainingen: beginkeuze drie, niets stil rechtgezet', () => {
    const cur = strategy({ sessionsPerWeek: 5 });
    expect(initialPicks(cur, EXISTING)).toEqual(EXISTING);
    expect(view(cur, '2026-11-20').factLine).toBe('5 keer per week, blok tot 28 december');
    const r = daysChange({ ...base, current: cur, over: false, pickedIds: EXISTING });
    expect(r.changed).toBe(false);
    expect(r.block?.sessionsPerWeek).toBe(5);
  });

  it('8. een training die niet meer bestaat staat niet in de beginkeuze en telt niet mee', () => {
    const cur = strategy({ sessionTemplateIds: ['t_a', 'weg', 't_c'] });
    expect(initialPicks(cur, EXISTING)).toEqual(['t_a', 't_c']);
  });
});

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
