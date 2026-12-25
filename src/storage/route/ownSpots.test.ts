// Places of your own must never be lost: not when they are read, not in a backup and not by an older backup.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingSpot } from '../../data/trainingSpots';
import { MetaRepo, wipeAllData } from '../core/database';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, restoreSnapshot } from '../integrations/backupApply';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { buildImportPreview } from '../integrations/backupPreview';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { addOwnSpots, loadOwnSpots, OWN_SPOTS_KEY, subscribeOwnSpots } from './ownSpots';

const spot = (id: string, over: Partial<TrainingSpot> = {}): TrainingSpot => ({
  id, name: `Nepberg ${id}`, place: 'Nergens', province: 'Nergens', lat: 52.1, lon: 6.1, coordType: 'start', kind: 'Heuvel', climbM: 20, example: 'Een klim.',
  uses: ['bergop'], access: 'Vrij.', tip: `Tip ${id}`, sources: [{ label: 'Bron', url: 'https://example.com' }], ...over,
});
// Every field a place can have.
const FULL: Required<TrainingSpot> = {
  id: 'vol', name: 'Nepberg vol', place: 'Nergens', province: 'Nergens', lat: 52.2, lon: 6.2, coordType: 'top', kind: 'Heuvel met trap', stairs: true, topM: 61, climbM: 24,
  example: 'Een klim en een trap.', uses: ['bergop', 'trap', 'heuvelintervallen'], terrain: 'Zand', access: 'Vrij.', station: { name: 'Nergens Centraal', km: 2.5 },
  tip: 'Loop de trap naar beneden.', caveat: 'De hoogte verschilt per bron.', sources: [{ label: 'Bron', url: 'https://example.com' }, { label: 'Tweede', url: 'https://example.com/2' }],
  sessions: [{ templateId: 'tpl_hill_intervals', how: 'Tien keer op en neer.' }, { templateId: 'tpl_long_run', how: 'Een rondje erbij.', limited: true }],
  climbs: [{ name: 'Noordkant', lengthM: 240, gainM: 24, gradePct: 10, surface: 'onverhard' }], parking: 'Aan de voet.', lighting: 'Geen.',
};
const file = (...spots: unknown[]) => JSON.stringify({ ownSpots: spots });
const ids = async () => (await loadOwnSpots()).spots.map((s) => s.id);
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

async function restore(raw: unknown, mode: 'full_restore' | 'merge' = 'full_restore') {
  const backup = normalizeBackupToCurrentModel(copy(raw));
  const snapshot = await createPreImportSnapshot();
  await applyImportPlan(backup, createImportPlan(backup, mode, defaultActionsForMode(mode), defaultPlanPolicyForMode(mode), [], snapshot.id));
  return snapshot;
}

beforeEach(async () => {
  await wipeAllData();
});

