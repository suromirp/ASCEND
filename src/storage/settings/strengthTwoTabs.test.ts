// Two tabs, or a screen and the end of a block, that both write the strength model. Each screen builds a whole model
// from what it showed; what the other one stored in the meantime stays.

import { beforeEach, describe, expect, it } from 'vitest';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { withBudgetChange, withExerciseValue, withLevelAsked, withLevelEntry, withProfile } from '../../engine/forge/program/strengthSettings/strengthSettingsChange';
import { withActiveProfile, withNewProfile } from '../../engine/forge/exercises/machineWeights';
import { SettingsRepo, wipeAllData } from '../core/database';
import { exerciseById } from '../../data/exercises';
import { rememberMachineWeight } from '../forge/learnedWeights';

const stored = async () => (await SettingsRepo.get()).strengthModel;
const line = { level: 'gevorderd', from: '2026-12-01', source: 'zelf' } as const;
const second = { level: 'ervaren', from: '2026-12-02', source: 'zelf' } as const;

/** Both tabs showed `shown`; the first one writes, and then the second. */
async function twoTabs(shown: StrengthSettings | undefined, first: (m: StrengthSettings | undefined) => StrengthSettings, other: (m: StrengthSettings | undefined) => StrengthSettings) {
  if (shown) await SettingsRepo.set({ strengthModel: shown });
  await SettingsRepo.set({ strengthModel: first(shown) }, { strengthBase: shown });
  await SettingsRepo.set({ strengthModel: other(shown) }, { strengthBase: shown });
  return (await stored())!;
}

