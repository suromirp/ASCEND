import { beforeEach, describe, expect, it } from 'vitest';
import { MetaRepo, RecoveryMetricsRepo, wipeAllData } from '../core/database';
import { saveConnection, setAutoTick, setWatchUse } from './externalActivities';
import { HEALTH_CONNECT_KEY, disableHealthConnect } from './healthConnect';
import { dismissSourceSilence, readSourceSilence, readWatchLink } from './sourceWatch';
import { briefing, missionButton } from '../../engine/today/briefing/briefing';
import { resolveWatchModel } from '../../engine/integrations/watchFields';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SessionLog } from '../../models/training';
import { addDays, todayISO } from '../../utils/dates';

// A made-up link and mornings: no network, no real key.
const today = todayISO();

beforeEach(async () => {
  await wipeAllData();
  await saveConnection({ athleteId: 'i12345', apiKey: 'geheime-sleutel-0123' });
  await MetaRepo.set('watchActivities', { fetchedAt: new Date().toISOString(), activities: [], history: [] });
  const mornings = [10, 9, 8, 7, 6, 5, 4].map((n) => ({ id: `intervals.icu:${addDays(today, -n)}`, date: addDays(today, -n), source: 'import' as const, restingHeartRate: 50 }));
  await RecoveryMetricsRepo.putAll(mornings);
});

describe('source watching in the storage', () => {
  it('sees that the mornings stop and hides it after Begrepen', async () => {
    const silence = await readSourceSilence([], {}, today);
    expect(silence?.kind).toBe('mornings');
    await dismissSourceSilence(silence!);
    expect(await readSourceSilence([], {}, today)).toBeUndefined();
  });

  it('says nothing when the setting is off or there is no connection', async () => {
    expect(await readSourceSilence([], { watchSilence: false }, today)).toBeUndefined();
    await MetaRepo.set('intervalsIcuConnection', null);
    expect(await readSourceSilence([], {}, today)).toBeUndefined();
  });

  it('gives no warning for a source that was never connected, even with old data from it', async () => {
    await wipeAllData();
    const old = [10, 9, 8, 7, 6, 5, 4].map((n) => ({ id: `health-connect:${addDays(today, -n)}`, date: addDays(today, -n), source: 'health-connect' as const, restingHeartRate: 50 }));
    await RecoveryMetricsRepo.putAll(old);
    expect(await readSourceSilence([], {}, today)).toBeUndefined();
    // With a working link to another source, the old Health Connect mornings still say nothing.
    await saveConnection({ athleteId: 'i12345', apiKey: 'geheime-sleutel-0123' });
    await MetaRepo.set('watchActivities', { fetchedAt: new Date().toISOString(), activities: [], history: [] });
    expect(await readSourceSilence([], {}, today)).toBeUndefined();
  });
});