describe('reading a file with places of your own', () => {
  it('keeps every field of a place, also one that an earlier version knew', async () => {
    expect(await addOwnSpots(file({ ...FULL, region: 'elders' }, spot('a')))).toEqual({ ok: true, read: 2, damaged: 0, double: 0, skipped: 0 });
    expect(copy((await loadOwnSpots()).spots)).toEqual([FULL, copy(spot('a'))]);
    expect(await MetaRepo.get(OWN_SPOTS_KEY)).toMatchObject([{ id: 'vol', region: 'elders' }, { id: 'a' }]);
  });

  it('a second file adds, and corrects a place with the same id', async () => {
    await addOwnSpots(file(spot('a'), spot('b')));
    const heard = vi.fn();
    const stop = subscribeOwnSpots(heard);
    expect(await addOwnSpots(file(spot('b', { tip: 'Beter' }), spot('c')))).toEqual({ ok: true, read: 2, damaged: 0, double: 0, skipped: 0 });
    stop();
    expect(heard).toHaveBeenCalledTimes(1);
    expect((await ids()).sort()).toEqual(['a', 'b', 'c']);
    expect((await loadOwnSpots()).spots.find((s) => s.id === 'b')?.tip).toBe('Beter');
  });

  it('a file that is something else changes nothing', async () => {
    await addOwnSpots(file(spot('a')));
    for (const bad of ['', 'nee', 'null', '[]', '{}', '{"ownSpots":[]}', '{"ownSpots":[{"id":"x"}]}']) expect(await addOwnSpots(bad), bad).toEqual({ ok: false, reason: 'file' });
    expect(await ids()).toEqual(['a']);
  });

  it('a damaged place is counted, a damaged field only goes itself, and a link is a web address', async () => {
    const bad = { ...spot('b'), climbM: 'veel', station: { name: 'X' }, sources: [{ label: 'Kwaad', url: 'javascript:alert(1)' }] };
    expect(await addOwnSpots(file(spot('a'), bad, spot('a'), { ...spot('c'), lat: 200 }, 7))).toEqual({ ok: true, read: 2, damaged: 1, double: 0, skipped: 2 });
    const list = (await loadOwnSpots()).spots;
    expect(list?.map((s) => s.id)).toEqual(['a', 'b']);
    expect(list?.[1]).not.toHaveProperty('climbM');
    expect(list?.[1]).not.toHaveProperty('station');
    expect(list?.[1].sources).toEqual([]);
  });

  it('hundreds of places, in more than one file, all stay', async () => {
    const many = (prefix: string) => Array.from({ length: 700 }, (_, i) => spot(`${prefix}${i}`));
    await addOwnSpots(file(...many('a')));
    await addOwnSpots(file(...many('b')));
    await addOwnSpots(file(spot('c')));
    expect(await ids()).toHaveLength(1401);
    const envelope = copy(await buildBackupEnvelope());
    await wipeAllData();
    await restore(envelope);
    expect(await ids()).toHaveLength(1401);
  });

  it('a file never takes away what it leaves out or holds damaged', async () => {
    await addOwnSpots(file(spot('a', { parking: 'Bij het bos', topM: 80 })));
    const worse = { ...spot('a'), tip: 7, climbM: 25, sources: [{ label: 'Kwaad', url: 'x' }], parking: undefined };
    expect(await addOwnSpots(file(worse))).toEqual({ ok: true, read: 1, damaged: 1, double: 0, skipped: 0 });
    expect((await loadOwnSpots()).spots[0]).toMatchObject({ tip: 'Tip a', climbM: 25, parking: 'Bij het bos', topM: 80, sources: spot('a').sources });
  });

  it('an empty field is a missing field, in a file and on the phone', async () => {
    const full = copy(FULL) as unknown as Record<string, unknown>;
    const fields = Object.keys(full).filter((key) => key !== 'id');
    for (const empty of [null, '', ' ', [], {}, false, 'kapot'] as const) for (const key of fields) {
      // A word is a fine text, so only a field of another kind is damaged by it.
      if (empty === 'kapot' && typeof full[key] === 'string') continue;
      const worse = { ...full, [key]: empty };
      await wipeAllData();
      await addOwnSpots(file(full));
      await addOwnSpots(file(worse));
      expect(copy((await loadOwnSpots()).spots), `file ${key} ${JSON.stringify(empty)}`).toEqual([full]);
      const good = copy(await buildBackupEnvelope());
      await MetaRepo.set(OWN_SPOTS_KEY, [worse]);
      await restore(good, 'merge');
      expect(copy((await loadOwnSpots()).spots), `backup ${key} ${JSON.stringify(empty)}`).toEqual([full]);
    }
  });

  it('two places under one id are both kept, and nothing of the one ends up at the other', async () => {
    const x = spot('1', { tip: undefined });
    const y = spot('1', { name: 'Een andere', lat: 53, tip: 'Goed', parking: 'Daar' });
    const both = [x, y].map((s) => copy({ ...s, id: undefined }));
    const stored = async () => copy((await loadOwnSpots()).spots.map((s) => ({ ...s, id: undefined }))).sort((a, b) => a.lat - b.lat);
    // In one file.
    expect(await addOwnSpots(file(x, y))).toEqual({ ok: true, read: 2, damaged: 0, double: 0, skipped: 0 });
    expect(await stored()).toEqual(both);
    // In two files, in any order and again.
    await wipeAllData();
    for (const next of [y, x, y, y, x]) await addOwnSpots(file(next));
    expect(await stored()).toEqual(both);
    expect(new Set(await ids()).size).toBe(2);
    // On the phone and in a backup, again twice.
    await MetaRepo.set(OWN_SPOTS_KEY, [x]);
    const backup = { backupSchemaVersion: 5, createdAt: '2026-08-01T00:00:00.000Z', payload: { version: 5, settings: {}, ownSpots: [y] } };
    for (const mode of ['merge', 'full_restore'] as const) await restore(backup, mode);
    expect(await stored()).toEqual(both);
  });

  it('a place with a new name or a new point is corrected, not doubled', async () => {
    await addOwnSpots(file(spot('a', { parking: 'Daar' })));
    await addOwnSpots(file(spot('a', { name: 'Nieuwe naam' })));
    await addOwnSpots(file(spot('a', { name: 'Nieuwe naam', lat: 52.2 })));
    expect((await loadOwnSpots()).spots).toMatchObject([{ id: 'a', name: 'Nieuwe naam', lat: 52.2, parking: 'Daar' }]);
  });

  it('one place that is in the file twice: a good field fills a bad one, and only a real difference is reported', async () => {
    expect(await addOwnSpots(file({ ...spot('a'), tip: 7 }, spot('a', { tip: 'Goed' })))).toEqual({ ok: true, read: 1, damaged: 1, double: 0, skipped: 0 });
    expect((await loadOwnSpots()).spots).toMatchObject([{ tip: 'Goed' }]);
    expect(await addOwnSpots(file(spot('b', { tip: 'Een' }), spot('b', { tip: 'Twee' })))).toMatchObject({ double: 1 });
    expect((await loadOwnSpots()).spots.find((s) => s.id === 'b')?.tip).toBe('Een');
  });

  it('a list with one bad row keeps its good rows, whatever the other side holds', async () => {
    const session = (n: number) => ({ templateId: `t${n}`, how: `Zo ${n}` });
    const nine = { ...spot('a'), sessions: [...Array.from({ length: 9 }, (_, n) => session(n)), 'kapot'] };
    const count = async () => (await loadOwnSpots()).spots[0]?.sessions?.length;
    await MetaRepo.set(OWN_SPOTS_KEY, [nine]);
    await restore({ backupSchemaVersion: 5, createdAt: '2026-08-01T00:00:00.000Z', payload: { version: 5, settings: {}, ownSpots: [{ ...spot('a'), sessions: [session(20)] }] } });
    expect(await count()).toBe(9);
    await addOwnSpots(file({ ...spot('a'), sessions: ['kapot'] }));
    expect(await count()).toBe(9);
  });

  it('reads the places out of a whole back-up too', async () => {
    await addOwnSpots(file(spot('a')));
    const backup = JSON.stringify(await buildBackupEnvelope());
    await wipeAllData();
    expect(await addOwnSpots(backup)).toMatchObject({ ok: true, read: 1 });
  });

  it('a stored row without an id stays stored', async () => {
    await MetaRepo.set(OWN_SPOTS_KEY, [{ name: 'Zonder nummer' }]);
    await addOwnSpots(file(spot('a')));
    expect(await MetaRepo.get(OWN_SPOTS_KEY)).toContainEqual({ name: 'Zonder nummer' });
  });

  it('never writes over a shape it does not know', async () => {
    await MetaRepo.set(OWN_SPOTS_KEY, { v: 2, list: [spot('a')] });
    expect(await addOwnSpots(file(spot('b')))).toEqual({ ok: false, reason: 'storage' });
    await restore({ backupSchemaVersion: 5, createdAt: '2026-08-01T00:00:00.000Z', payload: { version: 5, settings: {}, ownSpots: [spot('c')] } });
    expect(await MetaRepo.get(OWN_SPOTS_KEY)).toEqual({ v: 2, list: [spot('a')] });
  });

  it('what a newer version stored survives an older one that writes', async () => {
    await MetaRepo.set(OWN_SPOTS_KEY, [{ ...spot('a'), later: { x: 1 } }, { id: 'nieuw', uses: ['zwemmen'] }]);
    await addOwnSpots(file(spot('a', { tip: 'Beter' }), spot('b')));
    await restore(await buildBackupEnvelope());
    const stored = (await MetaRepo.get<Record<string, unknown>[]>(OWN_SPOTS_KEY)) ?? [];
    expect(stored.find((s) => s.id === 'a')).toMatchObject({ later: { x: 1 }, tip: 'Beter' });
    expect(stored.find((s) => s.id === 'nieuw')).toEqual({ id: 'nieuw', uses: ['zwemmen'] });
    expect((await ids()).sort()).toEqual(['a', 'b']);
    expect((await loadOwnSpots()).unreadable).toBe(1);
  });

  it('refuses a file that is far too large before it writes', async () => {
    expect(await addOwnSpots(' '.repeat(5_000_001))).toEqual({ ok: false, reason: 'size' });
  });

  it('wiping everything tells the screens', async () => {
    const heard = vi.fn();
    const stop = subscribeOwnSpots(heard);
    await wipeAllData();
    stop();
    expect(heard).toHaveBeenCalled();
  });

  it('says so when the storage does not answer', async () => {
    const update = vi.spyOn(MetaRepo, 'update').mockRejectedValueOnce(new Error('vol'));
    expect(await addOwnSpots(file(spot('a')))).toEqual({ ok: false, reason: 'storage' });
    update.mockRestore();
  });
});

