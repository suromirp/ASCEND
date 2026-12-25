import { describe, expect, it } from 'vitest';
import { checkModelKey, strengthModelKey } from './strengthModelKey';
import { compareMoments } from './strengthChoices';
import { DEFAULT_CHECK_FROM, normalizeStrengthSettings, resolveStrengthSettings, strengthModelOn } from './strengthSettings';
import { DEFAULT_PROFILE } from './gymProfile';
import { parseWeightList } from './weightLists';
import { withExerciseValue, withProfile } from './strengthSettingsChange';

describe('the default values', () => {
  it('without settings the advice applies', () => {
    const r = resolveStrengthSettings(undefined);
    expect(r).toMatchObject({ enabled: true, progression: 'weight_first', workSets: 'descending', warmup: 'smart', widenRange: true, estimateUpTo: 20 });
    expect(r.profile.barsKg).toEqual([20, 15]);
    expect(r.profile.platesKg).toEqual([1.25, 2.5, 5, 10, 15, 20, 25]);
    expect(r.profile.dumbbells).toMatchObject({ startKg: 2, stepKg: 2, upToKg: 10, thenStepKg: 2.5 });
    expect(r.profile.stackStepKg).toBe(5);
    expect(strengthModelOn(undefined)).toBe(true);
    expect(strengthModelOn({ enabled: false })).toBe(false);
  });
  it('an own choice wins, the rest stays the advice', () => {
    const r = resolveStrengthSettings({ progression: 'reps_first', warmup: 'off' });
    expect(r.progression).toBe('reps_first');
    expect(r.warmup).toBe('off');
    expect(r.workSets).toBe('descending');
  });
});

