// Two changes at once build on each other: the last one never writes back an old copy.

import { describe, it, expect, beforeEach } from 'vitest';
import { GoalEngineConfigRepo, MetaRepo, SettingsRepo, StretchCompletionRepo, wipeAllData } from './database';

describe('set functions read and write in one transaction', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('SettingsRepo.set: two changes at once both stay', async () => {
    await Promise.all([SettingsRepo.set({ restDay: 3 }), SettingsRepo.set({ introSoundEnabled: false })]);
    const s = await SettingsRepo.get();
    expect(s.restDay).toBe(3);
    expect(s.introSoundEnabled).toBe(false);
  });

  it('SettingsRepo.set returns what is there, with the default values', async () => {
    const next = await SettingsRepo.set({ restDay: 2 });
    expect(next).toEqual(await SettingsRepo.get());
    expect(next.strengthTrackedExternally).toBe(false);
  });

  it('StretchCompletionRepo.set: morning and evening at once both stay', async () => {
    await Promise.all([StretchCompletionRepo.set({ morning: '2026-11-15' }), StretchCompletionRepo.set({ evening: '2026-11-15' })]);
    expect(await StretchCompletionRepo.get()).toEqual({ morning: '2026-11-15', evening: '2026-11-15' });
  });

  it('GoalEngineConfigRepo.set: two changes at once both stay', async () => {
    const base = await GoalEngineConfigRepo.get();
    await Promise.all([
      GoalEngineConfigRepo.set({ strategy: { ...base.strategy, progressionStyle: 'conservative' } }),
      GoalEngineConfigRepo.set({ availability: { ...base.availability, allowedDays: ['mon', 'wed', 'fri'] } }),
    ]);
    const after = await GoalEngineConfigRepo.get();
    expect(after.strategy.progressionStyle).toBe('conservative');
    expect(after.availability.allowedDays).toEqual(['mon', 'wed', 'fri']);
    expect(after.updatedAt).toBeDefined();
  });

  it('MetaRepo.update reads what the previous change wrote', async () => {
    await Promise.all(Array.from({ length: 10 }, () => MetaRepo.update<number>('teller', (n) => (n ?? 0) + 1)));
    expect(await MetaRepo.get<number>('teller')).toBe(10);
  });
});
