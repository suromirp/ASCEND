import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { TRAINING_PLACE_KEY, getTrainingPlace, getTrainingPlaces, onTrainingPlaceChange, peekTrainingPlaces, clearTrainingPlace, resetTrainingPlaceCache, saveTrainingPlace } from './trainingPlace';

beforeEach(async () => {
  await wipeAllData();
  resetTrainingPlaceCache();
});

describe('de keuze Waar train je? op dit toestel', () => {
  it('bewaart per geplande training, en geldt alleen voor die ene', async () => {
    expect(await saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11')).toBe(true);
    expect(await getTrainingPlace('p1')).toBe('run_treadmill');
    expect(await getTrainingPlace('p2')).toBeUndefined();
  });
  it('een toestel zonder bewaarde keuze of met een kapotte waarde: niets, dan geldt de standaard', async () => {
    expect(await getTrainingPlace('p1')).toBeUndefined();
    await MetaRepo.set(TRAINING_PLACE_KEY, 'kapot');
    expect(await getTrainingPlace('p1')).toBeUndefined();
    await MetaRepo.set(TRAINING_PLACE_KEY, { p1: { key: 7, date: 'gisteren' } });
    expect(await getTrainingPlace('p1')).toBeUndefined();
  });
  it('oude keuzes gaan weg bij een nieuwe', async () => {
    await saveTrainingPlace('oud', '2026-10-01', 'run_treadmill', '2026-10-01');
    await saveTrainingPlace('nieuw', '2026-11-12', 'run_outdoor', '2026-11-11');
    expect(await getTrainingPlace('oud')).toBeUndefined();
    expect(await getTrainingPlace('nieuw')).toBe('run_outdoor');
  });
  it('terug naar het advies: de eigen keuze gaat weg en een andere training houdt de zijne', async () => {
    await saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11');
    await saveTrainingPlace('p2', '2026-11-12', 'run_outdoor', '2026-11-11');
    expect(await clearTrainingPlace('p1')).toBe(true);
    expect(await getTrainingPlace('p1')).toBeUndefined();
    expect(await getTrainingPlace('p2')).toBe('run_outdoor');
    expect(peekTrainingPlaces()).toEqual({ p2: 'run_outdoor' });
  });
  it('mislukt het wissen, dan staat de keuze er nog en de cache zegt dat ook (I-184)', async () => {
    await saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11');
    const spy = vi.spyOn(MetaRepo, 'set').mockRejectedValueOnce(new Error('vol'));
    const pending = clearTrainingPlace('p1');
    expect(peekTrainingPlaces()).toEqual({});
    expect(await pending).toBe(false);
    spy.mockRestore();
    expect(peekTrainingPlaces()).toEqual({ p1: 'run_treadmill' });
    expect(await getTrainingPlace('p1')).toBe('run_treadmill');
  });
  it('staat niet in de export en niet in een back-up', async () => {
    await saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11');
    const backup = JSON.stringify(await buildBackupEnvelope());
    expect(backup).not.toContain(TRAINING_PLACE_KEY);
    expect(backup).not.toContain('run_treadmill');
  });
});

describe('andere schermen volgen een nieuwe keuze', () => {
  it('voor het lezen is er niets; na een tik weten ze het meteen, ook voor het schrijven klaar is', async () => {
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

describe('bewaren een voor een, en terug bij een mislukte schrijfactie (Warden)', () => {
  it('twee tikken vlak na elkaar op twee trainingen: allebei bewaard', async () => {
    await Promise.all([
      saveTrainingPlace('p1', '2026-11-12', 'run_treadmill', '2026-11-11'),
      saveTrainingPlace('p2', '2026-11-13', 'run_walk', '2026-11-11'),
    ]);
    resetTrainingPlaceCache();
    expect(await getTrainingPlaces()).toEqual({ p1: 'run_treadmill', p2: 'run_walk' });
  });
  it('mislukt het schrijven, dan valt de tik weg en geldt weer wat er op het toestel staat', async () => {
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

// I-197: opslaan tegen een mislukte terug naar het advies, in beide volgordes. Het laatste dat lukte geldt.
describe('opslaan tegen een mislukte terug naar het advies (I-197)', () => {
  // Laat alleen de n-de schrijfactie mislukken; de rest gaat echt naar IndexedDB.
  function failNth(n: number) {
    const real = MetaRepo.set.bind(MetaRepo);
    let calls = 0;
    return vi.spyOn(MetaRepo, 'set').mockImplementation((...args: Parameters<typeof MetaRepo.set>) => (++calls === n ? Promise.reject(new Error('vol')) : real(...args)));
  }
  it('wissen mislukt en meteen erna een nieuwe tik: de nieuwe tik blijft', async () => {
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
  it('een tik en meteen erna een wissen dat mislukt: de tik blijft staan', async () => {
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
