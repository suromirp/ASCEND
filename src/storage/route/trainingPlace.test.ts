import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { TRAINING_PLACE_KEY, getTrainingPlace, getTrainingPlaces, onTrainingPlaceChange, peekTrainingPlaces, clearTrainingPlace, resetTrainingPlaceCache, saveTrainingPlace } from './trainingPlace';

beforeEach(async () => {
  await wipeAllData();
  resetTrainingPlaceCache();
});

describe('the choice Waar train je? on this device', () => {
  it('keeps per planned training, and applies only to that one', async () => {
    expect(await saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11')).toBe(true);
    expect(await getTrainingPlace('p1')).toBe('run_treadmill');
    expect(await getTrainingPlace('p2')).toBeUndefined();
  });
  it('a device without a kept choice or with a broken value: nothing, then the standard applies', async () => {
    expect(await getTrainingPlace('p1')).toBeUndefined();
    await MetaRepo.set(TRAINING_PLACE_KEY, 'kapot');
    expect(await getTrainingPlace('p1')).toBeUndefined();
    await MetaRepo.set(TRAINING_PLACE_KEY, { p1: { key: 7, date: 'gisteren' } });
    expect(await getTrainingPlace('p1')).toBeUndefined();
  });
  it('old choices go away at a new one', async () => {
    await saveTrainingPlace('oud', '2026-10-01', 'run_treadmill', '2026-10-01');
    await saveTrainingPlace('nieuw', '2026-11-12', 'run_outdoor', '2026-11-11');
    expect(await getTrainingPlace('oud')).toBeUndefined();
    expect(await getTrainingPlace('nieuw')).toBe('run_outdoor');
  });
  it('back to the advice: your own choice goes away and another training keeps its own', async () => {
    await saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11');
    await saveTrainingPlace('p2', '2026-11-12', 'run_outdoor', '2026-11-11');
    expect(await clearTrainingPlace('p1')).toBe(true);
    expect(await getTrainingPlace('p1')).toBeUndefined();
    expect(await getTrainingPlace('p2')).toBe('run_outdoor');
    expect(peekTrainingPlaces()).toEqual({ p2: 'run_outdoor' });
  });
  it('if clearing fails, the choice is still there and the cache says so too', async () => {
    await saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11');
    const spy = vi.spyOn(MetaRepo, 'set').mockRejectedValueOnce(new Error('vol'));
    const pending = clearTrainingPlace('p1');
    expect(peekTrainingPlaces()).toEqual({});
    expect(await pending).toBe(false);
    spy.mockRestore();
    expect(peekTrainingPlaces()).toEqual({ p1: 'run_treadmill' });
    expect(await getTrainingPlace('p1')).toBe('run_treadmill');
  });
  it('is not in the export and not in a backup', async () => {
    await saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11');
    const backup = JSON.stringify(await buildBackupEnvelope());
    expect(backup).not.toContain(TRAINING_PLACE_KEY);
    expect(backup).not.toContain('run_treadmill');
  });
});

describe('other screens follow a new choice', () => {
  it('before reading there is nothing; after a tap they know at once, also before writing is done', async () => {
    expect(peekTrainingPlaces()).toBeUndefined();
    let heard = 0;
    const off = onTrainingPlaceChange(() => { heard += 1; });
    const pending = saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11');
    expect(peekTrainingPlaces()).toEqual({ p1: 'run_treadmill' });
    await pending;
    off();
    expect(heard).toBeGreaterThanOrEqual(1);
    resetTrainingPlaceCache();
    expect(await getTrainingPlaces()).toEqual({ p1: 'run_treadmill' });
    expect(peekTrainingPlaces()).toEqual({ p1: 'run_treadmill' });
  });
});

describe('saves one by one, and back on a failed write', () => {
  it('two taps shortly after each other on two trainings: both kept', async () => {
    await Promise.all([
      saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11'),
      saveTrainingPlace('p2', '2026-11-13', 'run_walk', '2026-11-11'),
    ]);
    resetTrainingPlaceCache();
    expect(await getTrainingPlaces()).toEqual({ p1: 'run_treadmill', p2: 'run_walk' });
  });
  it('if writing fails, the tap drops out and what is on the device applies again', async () => {
    await saveTrainingPlace('p1', '2026-11-12', 'run_outdoor', '2026-11-11');
    const spy = vi.spyOn(MetaRepo, 'set').mockRejectedValueOnce(new Error('vol'));
    const pending = saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11');
    expect(peekTrainingPlaces()).toEqual({ p1: 'run_treadmill' });
    expect(await pending).toBe(false);
    spy.mockRestore();
    expect(peekTrainingPlaces()).toEqual({ p1: 'run_outdoor' });
    expect(await getTrainingPlace('p1')).toBe('run_outdoor');
  });
});

// Saving against a failed return to the advice, in both orders: the last success counts.
describe('saving against a failed back to the advice', () => {
  // Lets only the n-th write fail; the rest goes to IndexedDB.
  function failNth(n: number) {
    const real = MetaRepo.set.bind(MetaRepo);
    let calls = 0;
    return vi.spyOn(MetaRepo, 'set').mockImplementation((...args: Parameters<typeof MetaRepo.set>) => (++calls === n ? Promise.reject(new Error('vol')) : real(...args)));
  }
  it('clearing fails and right after it a new tap: the new tap stays', async () => {
    await saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11');
    const spy = failNth(1);
    const clear = clearTrainingPlace('p1');
    const save = saveTrainingPlace('p1', '2026-11-12', 'run_walk', '2026-11-11');
    expect(peekTrainingPlaces()).toEqual({ p1: 'run_walk' });
    expect(await clear).toBe(false);
    expect(peekTrainingPlaces()).toEqual({ p1: 'run_walk' });
    expect(await save).toBe(true);
    spy.mockRestore();
    expect(peekTrainingPlaces()).toEqual({ p1: 'run_walk' });
    resetTrainingPlaceCache();
    expect(await getTrainingPlace('p1')).toBe('run_walk');
  });
  it('a tap and right after it a clear that fails: the tap stays', async () => {
    await saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11');
    const spy = failNth(2);
    const save = saveTrainingPlace('p1', '2026-11-12', 'run_walk', '2026-11-11');
    const clear = clearTrainingPlace('p1');
    expect(peekTrainingPlaces()).toEqual({});
    expect(await save).toBe(true);
    expect(await clear).toBe(false);
    spy.mockRestore();
    expect(peekTrainingPlaces()).toEqual({ p1: 'run_walk' });
    resetTrainingPlaceCache();
    expect(await getTrainingPlace('p1')).toBe('run_walk');
  });
});
