// Places and saved routes: storage, the migration of the fixed point to "Thuis", export and
// import. All points are made up.

import { beforeEach, describe, expect, it } from 'vitest';
import { MetaRepo, wipeAllData } from '../core/database';
import { runBootMigrations } from '../core/bootMigrations';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview, placesImportNote } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan, listSnapshots, restoreSnapshot } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { CURRENT_BACKUP_SCHEMA_VERSION } from '../integrations/backupTypes';
import { CURRENT_SCHEMA_VERSION, migrateExport, migratePlaces, migrateSavedRoutes, type AscendExport } from '../core/migrations';
import { OLD_START_POINT_KEY, PLACES_KEY, SAVED_ROUTES_KEY, chooseSavedRoute, keepRouteAtPlace, subscribePlaceStore, clearHome, loadPlaces, loadSavedRoutes, migrateStartPointToHome, readPlaceStore, removePlace, removeRoute, savePlace, saveRoute, setHomePoint, type PlacesMeta } from './places';
import { clearRouteStartPoint, getRouteStartPoint, saveRouteStartPoint } from './routeStart';
import { HOME_PLACE_ID, homeFromStartPoint, homeOf, isLoopRoute } from '../../engine/route/places';
import { chooseStart } from '../../engine/route/routeStart';
import type { Place, SavedRoute } from '../../models/place';

const OLD_POINT = { lat: 52.12346, lon: 5.65432 };
const DAY = '2026-11-12';

const hill: Place = { id: 'place_hill', name: 'Heuveltop', lat: 51.9, lon: 5.9, features: ['hill', 'parking'], source: 'map', createdAt: '2026-11-13' };
const loop: SavedRoute = {
  id: 'route_1',
  placeId: 'place_hill',
  name: 'Avontuurlijk 8,2 km',
  source: 'proposal',
  style: 'adventure',
  distanceM: 8200,
  ascentM: 240,
  points: [{ lat: 51.9, lon: 5.9, ele: 40 }, { lat: 51.91, lon: 5.91, ele: 90.4 }, { lat: 51.9001, lon: 5.9001 }],
  createdAt: '2026-11-13',
  chosenFor: [{ date: '2026-11-14', plannedSessionId: 'ps_1' }],
};

// An in-memory store with a switch to replay a failure.
function fakeMeta(start: Record<string, unknown> = {}) {
  const data = new Map<string, unknown>(Object.entries(start));
  const state = { failWrite: 0, failGet: false, failDelete: false, writes: 0, keys: new Set<string>() };
  const meta: PlacesMeta = {
    get: async (key) => {
      if (state.failGet) throw new Error('opslag antwoordt niet');
      return data.get(key);
    },
    write: async (puts, deletes = []) => {
      state.writes++;
      if (state.failWrite > 0) { state.failWrite--; throw new Error('schrijven mislukt'); }
      if (state.failDelete && deletes.length > 0) throw new Error('wissen mislukt');
      for (const [k, v] of Object.entries(puts)) { data.set(k, v); state.keys.add(k); }
      for (const k of deletes) { data.delete(k); state.keys.add(k); }
    },
  };
  return { meta, data, state };
}

