import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { barFor, candidatesFor, dumbbellsAsTotal, externalFromLoad, loadFromExternal, learnedStack, looksLikePounds, nearestIndex, profileFor, usedWeights } from './strengthWeights';
import { DEFAULT_PROFILE } from './strengthSettings/gymProfile';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';
import { prescribe } from './strengthModel/prescribe';
import { setLoad } from './strengthModel/setEstimate';

const press = exerciseById('leg-press')!;

describe('learning the weights of a machine', () => {
  it('within the used range only weights that really existed', () => {
    const list = learnedStack([30, 36, 42], 5)!;
    expect(list).toContain(36);
    expect(list.filter((w) => w >= 30 && w <= 42)).toEqual([30, 36, 42]);
  });

  it('outside the range the step that occurred twice', () => {
    const list = learnedStack([30, 36, 42], 5)!;
    expect(list).toContain(48);
    expect(list).toContain(24);
    expect(list).not.toContain(45);
  });

  it('a gap that occurs only once is not a step', () => {
    const list = learnedStack([30, 34, 40], 5)!;
    expect(list).toContain(45);
    expect(list).not.toContain(44);
    expect(list).not.toContain(38);
  });

  it('a gap under half of the profile step is not a step', () => {
    const list = learnedStack([30, 31, 32], 5)!;
    expect(list).toContain(37);
    expect(list).not.toContain(33);
  });

  it('with one weight the step of the profile', () => {
    expect(learnedStack([40], 5)).toContain(45);
    expect(learnedStack([40], 5)).toContain(35);
  });

  it('a large gap is filled, so that 70 exists between 40 and 80', () => {
    const list = learnedStack([40, 80], 5)!;
    expect(list).toContain(70);
    expect(list.filter((w) => w >= 40 && w <= 80)).toEqual([40, 45, 50, 55, 60, 65, 70, 75, 80]);
  });

  it('a large gap is filled with the learned step', () => {
    const list = learnedStack([20, 24, 28, 60], 5)!;
    expect(list.filter((w) => w >= 28 && w <= 60)).toEqual([28, 32, 36, 40, 44, 48, 52, 56, 60]);
  });

  it('converted pounds are not a weight and not a step', () => {
    expect(looksLikePounds(40.82)).toBe(true);
    expect(looksLikePounds(45.36)).toBe(true);
    expect(looksLikePounds(42.5)).toBe(false);
    expect(looksLikePounds(40)).toBe(false);
    const list = learnedStack([30, 35, 40.82, 45.36], 5)!;
    expect(list).not.toContain(40.82);
    expect(list).not.toContain(45.36);
    expect(list).toContain(40);
    expect(learnedStack([40.82, 45.36], 5)).toBeUndefined();
  });

  it('the range above it runs up to the ceiling of 400 kg', () => {
    const list = learnedStack([30, 35], 5)!;
    expect(list.at(-1)).toBe(400);
    expect(list).toContain(250);
  });

  it('a weight with more than one decimal does not count and no proposal has more than one', () => {
    const list = learnedStack([30, 36.25, 42], 2.5)!;
    expect(list).not.toContain(36.25);
    expect(list.every((w) => Math.abs(w * 10 - Math.round(w * 10)) < 1e-6)).toBe(true);
    const fine = learnedStack([20, 22.5], 1.25)!;
    expect(fine.every((w) => Math.abs(w * 10 - Math.round(w * 10)) < 1e-6)).toBe(true);
  });

  it('nothing used: nothing learned', () => {
    expect(learnedStack([], 5)).toBeUndefined();
    expect(learnedStack([0, -3], 5)).toBeUndefined();
  });

  it('usedWeights skips sets without weight', () => {
    expect(usedWeights([{ weightKg: 40 }, {}, { weightKg: 0 }])).toEqual([40]);
  });

  it('a machine rounds to the learned weight, a barbell does not', () => {
    const learned = candidatesFor(press, DEFAULT_PROFILE, { bodyKg: 82, usedKg: [30, 36, 42] })!;
    expect(learned[nearestIndex(learned, 38)].externalKg).toBe(36);
    const plain = candidatesFor(press, DEFAULT_PROFILE, { bodyKg: 82 })!;
    expect(plain[nearestIndex(plain, 38)].externalKg).toBe(40);
    const squat = exerciseById('back-squat')!;
    const bar = candidatesFor(squat, DEFAULT_PROFILE, { bodyKg: 82, usedKg: [87.3, 93.1] })!;
    expect(bar.some((c) => c.externalKg === 87.3)).toBe(false);
  });
});

