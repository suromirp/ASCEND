// The route per planned training: storage, a failure halfway, and export and import both ways.
// All points and ids are made up.

import { beforeEach, describe, expect, it } from 'vitest';
import { MetaRepo, PlannedSessionsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { migrateSessionRoutes } from '../core/migrations';
import { SESSION_ROUTES_KEY, loadSessionRoutes, peekSessionRoutes, removeSessionRoute, saveSessionRoute, type SessionRoutesStore } from './sessionRoutes';
import { sessionRouteFrom } from '../../engine/route/sessionRoute';
import type { PlannedSession } from '../../models/training';
import type { RoutePoint } from '../../models/route';
import type { SessionRoute } from '../../models/sessionRoute';

const points: RoutePoint[] = Array.from({ length: 40 }, (_, i) => ({ lat: 51.9 + i * 0.0007, lon: 5.9 + Math.sin(i / 4) * 0.002, ele: 40 + (i % 10) * 6 }));
const session = (id: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId: 'tpl_long_run', scheduledDate: date, weekStartDate: '2026-11-23', status: 'planned', order: 0, ...extra,
});
const routeFor = (id: string): SessionRoute => sessionRouteFrom(id, { style: 'simple', source: 'brouter', points, distanceM: 10200, ascentM: 300, repeats: 4 }, '2026-11-25');