describe('the strength model from two tabs', () => {
  beforeEach(async () => { await wipeAllData(); });

  it('a level line stays when the other tab closes a notice', async () => {
    const after = await twoTabs({ enabled: true }, (m) => withLevelEntry(m, line), (m) => ({ ...m, leftNoticeSeen: true }));
    expect(after).toEqual({ enabled: true, levelHistory: [line], leftNoticeSeen: true });
  });

  it('a level line from both tabs: both stay', async () => {
    const after = await twoTabs({ levelHistory: [{ ...line, level: 'beginner' }] }, (m) => withLevelEntry(m, line), (m) => withLevelEntry(m, second));
    expect(after.levelHistory).toEqual([{ ...line, level: 'beginner' }, line, second]);
  });

  it('the same level line from both tabs is stored once', async () => {
    const after = await twoTabs({ enabled: true }, (m) => withLevelEntry(m, line), (m) => withLevelEntry(m, line));
    expect(after.levelHistory).toEqual([line]);
  });

  it('switching to a gym that the other tab removed keeps a gym that exists', async () => {
    const both = withNewProfile(withNewProfile(undefined, 'Een'), 'Twee');
    const [one, two] = both!.profiles!;
    const shown = withActiveProfile(both, one.id);
    const after = await twoTabs(shown, (m) => ({ ...m, profiles: m!.profiles!.filter((p) => p.id !== two.id) }), (m) => withActiveProfile(m, two.id));
    expect(after.activeProfileId).toBe(one.id);
    // And the other way round: removed here, chosen in the other tab.
    await wipeAllData();
    const removed = await twoTabs(withActiveProfile(both, two.id), (m) => withActiveProfile(m, one.id), (m) => ({ ...m, profiles: m!.profiles!.filter((p) => p.id !== one.id) }));
    expect(removed.activeProfileId).toBe(two.id);
  });

  it('the same budget change there and back is three rows', async () => {
    const to = (from: number, sets: number) => ({ date: '2026-12-01', muscle: 'quadriceps', from, to: sets, reason: 'zelf' }) as const;
    let shown: StrengthSettings | undefined;
    for (const row of [to(8, 10), to(10, 8), to(8, 10)]) {
      const next = withBudgetChange(shown, row);
      await SettingsRepo.set({ strengthModel: next }, { strengthBase: shown });
      shown = await stored();
    }
    expect(shown?.budgetChanges).toEqual([to(8, 10), to(10, 8), to(8, 10)]);
  });

  it('a note on one exercise and on another', async () => {
    const after = await twoTabs({ exerciseNotes: { a: 'stoel 3' } }, (m) => withExerciseValue(m, 'exerciseNotes', 'b', 'smalle greep'), (m) => withExerciseValue(m, 'exerciseNotes', 'c', 'stand 5'));
    expect(after.exerciseNotes).toEqual({ a: 'stoel 3', b: 'smalle greep', c: 'stand 5' });
  });

  it('removing the last note this tab knew leaves the one of the other tab', async () => {
    const after = await twoTabs({ exerciseNotes: { a: 'stoel 3' } }, (m) => withExerciseValue(m, 'exerciseNotes', 'b', 'smalle greep'), (m) => withExerciseValue(m, 'exerciseNotes', 'a', undefined));
    expect(after.exerciseNotes).toEqual({ b: 'smalle greep' });
  });

  it('bars in one tab and plates in the other, also the first time', async () => {
    const after = await twoTabs(undefined, (m) => withProfile(m, { barsKg: [15] }), (m) => withProfile(m, { platesKg: [20, 10] }));
    expect(after.profiles).toHaveLength(1);
    expect(after.profiles![0]).toMatchObject({ barsKg: [15], platesKg: [20, 10] });
  });

  it('a gym added in one tab stays when the other switches', async () => {
    const shown = withNewProfile(withProfile(undefined, { barsKg: [20] }), 'Tweede')!;
    const ids = shown.profiles!.map((p) => p.id);
    const after = await twoTabs(shown, (m) => withNewProfile(m, 'Derde')!, (m) => withActiveProfile(m, ids[1]));
    expect(after.profiles!.map((p) => p.name)).toEqual(expect.arrayContaining(['Tweede', 'Derde']));
    expect(after.profiles).toHaveLength(3);
  });

  it('turning a switch back is a change too', async () => {
    await SettingsRepo.set({ strengthModel: { restAuto: true } });
    await SettingsRepo.set({ strengthModel: { restAuto: false } }, { strengthBase: { restAuto: true } });
    expect(await stored()).toEqual({ restAuto: false });
  });

  it('blocks and step swaps are kept apart per block and per place', async () => {
    const shown: StrengthSettings = { forgePlan: { a: { lightAsked: '2026-12-01' } }, stepSwaps: { t: { s1: { from: 'x', to: 'y' } } } };
    const after = await twoTabs(
      shown,
      (m) => ({ ...m, forgePlan: { ...m!.forgePlan, a: { ...m!.forgePlan!.a, restartAsked: '2026-12-02' } }, stepSwaps: { t: { ...m!.stepSwaps!.t, s2: { from: 'p', to: 'q' } } } }),
      (m) => ({ ...m, forgePlan: { ...m!.forgePlan, a: { ...m!.forgePlan!.a, rampFull: ['2026-12-07'] }, b: {} }, stepSwaps: undefined }),
    );
    expect(after.forgePlan).toEqual({ a: { lightAsked: '2026-12-01', restartAsked: '2026-12-02', rampFull: ['2026-12-07'] }, b: {} });
    expect(after.stepSwaps).toEqual({ t: { s2: { from: 'p', to: 'q' } } });
  });

  it('a write without a base keeps the history that is stored', async () => {
    await SettingsRepo.set({ strengthModel: withLevelAsked(withLevelEntry(undefined, line), ['lift:squat:2'], '2026-12-01') });
    await SettingsRepo.set({ strengthModel: { restAuto: false } });
    expect(await stored()).toEqual({ restAuto: false, levelHistory: [line], levelAsked: { 'lift:squat:2': '2026-12-01' } });
  });

  it('a machine weight learned from the storage does not touch a level line', async () => {
    await SettingsRepo.set({ strengthModel: withLevelEntry(undefined, line) });
    const exercise = exerciseById('leg_press') ?? exerciseById('lat_pulldown');
    await Promise.all([
      rememberMachineWeight({ exercise, weightKg: 42.5, remember: true }),
      SettingsRepo.set({ strengthModel: { levelHistory: [line], leftNoticeSeen: true } }, { strengthBase: { levelHistory: [line] } }),
    ]);
    expect(await stored()).toMatchObject({ levelHistory: [line], leftNoticeSeen: true });
  });
});
