import { describe, expect, it } from 'vitest';
import type { SweatEntry } from '../../models/sweat';
import { expectedStageTempC, litersText, stageWater, stageWaterBasisLine, stageWaterLine, stageWaterShort } from './stageWater';

const own: SweatEntry = {
  id: 'a', logId: 'l', date: '2026-06-01', activity: 'walk', durationMinutes: 120, tempC: 26,
  weightBeforeKg: 80, weightAfterKg: 78.8, updatedAt: '2026-06-01T10:00:00.000Z',
};

describe('stageWater', () => {
  it('calculates sweat rate times hours, to half a litre', () => {
    // Section 1 is 20 degrees: default walking 550 ml per hour, 5.5 hours is 3 litres.
    const w = stageWater({ section: 1, minutes: 330 }, undefined);
    expect(w).toMatchObject({ liters: 3, hours: 5.5 });
    expect(w?.rate.basis).toBe('default');
  });
  it('uses the temperature of the stretch and your own measurement', () => {
    expect(expectedStageTempC({ section: 4 })).toBe(26);
    // 600 ml per hour at 26 degrees, 7 hours is 4.2 litres.
    const w = stageWater({ section: 4, minutes: 420 }, [own]);
    expect(w?.rate.basis).toBe('measured');
    expect(w?.liters).toBe(4);
  });
  it('does not calculate with a guess if the site gives no walking time', () => {
    expect(stageWater({ section: 2, minutes: null }, undefined)).toBeUndefined();
  });
  it('gives a temperature of your own priority', () => {
    expect(stageWater({ section: 1, minutes: 60 }, undefined, 30)?.rate.mlPerHour).toBe(750);
  });
});

describe('teksten', () => {
  const w = stageWater({ section: 1, minutes: 330 }, undefined)!;
  it('calls it approximate and marks the default', () => {
    expect(stageWaterLine(w)).toBe('Je zweet op deze etappe ongeveer 3 liter.');
    expect(stageWaterShort(w)).toBe('water ± 3 l');
    expect(stageWaterBasisLine(w)).toContain('nog niet gemeten, naar algemene cijfers');
    expect(stageWaterBasisLine(w)).not.toMatch(/voorzichtig/i);
    expect(stageWaterBasisLine(w)).toContain('Weeg jezelf');
  });
  it('says that the temperature of the stretch is an assumption, and a given temperature is not', () => {
    expect(stageWaterBasisLine(w)).toContain('aanname: bij ongeveer 20 graden, verwacht op een zomerdag');
    const given = stageWater({ section: 1, minutes: 330 }, undefined, 24)!;
    expect(given.tempAssumed).toBe(false);
    expect(stageWaterBasisLine(given)).not.toContain('aanname');
  });
  it('names no default with a measurement of your own', () => {
    const m = stageWater({ section: 4, minutes: 420 }, [own])!;
    expect(stageWaterBasisLine(m)).toContain('op je eigen meting');
    expect(stageWaterShort(m)).toBe('water ± 4 l');
  });
  it('writes litres in Dutch', () => {
    expect(litersText(4)).toBe('4 liter');
    expect(litersText(5.5)).toBe('5,5 liter');
  });
});