async function restore(file: unknown, mode: 'full_restore' | 'merge' = 'full_restore') {
  const backup = normalizeBackupToCurrentModel(file);
  const selections = defaultActionsForMode(mode);
  const policy = defaultPlanPolicyForMode(mode);
  const preview = await buildImportPreview(backup, selections, policy);
  const snapshot = await createPreImportSnapshot();
  const plan = createImportPlan(backup, mode, selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
  await applyImportPlan(backup, plan);
  return { backup, preview };
}

beforeEach(async () => {
  await wipeAllData();
});

describe('Vast punt becomes Thuis', () => {
  it('homeFromStartPoint makes the place Thuis from an old point, and nothing from a broken point', () => {
    expect(homeFromStartPoint(OLD_POINT, DAY)).toEqual({ id: HOME_PLACE_ID, name: 'Thuis', lat: 52.12346, lon: 5.65432, home: true, source: 'fixed-point', createdAt: DAY });
    expect(homeFromStartPoint({ lat: 'x', lon: 5 }, DAY)).toBeUndefined();
    expect(homeFromStartPoint(undefined, DAY)).toBeUndefined();
    // The same input twice gives the same result.
    expect(homeFromStartPoint(OLD_POINT, DAY)).toEqual(homeFromStartPoint(OLD_POINT, DAY));
  });

  it('the old point becomes Thuis exactly once and the old key goes away', async () => {
    await MetaRepo.set(OLD_START_POINT_KEY, OLD_POINT);
    expect(await migrateStartPointToHome(DAY)).toBe('migrated');
    expect(await MetaRepo.get(OLD_START_POINT_KEY)).toBeUndefined();
    expect(await MetaRepo.get(PLACES_KEY)).toEqual([{ id: HOME_PLACE_ID, name: 'Thuis', lat: 52.12346, lon: 5.65432, home: true, source: 'fixed-point', createdAt: DAY }]);
    // The fixed point keeps working: the setting `exact` finds the same point.
    expect(await getRouteStartPoint()).toEqual(OLD_POINT);
    expect(chooseStart('exact', await getRouteStartPoint())).toEqual({ kind: 'exact', point: OLD_POINT });
  });

  it('starting twice: the second time does nothing, also on a later day', async () => {
    await MetaRepo.set(OLD_START_POINT_KEY, OLD_POINT);
    await runBootMigrations({ build: 'v1' });
    const first = await MetaRepo.get(PLACES_KEY);
    expect(homeOf(first as Place[])?.source).toBe('fixed-point');
    // A new app version runs all steps again.
    await runBootMigrations({ build: 'v2' });
    expect(await migrateStartPointToHome('2027-01-01')).toBe('none');
    expect(await MetaRepo.get(PLACES_KEY)).toEqual(first);
    expect((await loadPlaces()).filter((p) => p.home)).toHaveLength(1);
  });

  it('without an old point nothing happens and nothing is written', async () => {
    const { meta, state } = fakeMeta();
    expect(await migrateStartPointToHome(DAY, meta)).toBe('none');
    expect(state.writes).toBe(0);
    await runBootMigrations({ build: 'v1' });
    expect(await MetaRepo.get(PLACES_KEY)).toBeUndefined();
  });

  it('you renamed Thuis and then deleted it: a later start does not make it again', async () => {
    await MetaRepo.set(OLD_START_POINT_KEY, OLD_POINT);
    await migrateStartPointToHome(DAY);
    const home = homeOf(await loadPlaces())!;
    expect(await savePlace({ ...home, name: 'Voordeur' })).toBe(true);
    expect(homeOf(await loadPlaces())?.name).toBe('Voordeur');
    expect(await getRouteStartPoint()).toEqual(OLD_POINT);
    expect(await clearRouteStartPoint()).toBe(true);
    await runBootMigrations({ build: 'v3' });
    expect(await loadPlaces()).toEqual([]);
  });

  it('there was already a Thuis (from a backup): it stays, only the old key goes away', async () => {
    const other: Place = { id: 'place_x', name: 'Deur', lat: 51.5, lon: 5.5, home: true, source: 'map', createdAt: '2026-11-11' };
    const { meta, data } = fakeMeta({ [OLD_START_POINT_KEY]: OLD_POINT, [PLACES_KEY]: [other] });
    expect(await migrateStartPointToHome(DAY, meta)).toBe('migrated');
    expect(data.get(PLACES_KEY)).toEqual([other]);
    expect(data.has(OLD_START_POINT_KEY)).toBe(false);
  });

  it('there were already places without Thuis: Thuis is added, the rest stays', async () => {
    const { meta, data } = fakeMeta({ [OLD_START_POINT_KEY]: OLD_POINT, [PLACES_KEY]: [hill], [SAVED_ROUTES_KEY]: [loop] });
    expect(await migrateStartPointToHome(DAY, meta)).toBe('migrated');
    expect((data.get(PLACES_KEY) as Place[]).map((p) => p.id)).toEqual([HOME_PLACE_ID, 'place_hill']);
    expect(data.get(SAVED_ROUTES_KEY)).toEqual([loop]);
  });

  it('a broken old value was no point: no Thuis comes and the key goes away', async () => {
    const { meta, data } = fakeMeta({ [OLD_START_POINT_KEY]: { lat: 'x', lon: 5 } });
    expect(await migrateStartPointToHome(DAY, meta)).toBe('migrated');
    expect(data.has(PLACES_KEY)).toBe(false);
    expect(data.has(OLD_START_POINT_KEY)).toBe(false);
  });
});

describe('an error halfway through the migration: all or nothing', () => {
  it('if writing Thuis fails, the old key stays and it succeeds at the next start', async () => {
    const { meta, data, state } = fakeMeta({ [OLD_START_POINT_KEY]: OLD_POINT });
    state.failWrite = 1;
    expect(await migrateStartPointToHome(DAY, meta)).toBe('failed');
    expect(data.get(OLD_START_POINT_KEY)).toEqual(OLD_POINT);
    expect(data.has(PLACES_KEY)).toBe(false);
    // The next start.
    expect(await migrateStartPointToHome('2026-11-13', meta)).toBe('migrated');
    expect(data.has(OLD_START_POINT_KEY)).toBe(false);
    expect((data.get(PLACES_KEY) as Place[])).toHaveLength(1);
  });

  it('Thuis is there, but clearing the old key fails: the next start only clears, no second Thuis comes', async () => {
    const { meta, data, state } = fakeMeta({ [OLD_START_POINT_KEY]: OLD_POINT });
    state.failDelete = true;
    expect(await migrateStartPointToHome(DAY, meta)).toBe('failed');
    expect(data.get(OLD_START_POINT_KEY)).toEqual(OLD_POINT);
    const after = data.get(PLACES_KEY);
    state.failDelete = false;
    expect(await migrateStartPointToHome('2026-11-20', meta)).toBe('migrated');
    expect(data.get(PLACES_KEY)).toEqual(after);
    expect(data.has(OLD_START_POINT_KEY)).toBe(false);
  });

  it('if Thuis cannot be read back after writing, the old key stays', async () => {
    const { meta, data } = fakeMeta({ [OLD_START_POINT_KEY]: OLD_POINT });
    // A store that accepts writes but keeps nothing.
    const deaf: PlacesMeta = { get: meta.get, write: async (_puts, deletes = []) => { for (const k of deletes) data.delete(k); } };
    expect(await migrateStartPointToHome(DAY, deaf)).toBe('failed');
    expect(data.get(OLD_START_POINT_KEY)).toEqual(OLD_POINT);
  });

  it('a storage that does not answer: failed, without error and without writing', async () => {
    const { meta, state } = fakeMeta({ [OLD_START_POINT_KEY]: OLD_POINT });
    state.failGet = true;
    expect(await migrateStartPointToHome(DAY, meta)).toBe('failed');
    expect(state.writes).toBe(0);
  });

  it('as long as the migration has not succeeded, Startpunt van je route still reads the old point', async () => {
    await MetaRepo.set(OLD_START_POINT_KEY, OLD_POINT);
    expect(await getRouteStartPoint()).toEqual(OLD_POINT);
    // Setting a new point makes "Thuis" and removes the old key; clearing removes both.
    expect(await saveRouteStartPoint({ lat: 52.2, lon: 5.7 })).toBe(true);
    expect(await MetaRepo.get(OLD_START_POINT_KEY)).toBeUndefined();
    expect(await getRouteStartPoint()).toEqual({ lat: 52.2, lon: 5.7 });
    await MetaRepo.set(OLD_START_POINT_KEY, OLD_POINT);
    expect(await clearRouteStartPoint()).toBe(true);
    expect(await MetaRepo.get(OLD_START_POINT_KEY)).toBeUndefined();
    expect(await loadPlaces()).toEqual([]);
  });

});

describe('the storage of places and routes', () => {
  it('reading never throws: nothing, something broken or a storage that does not answer gives an empty list', async () => {
    expect(await loadPlaces()).toEqual([]);
    expect(await loadSavedRoutes()).toEqual([]);
    await MetaRepo.set(PLACES_KEY, 'kapot');
    await MetaRepo.set(SAVED_ROUTES_KEY, { niet: 'een lijst' });
    expect(await loadPlaces()).toEqual([]);
    expect(await loadSavedRoutes()).toEqual([]);
    const { meta, state } = fakeMeta({ [PLACES_KEY]: [hill] });
    state.failGet = true;
    expect(await loadPlaces(meta)).toEqual([]);
    expect(await readPlaceStore(meta)).toEqual({ ok: false, places: [], routes: [] });
  });

  it('if the state cannot be read, nothing is written', async () => {
    const { meta, data, state } = fakeMeta({ [PLACES_KEY]: [hill] });
    state.failGet = true;
    expect(await savePlace({ ...hill, id: 'place_2', name: 'Duinpad' }, meta)).toBe(false);
    expect(await setHomePoint(OLD_POINT, 'here', DAY, meta)).toBe(false);
    expect(await removePlace('place_hill', meta)).toBe(false);
    expect(state.writes).toBe(0);
    expect(data.get(PLACES_KEY)).toEqual([hill]);
  });

  it('keeps a place and a route, and a route only at a place that exists', async () => {
    expect(await saveRoute(loop)).toBe(false);
    expect(await savePlace(hill)).toBe(true);
    expect(await saveRoute(loop)).toBe(true);
    expect(await loadPlaces()).toEqual([hill]);
    expect(await loadSavedRoutes()).toEqual([loop]);
    expect(await savePlace({ ...hill, name: '' })).toBe(false);
    expect(await saveRoute({ ...loop, points: [loop.points[0]] })).toBe(false);
    expect(await removeRoute('route_1')).toBe(true);
    expect(await loadSavedRoutes()).toEqual([]);
  });

  it('deleting a place deletes its routes in the same step; if that fails, everything is still there', async () => {
    const other = { ...loop, id: 'route_2', placeId: 'place_b' };
    const b: Place = { ...hill, id: 'place_b', name: 'Duinpad' };
    const { meta, data, state } = fakeMeta({ [PLACES_KEY]: [hill, b], [SAVED_ROUTES_KEY]: [loop, other] });
    state.failWrite = 1;
    expect(await removePlace('place_hill', meta)).toBe(false);
    expect(data.get(PLACES_KEY)).toEqual([hill, b]);
    expect(data.get(SAVED_ROUTES_KEY)).toEqual([loop, other]);
    expect(await removePlace('place_hill', meta)).toBe(true);
    expect(data.get(PLACES_KEY)).toEqual([b]);
    expect(data.get(SAVED_ROUTES_KEY)).toEqual([other]);
  });

  it('there is at most one Thuis: a new Thuis makes the previous one an ordinary place', async () => {
    await setHomePoint(OLD_POINT, 'here', DAY);
    await savePlace({ ...hill, home: true });
    const places = await loadPlaces();
    expect(places.filter((p) => p.home).map((p) => p.id)).toEqual(['place_hill']);
    expect(places).toHaveLength(2);
  });

  it('a new point moves Thuis and leaves name, day and routes', async () => {
    await setHomePoint(OLD_POINT, 'here', DAY);
    await savePlace({ ...homeOf(await loadPlaces())!, name: 'Voordeur' });
    await saveRoute({ ...loop, placeId: HOME_PLACE_ID });
    expect(await setHomePoint({ lat: 52.2, lon: 5.7 }, 'map', '2026-12-01')).toBe(true);
    expect(await loadPlaces()).toEqual([{ id: HOME_PLACE_ID, name: 'Voordeur', lat: 52.2, lon: 5.7, home: true, source: 'here', createdAt: DAY }]);
    expect(await loadSavedRoutes()).toHaveLength(1);
    // Clearing removes "Thuis" and its routes, not the other places.
    await savePlace(hill);
    expect(await clearHome()).toBe(true);
    expect(await loadPlaces()).toEqual([hill]);
    expect(await loadSavedRoutes()).toEqual([]);
  });

  it('writes only its own keys: no loop of today, no setting, no log', async () => {
    const { meta, state } = fakeMeta({ [OLD_START_POINT_KEY]: OLD_POINT });
    await migrateStartPointToHome(DAY, meta);
    await savePlace(hill, meta);
    await saveRoute(loop, meta);
    await setHomePoint({ lat: 52.2, lon: 5.7 }, 'map', DAY, meta);
    await removeRoute('route_1', meta);
    await removePlace('place_hill', meta);
    await clearHome(meta);
    expect([...state.keys].sort()).toEqual([PLACES_KEY, OLD_START_POINT_KEY, SAVED_ROUTES_KEY].sort());
  });

  it('a route is a loop when the end is within 150 m of the start', () => {
    expect(isLoopRoute(loop)).toBe(true);
    expect(isLoopRoute({ points: [{ lat: 51.9, lon: 5.9 }, { lat: 51.95, lon: 5.95 }] })).toBe(false);
    expect(isLoopRoute({ points: [] })).toBe(false);
  });
});

describe('cleaning up on reading', () => {
  it('a broken place drops out without the rest', () => {
    const read = migratePlaces([
      hill,
      { ...hill, id: 'p2', lat: 123 },
      { ...hill, id: 'p3', name: '   ' },
      { ...hill, id: 'p4', createdAt: '2026-13-45' },
      hill,
      'geen plek',
      { ...hill, id: 'p5', name: 'x'.repeat(60), features: ['hill', 'zwembad', 'hill'], source: 'iets nieuws', home: true },
      { ...hill, id: 'p6', home: true, lat: 51.123456789 },
    ]);
    expect(read.skipped).toBe(5);
    expect(read.list?.map((p) => p.id)).toEqual(['place_hill', 'p5', 'p6']);
    expect(read.list?.[1]).toEqual({ id: 'p5', name: 'x'.repeat(40), lat: 51.9, lon: 5.9, features: ['hill'], home: true, source: 'import', createdAt: '2026-11-13' });
    // The second "Thuis" stays an ordinary place; the point has five decimals.
    expect(read.list?.[2]).toEqual({ id: 'p6', name: 'Heuveltop', lat: 51.12346, lon: 5.9, features: ['hill', 'parking'], source: 'map', createdAt: '2026-11-13' });
  });

  it('a broken route drops out without the rest', () => {
    const many = Array.from({ length: 801 }, (_, i) => ({ lat: 51.9 + i * 1e-5, lon: 5.9 }));
    const read = migrateSavedRoutes([
      loop,
      { ...loop, id: 'r2', points: [{ lat: 51.9, lon: 5.9 }, { lat: 'x', lon: 5.9 }] },
      { ...loop, id: 'r3', points: many },
      { ...loop, id: 'r4', distanceM: -1 },
      { ...loop, id: 'r5', placeId: '' },
      { ...loop, id: 'r6', ascentM: Number.NaN },
      loop,
      null,
      { ...loop, id: 'r7', style: 'vreemd', source: 'nieuw', points: [{ lat: 51.9, lon: 5.9, ele: 'hoog' }, { lat: 51.91, lon: 5.91, ele: 12.345 }], chosenFor: [{ date: 'gisteren', plannedSessionId: 'a' }, { date: '2026-11-14', plannedSessionId: 'b' }, { date: '2026-11-15', plannedSessionId: 'b' }] },
    ]);
    expect(read.skipped).toBe(7);
    expect(read.list?.map((r) => r.id)).toEqual(['route_1', 'r7']);
    expect(read.list?.[0]).toEqual(loop);
    expect(read.list?.[1]).toEqual({ id: 'r7', placeId: 'place_hill', name: 'Avontuurlijk 8,2 km', source: 'import', distanceM: 8200, ascentM: 240, points: [{ lat: 51.9, lon: 5.9 }, { lat: 51.91, lon: 5.91, ele: 12.3 }], createdAt: '2026-11-13', chosenFor: [{ date: '2026-11-14', plannedSessionId: 'b' }] });
  });

  it('nothing is nothing, something other than a list counts as one skipped', () => {
    expect(migratePlaces(undefined)).toEqual({ list: undefined, skipped: 0 });
    expect(migratePlaces(null)).toEqual({ list: undefined, skipped: 0 });
    expect(migratePlaces({ a: 1 })).toEqual({ list: undefined, skipped: 1 });
    expect(migrateSavedRoutes('x')).toEqual({ list: undefined, skipped: 1 });
    expect(migratePlaces([])).toEqual({ list: [], skipped: 0 });
  });
});

describe('export and import', () => {
  it('the versions do not move because of places: schema 2 and backup 8 (8 since the lean back-up)', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(2);
    expect(CURRENT_BACKUP_SCHEMA_VERSION).toBe(8);
  });

  it('places and routes go along in the backup and come back on an empty device', async () => {
    await setHomePoint(OLD_POINT, 'fixed-point', DAY);
    await savePlace(hill);
    await saveRoute(loop);
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(envelope.backupSchemaVersion).toBe(CURRENT_BACKUP_SCHEMA_VERSION);
    expect(envelope.payload.places).toHaveLength(2);
    expect(envelope.payload.savedRoutes).toEqual([loop]);
    await wipeAllData();
    const { backup } = await restore(envelope);
    expect(backup.skippedInvalid).toBe(0);
    expect((await loadPlaces()).map((p) => p.name)).toEqual(['Thuis', 'Heuveltop']);
    expect(await loadSavedRoutes()).toEqual([loop]);
    expect(await getRouteStartPoint()).toEqual(OLD_POINT);
  });

  it('without places the fields are not in the backup', async () => {
    const payload = (await buildBackupEnvelope()).payload as unknown as Record<string, unknown>;
    expect('places' in payload).toBe(false);
    expect('savedRoutes' in payload).toBe(false);
  });

  it('an old backup without the fields reads equal and leaves the places on the device', async () => {
    // A backup from before places, made on a device without them.
    const old = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect('places' in old.payload).toBe(false);
    const read = normalizeBackupToCurrentModel(old);
    expect('places' in read).toBe(false);
    expect('savedRoutes' in read).toBe(false);
    expect(read.skippedInvalid).toBe(0);
    // The same file with empty values reads exactly like that.
    expect(normalizeBackupToCurrentModel({ ...old, payload: { ...old.payload, places: null, savedRoutes: undefined } })).toEqual(read);

    await setHomePoint(OLD_POINT, 'here', DAY);
    await savePlace(hill);
    await saveRoute(loop);
    const before = { places: await loadPlaces(), routes: await loadSavedRoutes() };
    await restore(old);
    expect({ places: await loadPlaces(), routes: await loadSavedRoutes() }).toEqual(before);
    await restore(old, 'merge');
    expect({ places: await loadPlaces(), routes: await loadSavedRoutes() }).toEqual(before);
  });

  it('an old flat export (schema 1 and 2) opens as before, with and without places', () => {
    const v1: AscendExport = { schemaVersion: 1, exportDate: '2026-01-01T00:00:00.000Z', program: null, templates: [], plannedSessions: [], sessionLogs: [], objectives: [], milestoneProgress: [], settings: {} };
    expect(migrateExport(v1)).toEqual({ ...v1, schemaVersion: 2 });
    const read = normalizeBackupToCurrentModel(v1);
    expect(read.places).toBeUndefined();
    expect(read.savedRoutes).toBeUndefined();
    const withPlaces = normalizeBackupToCurrentModel({ ...v1, schemaVersion: 2, places: [hill], savedRoutes: [loop] });
    expect(withPlaces.places).toEqual([hill]);
    expect(withPlaces.savedRoutes).toEqual([loop]);
  });

  it('with the fields a restore replaces the list; merging leaves the device alone', async () => {
    await savePlace(hill);
    await saveRoute(loop);
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    await wipeAllData();
    const mine: Place = { id: 'place_mine', name: 'Duinpad', lat: 52.4, lon: 4.6, source: 'search', createdAt: DAY };
    await savePlace(mine);
    await saveRoute({ ...loop, id: 'route_mine', placeId: 'place_mine' });
    await restore(file, 'merge');
    expect((await loadPlaces()).map((p) => p.id)).toEqual(['place_mine']);
    await restore(file);
    expect(await loadPlaces()).toEqual([hill]);
    expect(await loadSavedRoutes()).toEqual([loop]);
  });

  it('a backup with only places: the routes of a place that disappears go along, the rest stays', async () => {
    await savePlace(hill);
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect('savedRoutes' in file.payload).toBe(false);
    await saveRoute(loop);
    const mine: Place = { id: 'place_mine', name: 'Duinpad', lat: 52.4, lon: 4.6, source: 'search', createdAt: DAY };
    await savePlace(mine);
    await saveRoute({ ...loop, id: 'route_mine', placeId: 'place_mine' });
    await restore(file);
    expect(await loadPlaces()).toEqual([hill]);
    expect(await loadSavedRoutes()).toEqual([loop]);
  });

  it('a backup with a broken place and a broken route: they drop out, the rest comes in and it is counted', async () => {
    await savePlace(hill);
    await saveRoute(loop);
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    const clean = normalizeBackupToCurrentModel(file);
    file.payload.places.push({ id: 'kapot', name: 'Zonder punt', createdAt: DAY });
    file.payload.savedRoutes.push({ ...loop, id: 'kapot', points: 'geen lijn' });
    // A route of a place missing from the file belongs nowhere.
    file.payload.savedRoutes.push({ ...loop, id: 'wees', placeId: 'place_weg' });
    await wipeAllData();
    const { backup, preview } = await restore(file);
    expect(backup.skippedInvalid).toBe(3);
    expect(preview.backupMeta.skippedInvalid).toBe(3);
    expect(await loadPlaces()).toEqual([hill]);
    expect(await loadSavedRoutes()).toEqual([loop]);
    expect(backup.damaged?.parts).toEqual({ places: true, savedRoutes: true });
    // The rest of the backup reads exactly as without the broken rows.
    expect({ ...backup, damaged: undefined, skippedInvalid: 0 }).toEqual({ ...clean, skippedInvalid: 0 });
  });

  it('a field that is no list counts as skipped and leaves the device alone', async () => {
    await savePlace(hill);
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    file.payload.places = 'kapot';
    file.payload.savedRoutes = 7;
    const { backup } = await restore(file);
    expect(backup.skippedInvalid).toBe(2);
    expect(await loadPlaces()).toEqual([hill]);
  });

  it('a restore with a Thuis in it, while the old point has not moved yet: Thuis from the file wins and no second one comes', async () => {
    await setHomePoint({ lat: 51.5, lon: 5.5 }, 'map', DAY);
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    await wipeAllData();
    await MetaRepo.set(OLD_START_POINT_KEY, OLD_POINT);
    await restore(file);
    // A restore runs the boot steps again.
    await runBootMigrations({ build: 'v1' });
    expect((await loadPlaces()).filter((p) => p.home)).toHaveLength(1);
    expect(await getRouteStartPoint()).toEqual({ lat: 51.5, lon: 5.5 });
    expect(await MetaRepo.get(OLD_START_POINT_KEY)).toBeUndefined();
  });

  it('a list of which nothing can be read does not empty the device', async () => {
    await setHomePoint(OLD_POINT, 'here', DAY);
    await savePlace(hill);
    await saveRoute(loop);
    const before = { places: await loadPlaces(), routes: await loadSavedRoutes() };
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    file.payload.places = [{ id: 'kapot' }, 'niets'];
    file.payload.savedRoutes = [{ id: 'kapot' }];
    const { backup } = await restore(file);
    expect(backup.skippedInvalid).toBe(3);
    expect('places' in backup).toBe(false);
    expect('savedRoutes' in backup).toBe(false);
    expect({ places: await loadPlaces(), routes: await loadSavedRoutes() }).toEqual(before);
    expect(await getRouteStartPoint()).toEqual(OLD_POINT);
  });

  it('a file with only routes: a route of a place that is not on the device does not come in', async () => {
    await savePlace(hill);
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    file.payload.savedRoutes = [loop, { ...loop, id: 'wees', placeId: 'place_weg' }];
    delete file.payload.places;
    await restore(file);
    expect(await loadPlaces()).toEqual([hill]);
    expect(await loadSavedRoutes()).toEqual([loop]);
  });

  it('Ongedaan maken after an import: the copy from before takes away the places the import brought', async () => {
    await savePlace(hill);
    await saveRoute(loop);
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    await wipeAllData();
    // The device has no places; an ordinary backup then omits the fields, the snapshot does not.
    await restore(file);
    expect(await loadPlaces()).toEqual([hill]);
    const copy = (await listSnapshots())[0];
    expect((copy.envelope.payload as { places?: unknown }).places).toEqual([]);
    await restoreSnapshot(copy.id);
    expect(await loadPlaces()).toEqual([]);
    expect(await loadSavedRoutes()).toEqual([]);
    // And the other way: the snapshot of a device with places puts them back.
    await restoreSnapshot((await listSnapshots())[0].id);
    expect(await loadPlaces()).toEqual([hill]);
    expect(await loadSavedRoutes()).toEqual([loop]);
  });

  it('a copy from before Plekken (without the fields) leaves the places', async () => {
    await createPreImportSnapshot();
    const old = (await listSnapshots())[0];
    const envelope = JSON.parse(JSON.stringify(old.envelope));
    delete envelope.payload.places;
    delete envelope.payload.savedRoutes;
    await savePlace(hill);
    await restore(envelope);
    expect(await loadPlaces()).toEqual([hill]);
  });
});