describe('proposal with a learned machine', () => {
  const sets = (kg: number) => [8, 8, 7].map((reps) => ({ reps, weightKg: kg, rir: 2 }));
  const sessions = [
    { date: '2026-09-01', sets: sets(30) },
    { date: '2026-09-08', sets: sets(36) },
    { date: '2026-09-15', sets: sets(36) },
  ];
  const run = (stackWeights: 'learned' | 'used_only' | 'profile', list = sessions) =>
    prescribe({ exercise: press, sessions: list, date: '2026-09-22', bodyKg: 82, settings: resolveStrengthSettings({ stackWeights }), plan: { low: 6, high: 8, rir: 2 } });

  it('with learning every proposed weight is one that occurred on the machine or one step outside it', () => {
    const rx = run('learned')!;
    const allowed = new Set(learnedStack([30, 36], 5));
    for (const set of rx.sets) expect(allowed.has(set.weightKg)).toBe(true);
  });

  it('without learning it stays with steps of 5', () => {
    const rx = run('profile')!;
    for (const set of rx.sets) expect(set.weightKg % 5).toBe(0);
  });
});

describe('Alleen wat je gebruikte', () => {
  const sets = (kg: number, reps = 8, rir = 2) => [reps, reps, reps].map((r) => ({ reps: r, weightKg: kg, rir }));
  const run = (list: { date: string; sets: ReturnType<typeof sets> }[], date = '2026-09-22') =>
    prescribe({ exercise: press, sessions: list, date, bodyKg: 82, settings: resolveStrengthSettings({ stackWeights: 'used_only' }), plan: { low: 6, high: 8, rir: 2 } })!;

  it('the candidates are exactly the used weights, without filling gaps', () => {
    const c = candidatesFor(press, resolveStrengthSettings(undefined).profile, { bodyKg: 82, usedKg: [30, 45, 30], stackWeights: 'used_only' })!;
    expect(c.map((x) => x.externalKg)).toEqual([30, 45]);
  });
  it('without used weights the candidates fall back to the steps of the profile', () => {
    const c = candidatesFor(press, resolveStrengthSettings(undefined).profile, { bodyKg: 82, usedKg: [], stackWeights: 'used_only' })!;
    expect(c[0].externalKg).toBe(5);
    expect(c[1].externalKg).toBe(10);
  });
  it('never proposes a weight you have not used yet', () => {
    const rx = run([
      { date: '2026-09-01', sets: sets(30) },
      { date: '2026-09-08', sets: sets(40) },
      { date: '2026-09-15', sets: sets(40, 8, 3) },
    ]);
    for (const set of rx.sets) expect([30, 40]).toContain(set.weightKg);
  });
  it('if your strength asks heavier than your heaviest, the weight stays and the sentence says what you can do', () => {
    const rx = run([
      { date: '2026-09-01', sets: sets(30) },
      { date: '2026-09-08', sets: sets(30, 8, 3) },
    ]);
    expect(rx.sets[0].weightKg).toBe(30);
    expect(rx.kind).toBe('used_top');
    expect(rx.widened).toBe(false);
    expect(rx.sets[0].repsHigh).toBe(8);
  });
  it('if you reach the top with enough in reserve, you are ready for heavier', () => {
    const rx = run([
      { date: '2026-09-01', sets: sets(30) },
      { date: '2026-09-08', sets: sets(30, 8, 2) },
    ]);
    expect(rx.kind).toBe('used_top');
    expect(rx.reason).toContain('klaar voor zwaarder');
    expect(rx.reason).toContain('volgende gewicht');
  });
  it('lighter than your lightest used weight it does not make up', () => {
    const rx = run([
      { date: '2026-09-01', sets: sets(30, 3, 2) },
      { date: '2026-09-08', sets: sets(30, 3, 2) },
    ]);
    expect(rx.sets[0].weightKg).toBe(30);
    expect(rx.kind).toBe('used_bottom');
    expect(rx.reason).toContain('lichtste gewicht');
  });
});