describe('junk is refused', () => {
  it('no record is nothing', () => {
    for (const bad of [null, 'tekst', 5, [], undefined]) expect(normalizeStrengthSettings(bad)).toBeUndefined();
  });
  it('keeps only valid values', () => {
    const clean = normalizeStrengthSettings({
      enabled: 'ja', progression: 'snel', workSets: 'equal', warmup: 42, widenRange: false, estimateUpTo: 13, activeProfileId: 7, onzin: 1,
    });
    expect(clean).toEqual({ workSets: 'equal', widenRange: false });
  });
  it('fatigue per set: learning is the advice, junk falls back', () => {
    expect(resolveStrengthSettings(undefined).fatigue).toBe('learned');
    expect(resolveStrengthSettings({ fatigue: 'fixed' }).fatigue).toBe('fixed');
    expect(normalizeStrengthSettings({ fatigue: 'fixed' })).toEqual({ fatigue: 'fixed' });
    expect(normalizeStrengthSettings({ fatigue: 'veel' })).toEqual({});
    expect(checkModelKey({ fatigue: 'fixed' })).not.toBe(checkModelKey({}));
  });
  it('a profile with junk falls back to the default per part', () => {
    const clean = normalizeStrengthSettings({
      profiles: [{ id: 'a', name: '  ', barsKg: ['x', -5, 20, 20, 500], platesKg: 'veel', dumbbells: { startKg: 'nee', stepKg: -1, upToKg: 5, thenStepKg: 2.5, maxKg: 9999 }, stackStepKg: 0, exerciseStepKg: { a: 2.5, b: 'x', c: -1 } }, { id: '' }, 'tekst'],
    })!;
    expect(clean.profiles).toHaveLength(1);
    const p = clean.profiles![0];
    expect(p.name).toBe(DEFAULT_PROFILE.name);
    expect(p.barsKg).toEqual([20]);
    expect(p.platesKg).toEqual(DEFAULT_PROFILE.platesKg);
    expect(p.dumbbells).toEqual({ startKg: 2, stepKg: 2, upToKg: 5, thenStepKg: 2.5, maxKg: 50 });
    expect(p.stackStepKg).toBe(5);
    expect(p.exerciseStepKg).toEqual({ a: 2.5 });
  });
  it('two profiles with the same id become one, and the number is limited', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}` }));
    expect(normalizeStrengthSettings({ profiles: [{ id: 'x' }, { id: 'x' }] })!.profiles).toHaveLength(1);
    expect(normalizeStrengthSettings({ profiles: many })!.profiles).toHaveLength(30);
  });
  it('is stable: what is already clean does not change', () => {
    const once = normalizeStrengthSettings({ enabled: false, estimateUpTo: 15, profiles: [DEFAULT_PROFILE], activeProfileId: DEFAULT_PROFILE.id })!;
    expect(normalizeStrengthSettings(once)).toEqual(once);
  });
  it('damaged settings read as the advice', () => {
    expect(resolveStrengthSettings({ warmup: 'gek' } as never).warmup).toBe('smart');
    expect(resolveStrengthSettings({ activeProfileId: 'bestaat-niet' }).profile).toEqual(DEFAULT_PROFILE);
  });
});

describe('changing the profile', () => {
  it('turns the default profile into a saved profile with only the change', () => {
    const next = withProfile(undefined, { barsKg: [20] });
    const r = resolveStrengthSettings(next);
    expect(r.profile.barsKg).toEqual([20]);
    expect(r.profile.platesKg).toEqual(DEFAULT_PROFILE.platesKg);
    expect(next.profiles).toHaveLength(1);
  });
  it('keeps other settings and other profiles', () => {
    const base = { warmup: 'off' as const, profiles: [{ ...DEFAULT_PROFILE, id: 'thuis', name: 'Thuis' }, { ...DEFAULT_PROFILE, id: 'werk' }], activeProfileId: 'thuis' };
    const next = withProfile(base, { stackStepKg: 2.5 });
    expect(next.warmup).toBe('off');
    expect(next.profiles!.map((p) => p.id)).toEqual(['thuis', 'werk']);
    expect(resolveStrengthSettings(next).profile.stackStepKg).toBe(2.5);
  });
});

describe('typing a list of weights', () => {
  it('reads a comma as decimal and a space or semicolon as separator', () => {
    expect(parseWeightList('1,25 2,5; 5')).toEqual([1.25, 2.5, 5]);
    expect(parseWeightList('20  15')).toEqual([20, 15]);
  });
  it('skips nonsense and zero', () => {
    expect(parseWeightList('x 0 -3 10')).toEqual([10]);
    expect(parseWeightList('')).toEqual([]);
  });
});

describe('the workout screen', () => {
  it('default: rest timer automatic, sound and vibration, screen on, no own times or notes', () => {
    const r = resolveStrengthSettings(undefined);
    expect(r).toMatchObject({ restAuto: true, restAlert: 'sound_vibrate', keepScreenOn: true, restSeconds: {}, exerciseNotes: {} });
  });
  it('keeps only valid rest times and notes', () => {
    const clean = normalizeStrengthSettings({
      restAuto: false,
      restAlert: 'toeter',
      keepScreenOn: 'ja',
      restSeconds: { 'back-squat': 240, 'bench-press': 5, x: 'lang', ['y'.repeat(80)]: 90 },
      exerciseNotes: { 'leg-press': '  stoel op 4  ', 'barbell-row': '', z: 3 },
    })!;
    expect(clean.restAuto).toBe(false);
    expect(clean.restAlert).toBeUndefined();
    expect(clean.keepScreenOn).toBeUndefined();
    expect(clean.restSeconds).toEqual({ 'back-squat': 240 });
    expect(clean.exerciseNotes).toEqual({ 'leg-press': 'stoel op 4' });
  });
  it('show plates is off by default and falls back with junk', () => {
    expect(resolveStrengthSettings(undefined)).toMatchObject({ showPlates: false });
    expect(resolveStrengthSettings({ showPlates: true })).toMatchObject({ showPlates: true });
    expect(resolveStrengthSettings({ showPlates: false })).toMatchObject({ showPlates: false });
    const clean = normalizeStrengthSettings({ carryWeights: 'nee', showPlates: 0 })!;
    expect(clean.carryWeights).toBeUndefined();
    expect(clean.showPlates).toBeUndefined();
    // Without the field the advice, an old off stays off, rubbish falls away.
    expect(resolveStrengthSettings(undefined)).toMatchObject({ quickRir: true, quickRirMode: 'twijfel' });
    expect(resolveStrengthSettings({ quickRir: false })).toMatchObject({ quickRir: false, quickRirMode: 'uit' });
    expect(resolveStrengthSettings({ quickRirMode: 'vaker' })).toMatchObject({ quickRir: true, quickRirMode: 'vaker' });
    expect(normalizeStrengthSettings({ quickRirMode: 'soms' } as never)?.quickRirMode).toBeUndefined();
    expect(resolveStrengthSettings(undefined).showOneRm).toBe(true);
    expect(resolveStrengthSettings({ showOneRm: false }).showOneRm).toBe(false);
    expect(normalizeStrengthSettings({ showOneRm: 'nee' })!.showOneRm).toBeUndefined();
  });
  it('carrying changes over: equal sets as advice, the old carry-over off becomes Uit, junk falls back', () => {
    expect(resolveStrengthSettings(undefined).carryMode).toBe('equal');
    expect(resolveStrengthSettings({ carryMode: 'shift' }).carryMode).toBe('shift');
    expect(resolveStrengthSettings({ carryWeights: false }).carryMode).toBe('off');
    expect(resolveStrengthSettings({ carryWeights: true }).carryMode).toBe('equal');
    expect(resolveStrengthSettings({ carryWeights: false, carryMode: 'equal' }).carryMode).toBe('equal');
    expect(normalizeStrengthSettings({ carryMode: 'nee' })!.carryMode).toBeUndefined();
    expect(checkModelKey({ carryMode: 'off' })).toBe(checkModelKey({}));
    expect(strengthModelKey({ carryMode: 'off' })).toBe(strengthModelKey({}));
    // "Hoeveel over?" and the line with plates touch only the screen.
    expect(strengthModelKey({ quickRir: false, quickRirMode: 'vaker', showPlates: true })).toBe(strengthModelKey({}));
    // The choice for the calibration set touches only the screen.
    expect(strengthModelKey({ calibration: false, calibrationMode: 'automatisch' })).toBe(strengthModelKey({}));
  });
  it('the choice between 1RM and working weight and the MacroFactor 1RM: advice 1RM and on, junk is dropped', () => {
    expect(resolveStrengthSettings(undefined)).toMatchObject({ oneRmView: 'one_rm', showMacroFactorOneRm: true });
    expect(resolveStrengthSettings({ oneRmView: 'work_weight', showMacroFactorOneRm: false })).toMatchObject({ oneRmView: 'work_weight', showMacroFactorOneRm: false });
    const clean = normalizeStrengthSettings({ oneRmView: 'beide', showMacroFactorOneRm: 'ja' })!;
    expect(clean.oneRmView).toBeUndefined();
    expect(clean.showMacroFactorOneRm).toBeUndefined();
    expect(normalizeStrengthSettings({ oneRmView: 'work_weight' })!.oneRmView).toBe('work_weight');
  });
  it('compare with, order and extra lines: advice 4 and 8 weeks, most trained and on; junk is dropped', () => {
    expect(resolveStrengthSettings(undefined)).toMatchObject({ compareWeeks: '4_8', listSort: 'most', showExtras: true });
    expect(resolveStrengthSettings({ compareWeeks: '12_26', listSort: 'name', showExtras: false })).toMatchObject({ compareWeeks: '12_26', listSort: 'name', showExtras: false });
    const clean = normalizeStrengthSettings({ compareWeeks: '3_5', listSort: 'willekeurig', showExtras: 'ja' })!;
    expect(clean.compareWeeks).toBeUndefined();
    expect(clean.listSort).toBeUndefined();
    expect(clean.showExtras).toBeUndefined();
    expect(compareMoments('4_8')).toEqual([4, 8]);
    expect(compareMoments('12_26')).toEqual([12, 26]);
  });
  it('the nine rest sounds stay, an old choice reads as the new one and unknown ones are dropped', () => {
    for (const k of ['pickaxe', 'vikinghorn', 'templebell', 'lyre']) expect(normalizeStrengthSettings({ restSound: k })!.restSound).toBe(k);
    expect(normalizeStrengthSettings({ restSound: 'gong' })!.restSound).toBe('templebell');
    for (const k of ['boxing', 'cowbell']) expect(normalizeStrengthSettings({ restSound: k })!.restSound).toBe('clearbell');
    for (const k of ['chime', 'bell', 'whistle', 'beep']) expect(normalizeStrengthSettings({ restSound: k })!.restSound).toBe('clearbell');
    expect(normalizeStrengthSettings({ restSound: 'trompet' })!.restSound).toBeUndefined();
    expect(resolveStrengthSettings({ restSound: 'gong' } as never).restSound).toBe('templebell');
    expect(resolveStrengthSettings(undefined).restSound).toBe('clearbell');
  });
  it('volume, early warning and sound at the next exercise: advice as default, junk is dropped', () => {
    const d = resolveStrengthSettings(undefined);
    expect([d.restVolume, d.restPreTick, d.restNextExercise]).toEqual(['normal', false, true]);
    const s = resolveStrengthSettings({ restVolume: 'clear', restPreTick: true, restNextExercise: false });
    expect([s.restVolume, s.restPreTick, s.restNextExercise]).toEqual(['clear', true, false]);
    const junk = normalizeStrengthSettings({ restVolume: 'luid', restPreTick: 'ja', restNextExercise: 1 } as never) ?? {};
    expect(junk).not.toHaveProperty('restVolume');
    expect(junk).not.toHaveProperty('restPreTick');
    expect(junk).not.toHaveProperty('restNextExercise');
  });
  it('setting a value per exercise and clearing it again', () => {
    const on = withExerciseValue({ warmup: 'off' }, 'exerciseNotes', 'leg-press', 'stoel op 4');
    expect(on).toEqual({ warmup: 'off', exerciseNotes: { 'leg-press': 'stoel op 4' } });
    const off = withExerciseValue(on, 'exerciseNotes', 'leg-press', undefined);
    expect(off).toEqual({ warmup: 'off' });
    expect(withExerciseValue(undefined, 'restSeconds', 'back-squat', 210)).toEqual({ restSeconds: { 'back-squat': 210 } });
  });
});

describe('keys and learning machines', () => {
  it('the advice: learning on, block off, start date of the silent measuring', () => {
    const r = resolveStrengthSettings(undefined);
    expect(r.learnStacks).toBe(true);
    expect(r.learnStands).toBe(true);
    expect(r.showComparison).toBe(false);
    expect(r.checkFrom).toBe(DEFAULT_CHECK_FROM);
  });
  it('own choices stay and junk is dropped', () => {
    const r = resolveStrengthSettings({ learnStacks: false, showComparison: true, checkFrom: '2026-11-01' });
    expect([r.learnStacks, r.showComparison, r.checkFrom]).toEqual([false, true, '2026-11-01']);
    expect(normalizeStrengthSettings({ checkFrom: 'gisteren', learnStacks: 'ja' })).toEqual({});
  });
  it('the old switch becomes a choice: off is the steps of the profile, on or gone is the advice', () => {
    expect(resolveStrengthSettings({ learnStacks: false }).stackWeights).toBe('profile');
    expect(resolveStrengthSettings({ learnStacks: true }).stackWeights).toBe('learned');
    expect(resolveStrengthSettings(undefined).stackWeights).toBe('learned');
    expect(normalizeStrengthSettings({ learnStacks: false })).toEqual({ stackWeights: 'profile' });
    expect(resolveStrengthSettings({ learnStacks: false, stackWeights: 'used_only' }).stackWeights).toBe('used_only');
    expect(resolveStrengthSettings({ stackWeights: 'used_only' }).learnStacks).toBe(true);
  });
  it('starting lighter after a break and dumbbells in your log: advice and junk', () => {
    const r = resolveStrengthSettings(undefined);
    expect([r.lighterAfterBreak, r.dumbbellLog]).toEqual([true, 'auto']);
    const own = resolveStrengthSettings({ lighterAfterBreak: false, dumbbellLog: 'total' });
    expect([own.lighterAfterBreak, own.dumbbellLog]).toEqual([false, 'total']);
    expect(normalizeStrengthSettings({ dumbbellLog: 'beide', stackWeights: 'veel', lighterAfterBreak: 'ja' })).toEqual({});
  });
});

describe('adjusting and RIR beforehand', () => {
  it('the advice is adjusting on and the goal as hint', () => {
    const r = resolveStrengthSettings(undefined);
    expect(r.adjustLive).toBe(true);
    expect(r.rirPrefill).toBe('hint');
  });
  it('an own choice stays, junk is refused', () => {
    const r = resolveStrengthSettings({ adjustLive: false, rirPrefill: 'target' });
    expect(r.adjustLive).toBe(false);
    expect(r.rirPrefill).toBe('target');
    expect(normalizeStrengthSettings({ adjustLive: 'nee', rirPrefill: 'altijd' })).toEqual({});
  });
});

describe('Standen onthouden (learnStands)', () => {
  it('is on by default, follows the choice, and junk is dropped', () => {
    expect(resolveStrengthSettings(undefined).learnStands).toBe(true);
    expect(resolveStrengthSettings({ learnStands: false }).learnStands).toBe(false);
    expect(normalizeStrengthSettings({ learnStands: false })).toEqual({ learnStands: false });
    expect(normalizeStrengthSettings({ learnStands: 'nee' as unknown as boolean })).toEqual({});
  });
  it('belongs to what the control model determines', () => {
    expect(checkModelKey({ learnStands: false })).not.toBe(checkModelKey({ learnStands: true }));
  });
});