describe('places of your own in a backup', () => {
  it('go along, and come back on an empty phone', async () => {
    await addOwnSpots(file(spot('a'), spot('b')));
    const envelope = copy(await buildBackupEnvelope());
    await wipeAllData();
    expect(await ids()).toEqual([]);
    await restore(envelope);
    expect(await ids()).toEqual(['a', 'b']);
  });

  it('an older backup without them, or with fewer, costs none', async () => {
    const older = copy(await buildBackupEnvelope());
    expect(older.payload).not.toHaveProperty('ownSpots');
    await addOwnSpots(file(spot('a')));
    const fewer = copy(await buildBackupEnvelope());
    await addOwnSpots(file(spot('b')));
    for (const envelope of [older, fewer]) for (const mode of ['full_restore', 'merge'] as const) {
      await restore(envelope, mode);
      expect((await ids()).sort()).toEqual(['a', 'b']);
    }
  });

  it('come along in every way to import, and the preview says how many', async () => {
    await addOwnSpots(file(spot('a'), spot('b')));
    const envelope = copy(await buildBackupEnvelope());
    const { settings: _settings, ...withoutSettings } = envelope.payload as unknown as Record<string, unknown>;
    for (const [raw, mode] of [[envelope, 'merge'], [{ ...envelope, payload: withoutSettings }, 'full_restore']] as const) {
      await wipeAllData();
      await addOwnSpots(file(spot('b')));
      const preview = await buildImportPreview(normalizeBackupToCurrentModel(copy(raw)), defaultActionsForMode(mode), defaultPlanPolicyForMode(mode));
      expect(preview.backupMeta.ownSpotsNote).toBe('Er komt 1 eigen trainingsplek bij. Er gaat er geen weg.');
      await restore(raw, mode);
      expect((await ids()).sort()).toEqual(['a', 'b']);
    }
  });

  it('the preview counts only what can be shown, and says when a place is only completed', async () => {
    await addOwnSpots(file(spot('a', { tip: undefined })));
    const note = async (...own: unknown[]) => (await buildImportPreview(normalizeBackupToCurrentModel({ backupSchemaVersion: 5, createdAt: '2026-08-01T00:00:00.000Z', payload: { version: 5, settings: {}, ownSpots: own } }), {}, undefined)).backupMeta.ownSpotsNote;
    expect(await note(spot('b'), { ...spot('c'), lat: 'x' })).toBe('Er komt 1 eigen trainingsplek bij. Er gaat er geen weg.');
    expect(await note(spot('a'))).toBe('Je eigen trainingsplekken worden aangevuld. Er gaat niets weg.');
    expect(await note(spot('a', { tip: undefined }))).toBe('Je eigen trainingsplekken blijven zoals ze zijn.');
  });

  it('undoing an import keeps them too', async () => {
    const snapshot = await restore(await buildBackupEnvelope());
    await addOwnSpots(file(spot('a')));
    await restoreSnapshot(snapshot.id);
    expect(await ids()).toEqual(['a']);
  });

  it('a damaged list in a backup leaves the phone alone', async () => {
    await addOwnSpots(file(spot('a')));
    const envelope = copy(await buildBackupEnvelope()) as unknown as { payload: Record<string, unknown> };
    envelope.payload.ownSpots = ['kapot', {}];
    await restore(envelope);
    expect(await ids()).toEqual(['a']);
    expect(await MetaRepo.get(OWN_SPOTS_KEY)).toHaveLength(1);
  });
});
