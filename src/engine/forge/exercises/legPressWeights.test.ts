// With stored machine weights every weight Forge sets itself (prescription, warm-up, carrying a change over, "Minder"
// and "Meer") must be one of them.
import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { DEFAULT_PROFILE, normalizeProfile, type GymProfile } from '../program/strengthSettings/gymProfile';
import { candidatesFor, learnedStack } from '../program/strengthWeights';
import { makeSnap, nextLearnedWeight } from '../session/forgeInput';

const legPress = exerciseById('leg-press')!;
// Uneven steps, as on a stack that is marked in another unit.
const LEARNED = [70.6, 75.3, 80, 84.7, 89.4, 91.6, 96.3, 101, 105.5, 110.2];
const gym = (p: Partial<GymProfile>): GymProfile => normalizeProfile({ ...DEFAULT_PROFILE, id: 'g', name: 'Gym', ...p })!;
const withLearned = gym({ exerciseStandsKg: { [legPress.id]: { kg: LEARNED } } });

describe('leg press with positions', () => {
  it('the leg press with pins is a machine with a weight block', () => {
    expect(legPress.resistance).toBe('machine_stack');
  });

  it('the weights Forge can propose are within the range exactly the positions', () => {
    const c = candidatesFor(legPress, withLearned, { usedKg: [83, 87.5, 99] })!;
    const inside = c.map((x) => x.externalKg).filter((w) => w >= LEARNED[0] && w <= LEARNED[LEARNED.length - 1]);
    expect(inside).toEqual(LEARNED);
  });

  it('rounding (warming up, carrying through, Terugzetten) always lands on a position', () => {
    const snap = makeSnap(legPress, withLearned, undefined, 90);
    for (const kg of [72, 83.1, 86, 90.4, 93.9, 100, 104, 107]) expect(LEARNED).toContain(snap(kg));
  });

  it('Minder and Meer go from position to position', () => {
    expect(nextLearnedWeight(LEARNED, 84.7, 1, 5)).toBe(89.4);
    expect(nextLearnedWeight(LEARNED, 89.4, 1, 5)).toBe(91.6);
    expect(nextLearnedWeight(LEARNED, 105.5, -1, 5)).toBe(101);
  });

  it('without stored positions Forge learns from used weights and fills a large gap with the step of the profile', () => {
    // Without stored weights 91.6 looks like 202 pounds and drops out, and between 89.4 and 105.5 come weights that
    // this machine does not have.
    const learned = learnedStack([84.7, 89.4, 91.6, 105.5], 5)!;
    expect(learned.filter((w) => w > 80 && w < 106)).toEqual([84.7, 89.4, 94.4, 99.4, 104.4, 105.5]);
    expect(learnedStack([84.7, 89.4, 91.6, 105.5], 5, { fillGaps: false })!.filter((w) => w > 80 && w < 106)).toEqual([84.7, 89.4, 91.6, 105.5]);
  });
});
