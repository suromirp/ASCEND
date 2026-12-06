// Krachtblok-wizard fase 4: focusPlan met je niveau per groep (E4.15, E4.20). Nagemaakte invoer.

import { describe, expect, it } from 'vitest';
import { BEGINNER_SETS, focusPlaces, focusPlan, groupLevelsFor, normalBigSets, type FocusPlanInput } from './focusPlan';
import type { StrengthAim } from './strengthSettings';
import type { StrengthLevel } from '../data/goalGrowth';

const plan = (input: Partial<FocusPlanInput> & Pick<FocusPlanInput, 'days' | 'minutes'>) => focusPlan({ aim: 'uiterlijk', levels: {}, ...input });
const all = (level: StrengthLevel) => groupLevelsFor({ boven: level, benen: level });

describe('E4.15: Beginner geeft Normaal 8 en Meer 12', () => {
  it('bij Spiermassa en genoeg ruimte: rug, borst en benen op 8, op Meer 12', () => {
    const p = plan({ days: 5, minutes: 75, levels: { borst: 'meer' }, groupLevels: all('beginner') });
    expect(p.groups.rug).toBe(BEGINNER_SETS.normaal);
    expect(p.groups.benen).toBe(BEGINNER_SETS.normaal);
    expect(p.groups.borst).toBe(BEGINNER_SETS.meer);
    // De kleine groepen volgen geen niveau.
    expect(p.groups.schouders).toBe(6);
    expect(p.groups.armen).toBe(4);
  });

  it('bij elk doel hoogstens 8 en 12; wat al lager is blijft', () => {
    for (const aim of ['uiterlijk', 'kracht', 'lopen_bergen', 'fitheid'] as StrengthAim[]) {
      expect(normalBigSets(aim, 'beginner'), aim).toBeLessThanOrEqual(8);
      expect(normalBigSets(aim, 'beginner'), aim).toBe(Math.min(8, normalBigSets(aim, 'gevorderd')));
    }
    expect(normalBigSets('uiterlijk', 'gevorderd')).toBe(10);
    expect(normalBigSets('uiterlijk', 'ervaren')).toBe(10);
    expect(normalBigSets('fitheid', 'beginner')).toBe(6);
  });
});

describe('E4.20: het niveau per groep', () => {
  it('voor elke groep Gevorderd of Ervaren: gelijk aan zonder niveau (fase 1)', () => {
    const cases: Partial<FocusPlanInput>[] = [
      { days: 3, minutes: 60, levels: { borst: 'meer' } },
      { days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', armen: 'meer' } },
      { aim: 'lopen_bergen', days: 4, minutes: 60, legHeavyDays: 2, levels: { rug: 'meer' } },
      { aim: 'kracht', days: 2, minutes: 45, levels: {} },
    ];
    for (const c of cases) {
      const base = plan(c as FocusPlanInput);
      expect(plan({ ...(c as FocusPlanInput), groupLevels: all('gevorderd') })).toEqual(base);
      expect(plan({ ...(c as FocusPlanInput), groupLevels: all('ervaren') })).toEqual(base);
      const full = { aim: 'uiterlijk', levels: {}, ...c } as FocusPlanInput;
      expect(focusPlaces({ ...full, groupLevels: all('ervaren') })).toBe(focusPlaces(full));
    }
  });

  it('benen Beginner, bovenlichaam Gevorderd, 3 keer 60, borst op Meer', () => {
    const p = plan({ days: 3, minutes: 60, levels: { borst: 'meer' }, groupLevels: groupLevelsFor({ boven: 'gevorderd', benen: 'beginner' }) });
    expect(p.groups).toEqual({ borst: 15, rug: 9, schouders: 5, armen: 3, benen: 7, bil: 3, kuit: 3 });
    expect(p.total).toBe(45);
    expect(p.capacity).toBe(48);
  });

  it('de romp volgt geen onderdeel', () => {
    expect(groupLevelsFor({ boven: 'beginner', benen: 'ervaren' })).not.toHaveProperty('romp');
    const a = plan({ aim: 'lopen_bergen', days: 4, minutes: 60, levels: {}, groupLevels: all('beginner') });
    const b = plan({ aim: 'lopen_bergen', days: 4, minutes: 60, levels: {} });
    expect(a.groups.romp).toBe(b.groups.romp);
  });
});
