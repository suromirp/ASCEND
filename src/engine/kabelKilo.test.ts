// I-181 (eigenaar, 29 november, nagemaakte data): kabelgewichten als 29,3, 26,1 en 22,6 kg. Omgerekende
// ponden uit MacroFactor-logs (24,8 en 20,3 kg) werden een stand of een geleerd gewicht; de kabelstapel is
// in kilo. Forge leert zulke gewichten niet en blijft op kilostappen.
import { describe, expect, it } from 'vitest';
import { exerciseById } from '../data/exercises';
import { DEFAULT_PROFILE, normalizeProfile, type GymProfile } from './strengthSettings';
import { candidatesFor, learnedStack, onKiloGrid, usedOnlyWeights } from './strengthWeights';
import { seedStands, usedKgFromLogs } from './toestelStanden';
import type { SessionLog } from '../models/training';

const cable = exerciseById('lat-pulldown')!;
const gym = (p: Partial<GymProfile> = {}): GymProfile => normalizeProfile({ ...DEFAULT_PROFILE, id: 'g', name: 'Gym', ...p })!;
// Nagemaakt: wat in Forge werd gelogd (kilo) plus twee sets uit MacroFactor, omgerekend uit ponden.
const USED = [20, 25, 25, 30, 20.3, 24.8, 24.8, 20.3];
const offGrid = (list: number[]) => list.filter((w) => !onKiloGrid(w));

describe('kabel in kilo met omgerekende ponden in de logs', () => {
  it('het kilorooster: hele en halve kilo wel, 20,3 en 24,8 niet', () => {
    expect([20, 22.5, 25, 1].every(onKiloGrid)).toBe(true);
    expect([20.3, 24.8, 22.6, 26.1, 29.3].some(onKiloGrid)).toBe(false);
  });

  it('geleerd uit gebruikte gewichten: geen 20,3 of 24,8, en geen stappen die erop voortbouwen', () => {
    expect(offGrid(learnedStack(USED, 5)!)).toEqual([]);
    expect(offGrid(learnedStack([20.3, 24.8, 25, 30], 5)!)).toEqual([]);
  });

  it('alleen gebruikte gewichten: de kilostanden, zonder de ponden', () => {
    expect(usedOnlyWeights(USED)).toEqual([20, 25, 30]);
  });

  it('standen inlezen uit je logs neemt de omgerekende ponden niet mee', () => {
    const seeded = seedStands(gym(), cable, USED)!;
    expect(seeded.exerciseStandsKg?.[cable.id]?.kg).toEqual([20, 25, 30]);
  });

  it('opgeslagen standen met twee pondsporen: Forge stelt alleen kilostanden voor', () => {
    const withTraces = gym({ exerciseStandsKg: { [cable.id]: { kg: [20, 20.3, 24.8, 25, 30, 35] } } });
    const kg = candidatesFor(cable, withTraces, { usedKg: USED })!.map((c) => c.externalKg);
    expect(offGrid(kg)).toEqual([]);
    expect(kg).toContain(25);
  });

  it('elke voorstelbron in kilo: geleerd, alleen gebruikt en standen', () => {
    for (const stackWeights of ['learned', 'used_only'] as const) {
      const kg = candidatesFor(cable, gym(), { usedKg: USED, stackWeights })!.map((c) => c.externalKg);
      expect(offGrid(kg)).toEqual([]);
    }
  });

  it('alleen sets uit MacroFactor: geen 29,3 meer (24,8 plus het gat van 4,5), maar kilostappen', () => {
    // Voor I-181: standen [20,3, 24,8] gaven erboven 29,3, 33,8 en zo verder.
    const before = gym({ exerciseStandsKg: { [cable.id]: { kg: [20.3, 24.8] } } });
    expect(candidatesFor(cable, before, {})!.map((c) => c.externalKg)).toContain(29.3);
    const log = (source: SessionLog['source'], kg: number[]) => ({
      id: `l-${source}-${kg[0]}`, source, gymProfileId: 'g',
      strengthData: [{ exerciseId: cable.id, exerciseName: cable.name, sets: kg.map((weightKg) => ({ weightKg, reps: 10 })) }],
    }) as unknown as SessionLog;
    const used = usedKgFromLogs([log('macrofactor', [20.3, 24.8, 24.8]), log('manual', [27.5])], cable, 'g');
    expect(used).toEqual([27.5]);
    const seeded = seedStands(gym(), cable, used)!;
    const kg = candidatesFor(cable, seeded, {})!.map((c) => c.externalKg);
    expect(kg).not.toContain(29.3);
    expect(offGrid(kg)).toEqual([]);
  });

  it('in Forge zelf gelogd blijft een gewicht buiten het kilorooster meetellen voor de standen', () => {
    const log = { id: 'f', gymProfileId: 'g', strengthData: [{ exerciseId: cable.id, exerciseName: cable.name, sets: [{ weightKg: 84.7, reps: 8 }] }] } as unknown as SessionLog;
    expect(usedKgFromLogs([log], cable, 'g')).toEqual([84.7]);
  });

  it('een blok dat in een andere eenheid is gemerkt (de meeste standen buiten het kilorooster) blijft zoals het is', () => {
    const STANDS = [70.6, 75.3, 80, 84.7, 89.4, 91.6, 96.3, 101, 105.5, 110.2];
    const legPress = exerciseById('leg-press')!;
    const block = gym({ exerciseStandsKg: { [legPress.id]: { kg: STANDS } } });
    const inside = candidatesFor(legPress, block, {})!.map((c) => c.externalKg).filter((w) => w >= 70 && w <= 111);
    expect(inside).toEqual(STANDS);
  });

  it('een stapel met eigen stappen buiten het kilorooster (2,3 kg) houdt je ingetikte gewichten', () => {
    expect(usedOnlyWeights([20.7, 23, 25.3, 27.6])).toEqual([20.7, 23, 25.3, 27.6]);
    expect(learnedStack([20.7, 23, 25.3], 2.5)).toContain(20.7);
    expect(usedOnlyWeights([20, 22.5, 25, 24.8])).toEqual([20, 22.5, 25]);
  });
});