describe('the bar of an exercise', () => {
  it('is the heaviest one that makes the weight, else the heaviest that is not heavier', () => {
    const gym = { ...DEFAULT_PROFILE, barsKg: [25, 20, 15], platesKg: [5, 10, 20] };
    expect(barFor(gym, 60)).toBe(20);
    expect(barFor(gym, 65)).toBe(25);
    expect(barFor(gym, 61)).toBe(25);
    expect(barFor(gym, 20)).toBe(20);
    // Never a much lighter bar, also when only that one makes 57.5.
    expect(barFor({ ...gym, barsKg: [20, 7.5] }, 57.5)).toBe(20);
  });
});

describe('dumbbells as a total of two', () => {
  const bench = exerciseById('dumbbell-bench-press')!;
  const goblet = exerciseById('goblet-squat')!;
  const rack = { ...DEFAULT_PROFILE, dumbbells: { startKg: 2, stepKg: 2, upToKg: 40, thenStepKg: 2, maxKg: 40 } };
  it('automatic: only a weight above the heaviest dumbbell is a total', () => {
    expect(dumbbellsAsTotal(bench, 'auto', rack, [56, 60])).toBe(true);
    expect(dumbbellsAsTotal(bench, 'auto', rack, [24, 28, 30])).toBe(false);
    // A loose 60 beside the series explains a set of 60, not the totals under it.
    const loose = { ...rack, dumbbells: { ...rack.dumbbells, extraKg: [60] } };
    expect(dumbbellsAsTotal(bench, 'auto', loose, [56])).toBe(true);
    expect(dumbbellsAsTotal(bench, 'auto', loose, [60])).toBe(false);
    expect(dumbbellsAsTotal(bench, 'auto', rack, [])).toBe(false);
    // More than twice the heaviest dumbbell cannot be a total either.
    expect(dumbbellsAsTotal(bench, 'auto', rack, [90])).toBe(false);
  });
  it('automatic: a weight the rack just does not know stays per dumbbell', () => {
    // The default rack goes in steps of 2.5 kg above 10 kg; 12 and 16 kg per dumbbell do exist in a gym.
    expect(dumbbellsAsTotal(bench, 'auto', DEFAULT_PROFILE, [12, 16])).toBe(false);
  });
  it('the edges of the rule', () => {
    const lateral = exerciseById('lateral-raise')!;
    // max + 0.1 is still per dumbbell, max + 0.2 a total.
    expect(dumbbellsAsTotal(bench, 'auto', rack, [40.1])).toBe(false);
    expect(dumbbellsAsTotal(bench, 'auto', rack, [40.2])).toBe(true);
    expect(dumbbellsAsTotal(bench, 'auto', rack, [80.1])).toBe(true);
    expect(dumbbellsAsTotal(bench, 'auto', rack, [80.2])).toBe(false);
    // Your own choice always wins, and an exercise with one dumbbell never is a total.
    expect(dumbbellsAsTotal(lateral, 'each', rack, [60])).toBe(false);
    expect(dumbbellsAsTotal(lateral, 'total', rack, [12])).toBe(true);
    expect(dumbbellsAsTotal(goblet, 'total', rack, [12])).toBe(false);
  });
  it('the possible weights are the sums of two equal dumbbells, in steps of twice the step', () => {
    const c = candidatesFor(bench, profileFor(rack, true), { bodyKg: 80, lastExternalKg: 56 })!;
    expect(c.slice(0, 3).map((x) => x.externalKg)).toEqual([4, 8, 12]);
    expect(c.some((x) => x.externalKg === 56)).toBe(true);
    expect(c.some((x) => x.externalKg === 58)).toBe(false);
    expect(Math.max(...c.map((x) => x.externalKg))).toBe(80);
  });
  it('the choices Per dumbbell and Totaal van twee go before the logbook', () => {
    expect(dumbbellsAsTotal(bench, 'each', rack, [56])).toBe(false);
    expect(dumbbellsAsTotal(bench, 'total', rack, [20])).toBe(true);
  });
  it('an exercise with one dumbbell or without dumbbells is never doubled', () => {
    expect(dumbbellsAsTotal(goblet, 'total', rack, [56])).toBe(false);
    expect(dumbbellsAsTotal(goblet, 'auto', rack, [56])).toBe(false);
    expect(dumbbellsAsTotal(exerciseById('back-squat'), 'total', rack, [100])).toBe(false);
  });
});

