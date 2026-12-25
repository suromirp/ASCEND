// Weights that MacroFactor converted from pounds must not become weights of a cable stack in kilos.
import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { DEFAULT_PROFILE, normalizeProfile, type GymProfile } from '../program/strengthSettings/gymProfile';
import { candidatesFor, learnedStack, onKiloGrid, usedOnlyWeights } from '../program/strengthWeights';
import { seedLearnedWeights, usedKgFromLogs } from './learnedWeights';
import type { SessionLog } from '../../../models/training';

const cable = exerciseById('lat-pulldown')!;
const gym = (p: Partial<GymProfile> = {}): GymProfile => normalizeProfile({ ...DEFAULT_PROFILE, id: 'g', name: 'Gym', ...p })!;
// Sets logged in Forge (kilos), plus sets from MacroFactor that were converted from pounds.
const USED = [20, 25, 25, 30, 20.3, 24.8, 24.8, 20.3];
const offGrid = (list: number[]) => list.filter((w) => !onKiloGrid(w));

describe('cable in kilos with converted pounds in the logs', () => {
  it('the kilo grid: whole and half kilos yes, 20,3 and 24,8 no', () => {
    expect([20, 22.5, 25, 1].every(onKiloGrid)).toBe(true);
    expect([20.3, 24.8, 22.6, 26.1, 29.3].some(onKiloGrid)).toBe(false);
  });

  it('learned from used weights: no 20,3 or 24,8, and no steps that build on them', () => {
    expect(offGrid(learnedStack(USED, 5)!)).toEqual([]);
    expect(offGrid(learnedStack([20.3, 24.8, 25, 30], 5)!)).toEqual([]);
  });

  it('only used weights: the kilo positions, without the pounds', () => {
    expect(usedOnlyWeights(USED)).toEqual([20, 25, 30]);
  });

  it('reading positions from your logs does not take the converted pounds along', () => {
    const seeded = seedLearnedWeights(gym(), cable, USED)!;
    expect(seeded.exerciseStandsKg?.[cable.id]?.kg).toEqual([20, 25, 30]);
  });

  it('stored positions with two pound tracks: Forge proposes only kilo positions', () => {
    const withTraces = gym({ exerciseStandsKg: { [cable.id]: { kg: [20, 20.3, 24.8, 25, 30, 35] } } });
    const kg = candidatesFor(cable, withTraces, { usedKg: USED })!.map((c) => c.externalKg);
    expect(offGrid(kg)).toEqual([]);
    expect(kg).toContain(25);
  });

  it('every proposal source in kilos: learned, only used and positions', () => {
    for (const stackWeights of ['learned', 'used_only'] as const) {
      const kg = candidatesFor(cable, gym(), { usedKg: USED, stackWeights })!.map((c) => c.externalKg);
      expect(offGrid(kg)).toEqual([]);
    }
  });

  it('only sets from MacroFactor: no more 29,3 (24,8 plus the gap of 4,5), but kilo steps', () => {
    // With such weights stored, the gap between them continues above them.
    const before = gym({ exerciseStandsKg: { [cable.id]: { kg: [20.3, 24.8] } } });
    expect(candidatesFor(cable, before, {})!.map((c) => c.externalKg)).toContain(29.3);
    const log = (source: SessionLog['source'], kg: number[]) => ({
      id: `l-${source}-${kg[0]}`, source, gymProfileId: 'g',
      strengthData: [{ exerciseId: cable.id, exerciseName: cable.name, sets: kg.map((weightKg) => ({ weightKg, reps: 10 })) }],
    }) as unknown as SessionLog;
    const used = usedKgFromLogs([log('macrofactor', [20.3, 24.8, 24.8]), log('manual', [27.5])], cable, 'g');
    expect(used).toEqual([27.5]);
    const seeded = seedLearnedWeights(gym(), cable, used)!;
    const kg = candidatesFor(cable, seeded, {})!.map((c) => c.externalKg);
    expect(kg).not.toContain(29.3);
    expect(offGrid(kg)).toEqual([]);
  });

  it('a weight outside the kilo grid logged in Forge itself keeps counting for the positions', () => {
    const log = { id: 'f', gymProfileId: 'g', strengthData: [{ exerciseId: cable.id, exerciseName: cable.name, sets: [{ weightKg: 84.7, reps: 8 }] }] } as unknown as SessionLog;
    expect(usedKgFromLogs([log], cable, 'g')).toEqual([84.7]);
  });

  it('a block marked in another unit (most positions outside the kilo grid) stays as it is', () => {
    const LEARNED = [70.6, 75.3, 80, 84.7, 89.4, 91.6, 96.3, 101, 105.5, 110.2];
    const legPress = exerciseById('leg-press')!;
    const block = gym({ exerciseStandsKg: { [legPress.id]: { kg: LEARNED } } });
    const inside = candidatesFor(legPress, block, {})!.map((c) => c.externalKg).filter((w) => w >= 70 && w <= 111);
    expect(inside).toEqual(LEARNED);
  });

  it('a stack with own steps outside the kilo grid (2,3 kg) keeps your typed weights', () => {
    expect(usedOnlyWeights([20.7, 23, 25.3, 27.6])).toEqual([20.7, 23, 25.3, 27.6]);
    expect(learnedStack([20.7, 23, 25.3], 2.5)).toContain(20.7);
    expect(usedOnlyWeights([20, 22.5, 25, 24.8])).toEqual([20, 22.5, 25]);
  });
});