async function restore(file: unknown, mode: 'full_restore' | 'merge' = 'full_restore') {
  const backup = normalizeBackupToCurrentModel(file);
  const selections = defaultActionsForMode(mode);
  const policy = defaultPlanPolicyForMode(mode);
  const preview = await buildImportPreview(backup, selections, policy);
  const snapshot = await createPreImportSnapshot();
  const plan = createImportPlan(backup, mode, selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
  await applyImportPlan(backup, plan);
  return backup;
}

// An in-memory store that can fail on write.
function fakeStore(start: SessionRoute[] = [], sessions: PlannedSession[] = []): SessionRoutesStore & { fail: boolean; data: unknown } {
  const s = {
    fail: false,
    data: start as unknown,
    get: async () => s.data,
    put: async (routes: SessionRoute[]) => {
      if (s.fail) throw new Error('schijf vol');
      s.data = routes;
    },
    sessions: async () => sessions,
  };
  return s;
}

beforeEach(async () => {
  await wipeAllData();
});

describe('opslag', () => {
  it('choosing, changing and discarding on the device; Week and Vandaag read the same state', async () => {
    const ps = session('ps1', '2026-11-28');
    await PlannedSessionsRepo.put(ps);
    expect(await saveSessionRoute(ps, routeFor('ps1'))).toBe(true);
    expect(await loadSessionRoutes()).toEqual([routeFor('ps1')]);
    expect(peekSessionRoutes()).toEqual([routeFor('ps1')]);
    const other = { ...routeFor('ps1'), style: 'adventure' as const };
    expect(await saveSessionRoute(ps, other)).toBe(true);
    expect((await loadSessionRoutes()).map((r) => r.style)).toEqual(['adventure']);
    expect(await removeSessionRoute(ps)).toBe(true);
    expect(await loadSessionRoutes()).toEqual([]);
  });

  it('the training itself does not change because of a route: same minutes, same day', async () => {
    const ps = session('ps1', '2026-11-28', { plannedMinutes: 75 });
    await PlannedSessionsRepo.put(ps);
    await saveSessionRoute(ps, routeFor('ps1'));
    expect(await PlannedSessionsRepo.getAll()).toEqual([ps]);
  });

  it('an error halfway through saving: all or nothing, the old route stays', async () => {
    const ps = session('ps1', '2026-11-28');
    const store = fakeStore([routeFor('ps1')], [ps]);
    store.fail = true;
    expect(await saveSessionRoute(ps, { ...routeFor('ps1'), style: 'adventure' }, store)).toBe(false);
    expect(await removeSessionRoute(ps, store)).toBe(false);
    expect(store.data).toEqual([routeFor('ps1')]);
  });

  it('a training the planning removed: its route goes along at the next write', async () => {
    const a = session('psA', '2026-11-26');
    const b = session('psB', '2026-11-28');
    const store = fakeStore([routeFor('psA')], [b]);
    expect(await saveSessionRoute(b, routeFor('psB'), store)).toBe(true);
    expect((store.data as SessionRoute[]).map((r) => r.plannedSessionId)).toEqual(['psB']);
    expect(a.id).toBe('psA');
  });

  it('an orphan (route of a row that is gone) is no longer in the state on reading; the storage follows at the next write', async () => {
    const b = session('psB', '2026-11-28');
    const store = fakeStore([routeFor('psA'), routeFor('psB')], [b]);
    expect((await loadSessionRoutes(store)).map((r) => r.plannedSessionId)).toEqual(['psB']);
    // Reading writes nothing; the orphan stays stored until the next write.
    expect((store.data as SessionRoute[]).map((r) => r.plannedSessionId)).toEqual(['psA', 'psB']);
    expect(await saveSessionRoute(b, routeFor('psB'), store)).toBe(true);
    expect((store.data as SessionRoute[]).map((r) => r.plannedSessionId)).toEqual(['psB']);
    // If the list of trainings cannot be read, everything stays.
    const blind = { ...fakeStore([routeFor('psA')]), sessions: async () => { throw new Error('weg'); } };
    expect((await loadSessionRoutes(blind)).map((r) => r.plannedSessionId)).toEqual(['psA']);
  });

  it('a log is never touched by cleaning up', async () => {
    const { SessionLogsRepo } = await import('../core/database');
    const before = await SessionLogsRepo.getAll();
    await loadSessionRoutes();
    expect(await SessionLogsRepo.getAll()).toEqual(before);
  });

  it('a broken route is not kept', async () => {
    const ps = session('ps1', '2026-11-28');
    const store = fakeStore([], [ps]);
    expect(await saveSessionRoute(ps, { ...routeFor('ps1'), points: [points[0]] }, store)).toBe(false);
    expect(await saveSessionRoute(ps, { ...routeFor('ps1'), points: Array.from({ length: 801 }, () => points[0]) }, store)).toBe(false);
    expect(store.data).toEqual([]);
  });
});

describe('migratie', () => {
  it('without a field: nothing read, nothing skipped; a broken route drops out and is counted', () => {
    expect(migrateSessionRoutes(undefined)).toEqual({ list: undefined, skipped: 0 });
    expect(migrateSessionRoutes({ a: 1 })).toEqual({ list: undefined, skipped: 1 });
    const good = routeFor('ps1');
    const read = migrateSessionRoutes([good, { ...good, plannedSessionId: '' }, { ...good, source: 'garmin' }, { ...good }]);
    expect(read.list).toEqual([good]);
    expect(read.skipped).toBe(3);
  });
});

describe('export and import', () => {
  it('equal there and back: the route comes back with the same training', async () => {
    const ps = session('ps1', '2026-11-28');
    await PlannedSessionsRepo.put(ps);
    await saveSessionRoute(ps, routeFor('ps1'));
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(file.payload.sessionRoutes).toEqual([routeFor('ps1')]);
    await wipeAllData();
    const backup = await restore(file);
    expect(backup.skippedInvalid).toBe(0);
    expect(await loadSessionRoutes()).toEqual([routeFor('ps1')]);
    expect(await PlannedSessionsRepo.getAll()).toEqual([ps]);
    // Once more both ways: exactly the same file.
    const again = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(again.payload.sessionRoutes).toEqual(file.payload.sessionRoutes);
    expect(again.payload.plannedSessions).toEqual(file.payload.plannedSessions);
  });

  it('an old backup without the field reads equal and leaves the routes of the device', async () => {
    const ps = session('ps1', '2026-11-28');
    await PlannedSessionsRepo.put(ps);
    const old = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect('sessionRoutes' in old.payload).toBe(false);
    const read = normalizeBackupToCurrentModel(old);
    expect('sessionRoutes' in read).toBe(false);
    expect(read.skippedInvalid).toBe(0);
    await saveSessionRoute(ps, routeFor('ps1'));
    await restore(old);
    expect(await loadSessionRoutes()).toEqual([routeFor('ps1')]);
  });

  it('an import with a planning without that training: the route goes along', async () => {
    const other = session('ps9', '2026-11-29');
    await PlannedSessionsRepo.put(other);
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    await wipeAllData();
    const ps = session('ps1', '2026-11-28');
    await PlannedSessionsRepo.put(ps);
    await saveSessionRoute(ps, routeFor('ps1'));
    await restore(file);
    expect(await PlannedSessionsRepo.getAll()).toEqual([other]);
    expect(await MetaRepo.get(SESSION_ROUTES_KEY)).toEqual([]);
  });
});
