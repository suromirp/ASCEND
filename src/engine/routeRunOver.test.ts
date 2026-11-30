// I-232: hoeveel langer een lus bij een looptraining mag zijn. Advies 3 procent, wandelen houdt 12.
import { describe, expect, it } from 'vitest';
import { CLOSE_ENOUGH, SHORT_LIMIT, fitsDistance, overLimitOf, proposalNotes, tooShort } from './routePlanner';
import { RUN_OVER_ADVICE, resolveRunOver } from './routeClimbPlan';

const loop = (distanceM: number) => ({ style: 'adventure' as const, source: 'brouter' as const, points: [], distanceM, ascentM: 0, repeatedShare: 0 });
const run = { distanceKm: 10, ascentM: 0, overLimit: RUN_OVER_ADVICE };
const walk = { distanceKm: 10, ascentM: 0, minutes: 120 };

describe('Lus mag langer zijn', () => {
  it('zonder keuze geldt 3 procent, iets vreemds ook', () => {
    expect(resolveRunOver(undefined)).toBe(0.03);
    expect(resolveRunOver(0.5)).toBe(0.03);
    expect(resolveRunOver(0.12)).toBe(0.12);
  });

  it('104 procent valt bij lopen af met het advies en past bij wandelen', () => {
    expect(fitsDistance(loop(10400), run)).toBe(false);
    expect(fitsDistance(loop(10300), run)).toBe(true);
    expect(fitsDistance(loop(10400), walk)).toBe(true);
  });

  it('met Ruim gaat 110 procent bij lopen door, met Iets langer niet', () => {
    expect(fitsDistance(loop(11000), { ...run, overLimit: 0.12 })).toBe(true);
    expect(fitsDistance(loop(11000), { ...run, overLimit: 0.08 })).toBe(false);
  });

  it('de korte kant en een doel zonder veld blijven zoals ze waren', () => {
    expect(tooShort(loop(9000), run)).toBe(false);
    expect(tooShort(loop(8999), run)).toBe(true);
    expect(overLimitOf({})).toBe(CLOSE_ENOUGH);
    expect(SHORT_LIMIT).toBe(0.1);
  });

  it('de notitie Langer dan volgt dezelfde grens', () => {
    expect(proposalNotes(loop(10400), run)).toEqual(['Langer dan de 10 km van je training.']);
    expect(proposalNotes(loop(10300), run)).toEqual([]);
    expect(proposalNotes(loop(11000), { ...run, overLimit: 0.12 })).toEqual([]);
    expect(proposalNotes(loop(10400), walk).some((n) => n.startsWith('Langer dan'))).toBe(false);
  });
});