describe('two dumbbells with bodyweight in the load', () => {
  const split = exerciseById('split-squat')!;
  const goblet = exerciseById('goblet-squat')!;
  const bench = exerciseById('dumbbell-bench-press')!;
  const rack = { ...DEFAULT_PROFILE, dumbbells: { startKg: 2, stepKg: 2, upToKg: 40, thenStepKg: 2, maxKg: 40 } };
  const f = split.bodyweightFraction!;

  it('per dumbbell counts two dumbbells, as a total the logged weight itself counts', () => {
    expect(loadFromExternal(split, 16, 80, false)).toBe(f * 80 + 32);
    expect(loadFromExternal(split, 32, 80, true)).toBe(f * 80 + 32);
  });
  it('2 x 16 kg per dumbbell and 32 kg as a total give the same load', () => {
    const per = setLoad({ reps: 8, weightKg: 16, kind: 'work' }, { exercise: split, bodyKg: 80 });
    const total = setLoad({ reps: 8, weightKg: 32, kind: 'work' }, { exercise: split, bodyKg: 80, dumbbellTotal: true });
    expect(per).toBe(total);
    expect(per).toBe(f * 80 + 32);
  });
  it('externalFromLoad is the inverse', () => {
    const load = loadFromExternal(split, 16, 80, false)!;
    expect(externalFromLoad(split, load, 80, -1, false)).toBeCloseTo(16, 9);
    const loadT = loadFromExternal(split, 32, 80, true)!;
    expect(externalFromLoad(split, loadT, 80, -1, true)).toBeCloseTo(32, 9);
  });
  it('the steps per hand fit: a step of 2 kg per dumbbell is 4 kg in the load', () => {
    const c = candidatesFor(split, rack, { bodyKg: 80, lastExternalKg: 16 })!;
    const i = c.findIndex((x) => x.externalKg === 16);
    expect(c[i + 1].externalKg - c[i].externalKg).toBe(2);
    expect(c[i + 1].loadKg - c[i].loadKg).toBe(4);
    const t = candidatesFor(split, profileFor(rack, true), { bodyKg: 80, lastExternalKg: 32, dumbbellTotal: true })!;
    const j = t.findIndex((x) => x.externalKg === 32);
    expect(t[j].loadKg).toBe(c[i].loadKg);
    expect(t[j + 1].loadKg - t[j].loadKg).toBe(4);
  });
  it('a proposal per hand and the same as a total give the same load', () => {
    const sets = [{ reps: 12, weightKg: 16, rir: 1 }, { reps: 12, weightKg: 16, rir: 1 }];
    const each = prescribe({ exercise: split, sessions: [{ date: '2026-09-01', sets }], date: '2026-09-08', bodyKg: 80, settings: { ...resolveStrengthSettings({ dumbbellLog: 'each' }), profile: rack } })!;
    const total = prescribe({ exercise: split, sessions: [{ date: '2026-09-01', sets: sets.map((s) => ({ ...s, weightKg: 32 })) }], date: '2026-09-08', bodyKg: 80, settings: { ...resolveStrengthSettings({ dumbbellLog: 'total' }), profile: rack } })!;
    expect(each.dumbbellTotal).toBeUndefined();
    expect(total.dumbbellTotal).toBe(true);
    expect(total.sets[0].weightKg).toBe(2 * each.sets[0].weightKg);
    expect(total.stepKg).toBe(2 * each.stepKg);
  });
  it('an exercise with one dumbbell and an exercise without bodyweight do not change', () => {
    expect(loadFromExternal(goblet, 20, 80, false)).toBe(20);
    expect(loadFromExternal(goblet, 20, 80, true)).toBe(20);
    expect(loadFromExternal(bench, 20, 80, false)).toBe(20);
    expect(loadFromExternal(bench, 40, 80, true)).toBe(40);
    expect(externalFromLoad(bench, 20, 80)).toBe(20);
  });
});