describe('Health Connect as the link of the Briefing', () => {
  const run = (daysAgo: number, over: Record<string, unknown> = {}) => ({ externalId: `health-connect:r${daysAgo}`, source: 'health-connect', start: `${addDays(today, -daysAgo)}T08:00:00`, kind: 'run', durationSec: 2400, treadmill: false, ...over });
  const health = (over: Record<string, unknown> = {}) => MetaRepo.set(HEALTH_CONNECT_KEY, { enabled: true, granted: ['workouts', 'distance'], fetchedAt: new Date().toISOString(), activities: [run(2)], ...over });
  const typed = (daysAgo: number) => ({ id: `l${daysAgo}`, templateId: 'tpl_easy_run', type: 'cardio', source: 'manual', completedDate: addDays(today, -daysAgo), completedAt: `${addDays(today, -daysAgo)}T09:00:00.000Z`, durationMinutes: 40 }) as unknown as SessionLog;
  const templates = buildDefaultProgramData().templates;
  const button = async (logs: SessionLog[] = [], id = 'tpl_easy_run') => {
    const template = templates.find((t) => t.id === id)!;
    const { link, source } = await readWatchLink(logs, today);
    return missionButton({ template, logs, watchLink: link, watchSource: source });
  };

  beforeEach(async () => {
    await wipeAllData();
  });

  it('with only Health Connect, a run ticks itself off and the button says Briefing', async () => {
    expect(await button()).toBe('done');
    await health();
    expect(await button()).toBe('briefing');
  });

  it('an older run from Health Connect in the logbook is enough', async () => {
    await health({ activities: [] });
    expect(await button()).toBe('done');
    expect(await button([{ ...typed(12), source: 'health-connect', externalId: 'health-connect:old' }])).toBe('briefing');
    expect(await button([{ ...typed(12), sport: 'cycling', source: 'health-connect', externalId: 'health-connect:ride' }])).toBe('done');
  });

  it('stays Gedaan when nothing can come in: off, no permission, not on the phone, or never a training on foot', async () => {
    await health({ enabled: false });
    expect(await button()).toBe('done');
    await health({ granted: ['sleep', 'weight'] });
    expect(await button()).toBe('done');
    for (const kind of ['web', 'denied', 'not-installed', 'needs-update']) {
      await health({ lastError: { kind, message: 'x' } });
      expect(await button()).toBe('done');
    }
    await health({ activities: [run(2, { kind: 'strength' })] });
    expect(await button()).toBe('done');
  });

  it('one failed round does not take the link away, two days without a good round do', async () => {
    const lastError = { kind: 'timeout', message: 'x' };
    await health({ lastError });
    expect(await button()).toBe('briefing');
    await health({ lastError, fetchedAt: `${addDays(today, -2)}T12:00:00.000Z` });
    expect(await button()).toBe('done');
    await health({ lastError, fetchedAt: undefined });
    expect(await button()).toBe('done');
  });

  it('a walk counts for a hike and not for a run, because a phone records walks without a watch', async () => {
    await health({ activities: [run(1, { kind: 'hike' }), run(3, { kind: 'hike' })] });
    expect(await button()).toBe('done');
    expect(await button([typed(5), typed(4), typed(2)])).toBe('done');
    expect(await button([], 'tpl_ruck_walk')).toBe('briefing');
    await health();
    expect(await button([], 'tpl_ruck_walk')).toBe('done');
  });

  it('switching Health Connect off gives Gedaan again', async () => {
    await health();
    await disableHealthConnect();
    expect(await button([{ ...typed(12), source: 'health-connect', externalId: 'health-connect:old' }])).toBe('done');
  });

  it('follows the switches of ticking off', async () => {
    await health();
    await setAutoTick(false);
    expect(await button()).toBe('done');
    await setAutoTick(true);
    await setWatchUse({ activities: false });
    expect(await button()).toBe('done');
  });

  it('goes back to Gedaan when Health Connect goes silent, without a warning on Vandaag', async () => {
    await health({ activities: [run(6)] });
    const logs = [typed(4), typed(2)];
    expect(await button(logs)).toBe('done');
    expect(await readSourceSilence(logs, {}, today)).toBeUndefined();
  });

  it('only trainings of the same sport typed in make Health Connect silent, and without a sentence', async () => {
    await health({ activities: [run(6), run(1, { kind: 'hike' })] });
    const other = [{ ...typed(4), sport: 'hiking' as const }, { ...typed(2), templateId: 'custom_padel', customSport: 'custom_padel' }];
    expect(await button(other)).toBe('briefing');
    const logs = [typed(4), typed(2)];
    const state = async () => {
      const { link, source } = await readWatchLink(logs, today);
      return briefing({ template: templates.find((t) => t.id === 'tpl_easy_run')!, date: today, now: new Date(), logs, watchLink: link, watchSource: source, routeOn: false, weatherOn: false, clothingOn: false, fuelOn: false, watch: { showStatus: false, fieldsShown: false, model: resolveWatchModel(undefined), store: undefined, hasZonesNote: false, brand: 'garmin' } })?.state;
    };
    expect(await state()).toEqual({ kind: 'manual', reason: 'silent' });
    await saveConnection({ athleteId: 'i12345', apiKey: 'geheime-sleutel-0123' });
    await MetaRepo.set('watchActivities', { fetchedAt: new Date().toISOString(), activities: [run(12, { externalId: 'intervals.icu:i12', source: 'garmin' })], history: [] });
    expect(await state()).toEqual({ kind: 'manual', reason: 'silent' });
  });

  it('another sport typed in does not make it silent with intervals.icu linked too, stale or fresh', async () => {
    await saveConnection({ athleteId: 'i12345', apiKey: 'geheime-sleutel-0123' });
    await health({ activities: [run(4), run(1, { kind: 'hike' })] });
    const other = [3, 2].map((n) => ({ ...typed(n), templateId: 'custom_padel', customSport: 'custom_padel' }));
    for (const fetchedAt of [`${addDays(today, -10)}T12:00:00.000Z`, new Date().toISOString()]) {
      await MetaRepo.set('watchActivities', { fetchedAt, activities: [run(12, { externalId: 'intervals.icu:i12', source: 'garmin' })], history: [] });
      expect(await button(other)).toBe('briefing');
    }
  });

  it('next to a silent intervals.icu, a run from Health Connect keeps the Briefing and the warning stays', async () => {
    await saveConnection({ athleteId: 'i12345', apiKey: 'geheime-sleutel-0123' });
    await MetaRepo.set('watchActivities', { fetchedAt: new Date().toISOString(), activities: [run(7, { externalId: 'intervals.icu:i7', source: 'garmin' })], history: [] });
    const logs = [typed(5), typed(4)];
    expect(await button(logs)).toBe('done');
    await health({ activities: [run(1, { kind: 'hike' })] });
    expect(await button(logs)).toBe('done');
    await health({ activities: [run(1)] });
    expect(await button(logs)).toBe('briefing');
    expect((await readSourceSilence(logs, {}, today))?.kind).toBe('activities');
  });
});