describe('Je plekken: deleting Thuis through removePlace', () => {
  it('also clears the old key of Vast punt, so the point does not come back', async () => {
    const home: Place = { id: HOME_PLACE_ID, name: 'Thuis', lat: 52.1, lon: 5.1, home: true, source: 'map', createdAt: DAY };
    const { meta, data } = fakeMeta({ [PLACES_KEY]: [home, hill], [OLD_START_POINT_KEY]: OLD_POINT });
    expect(await removePlace(HOME_PLACE_ID, meta)).toBe(true);
    expect(data.has(OLD_START_POINT_KEY)).toBe(false);
    expect((await loadPlaces(meta)).map((p) => p.id)).toEqual(['place_hill']);
  });
  it('deleting an ordinary place leaves the old key', async () => {
    const { meta, data } = fakeMeta({ [PLACES_KEY]: [hill], [OLD_START_POINT_KEY]: OLD_POINT });
    expect(await removePlace('place_hill', meta)).toBe(true);
    expect(data.has(OLD_START_POINT_KEY)).toBe(true);
  });
});

describe('keeping a route at the place', () => {
  const lap = [{ lat: 51.9, lon: 5.9 }, { lat: 51.905, lon: 5.9 }, { lat: 51.905, lon: 5.91 }, { lat: 51.9, lon: 5.91 }, { lat: 51.9, lon: 5.9 }];
  const proposal = { style: 'adventure' as const, source: 'valhalla' as const, points: lap, distanceM: 2400, ascentM: 30 };
  const choice = { date: '2026-11-30', plannedSessionId: 'ps_9' };
  const input = { proposal, today: '2026-11-29', choice, newId: 'route_new' };

  it('keeps the loop at the place and not double the second time', async () => {
    const { meta, data } = fakeMeta({ [PLACES_KEY]: [hill], [SAVED_ROUTES_KEY]: [] });
    let heard = 0;
    const stop = subscribePlaceStore(() => heard++);
    expect((await keepRouteAtPlace(input, meta))?.kind).toBe('new');
    expect((await keepRouteAtPlace({ ...input, newId: 'route_other', choice: { date: '2026-12-02', plannedSessionId: 'ps_10' } }, meta))?.kind).toBe('same');
    stop();
    const routes = data.get(SAVED_ROUTES_KEY) as SavedRoute[];
    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({ id: 'route_new', routeSource: 'valhalla', style: 'adventure' });
    expect(routes[0].chosenFor).toEqual([choice, { date: '2026-12-02', plannedSessionId: 'ps_10' }]);
    // Only the real store reports a change to the app, not a fake one.
    expect(heard).toBe(0);
  });

  it('two quick taps never give two routes', async () => {
    const { meta, data } = fakeMeta({ [PLACES_KEY]: [hill], [SAVED_ROUTES_KEY]: [] });
    await Promise.all([keepRouteAtPlace(input, meta), keepRouteAtPlace({ ...input, newId: 'route_b' }, meta)]);
    expect(data.get(SAVED_ROUTES_KEY) as SavedRoute[]).toHaveLength(1);
  });

  it('a read error writes nothing and gives no outcome', async () => {
    const { meta, state } = fakeMeta({ [PLACES_KEY]: [hill] });
    state.failGet = true;
    expect(await keepRouteAtPlace(input, meta)).toBeUndefined();
    expect(state.writes).toBe(0);
  });

  it('a loop far from every place writes nothing', async () => {
    const { meta, state } = fakeMeta({ [PLACES_KEY]: [hill] });
    const far = { ...proposal, points: lap.map((p) => ({ lat: p.lat + 1, lon: p.lon })) };
    expect((await keepRouteAtPlace({ ...input, proposal: far }, meta))?.kind).toBe('none');
    expect(state.writes).toBe(0);
  });

  it('chooseSavedRoute puts the training with the route, once per training', async () => {
    const { meta, data } = fakeMeta({ [PLACES_KEY]: [hill], [SAVED_ROUTES_KEY]: [loop] });
    expect(await chooseSavedRoute(loop.id, { date: '2026-11-20', plannedSessionId: 'ps_1' }, meta)).toBe(true);
    expect(await chooseSavedRoute(loop.id, choice, meta)).toBe(true);
    expect((data.get(SAVED_ROUTES_KEY) as SavedRoute[])[0].chosenFor).toEqual([{ date: '2026-11-20', plannedSessionId: 'ps_1' }, choice]);
  });

  it('routeSource is read; an old route without it stays valid, an unknown value drops out', () => {
    const [withSource, without, odd] = migrateSavedRoutes([{ ...loop, routeSource: 'brouter' }, { ...loop, id: 'r2' }, { ...loop, id: 'r3', routeSource: 'iets' }]).list ?? [];
    expect(withSource.routeSource).toBe('brouter');
    expect(without.id).toBe('r2');
    expect(without.routeSource).toBeUndefined();
    expect(odd.id).toBe('r3');
    expect(odd.routeSource).toBeUndefined();
  });

  it('the preview of an import names your places', () => {
    expect(placesImportNote({ places: [hill], savedRoutes: [loop] }, 'replace')).toBe('Je plekken worden vervangen door die uit de back-up (één plek, één route).');
    expect(placesImportNote({ places: [hill, { ...hill, id: 'p2' }] }, 'replace')).toBe('Je plekken worden vervangen door die uit de back-up (2 plekken). Routes bij een plek die blijft, blijven staan.');
    expect(placesImportNote({ places: [] }, 'replace')).toBe('Deze back-up heeft geen plekken. Je plekken en hun routes gaan weg.');
    expect(placesImportNote({ savedRoutes: [loop] }, 'replace')).toBe('De routes bij je plekken worden vervangen door die uit de back-up. Je plekken blijven staan; een route zonder plek vervalt.');
    expect(placesImportNote({}, 'replace')).toBe('Je plekken blijven zoals ze zijn.');
    expect(placesImportNote({ places: [hill] }, 'keep_current')).toBeUndefined();
  });
});
