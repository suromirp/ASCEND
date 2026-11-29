import { beforeEach, describe, expect, it } from 'vitest';
import { ActivityStreamsRepo, SessionLogsRepo, SettingsRepo, wipeAllData } from './database';
import { attachHrTimeFromStreams, ensureHrTime, wantsHrTime } from './hrTime';
import { migrateLogHrTime } from './migrations';
import { packStreams } from '../engine/streamPack';
import { runDetailFingerprint } from '../engine/runDetail';
import type { StreamSet } from '../models/activityDetail';
import type { SessionLog } from '../models/training';

// Nagemaakt: 40 minuten, hartslag 140, één punt per seconde.
function run(withHr = true): StreamSet {
  const timeSec: number[] = [];
  const distanceM: number[] = [];
  const heartRate: number[] = [];
  for (let t = 0; t < 2400; t++) {
    timeSec.push(t);
    distanceM.push(3 * (t + 1));
    heartRate.push(140);
  }
  return withHr ? { timeSec, distanceM, heartRate } : { timeSec, distanceM };
}

const KM = 7.2;
const MINUTES = 40;
const log = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'log_h',
  templateId: 'tpl_easy_run',
  type: 'cardio',
  sport: 'running',
  completedDate: '2026-11-25',
  completedAt: '2026-11-25T08:00:00.000Z',
  variant: 'custom',
  durationMinutes: MINUTES,
  source: 'garmin',
  externalId: 'bron:h',
  cardioData: { durationMinutes: MINUTES, distanceKm: KM, avgHeartRate: 140, environment: 'outdoor', source: 'garmin' },
  ...over,
});
const keep = (set: StreamSet) => ActivityStreamsRepo.put(packStreams(set, { logId: 'log_h', externalId: 'bron:h', fetchedAt: '2026-11-25T09:00:00.000Z', wholeKm: KM, wholeMinutes: MINUTES })!);

describe('tijd per hartslag op het log', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('zet het één keer op een oudere training met een bewaarde reeks en raakt geen gemeten getal aan', async () => {
    await SessionLogsRepo.put(log());
    await keep(run());
    expect(await ensureHrTime({ today: '2026-11-29' })).toBe(true);
    const after = (await SessionLogsRepo.getAll())[0];
    expect(after.hrTime?.bins).toEqual([[140, 2399]]);
    expect({ ...after, hrTime: undefined }).toEqual({ ...log(), hrTime: undefined });
    expect(await ensureHrTime({ today: '2026-11-29' })).toBe(false);
    expect((await SessionLogsRepo.getAll())[0].hrTime).toEqual(after.hrTime);
  });

  it('een reeks zonder hartslag krijgt een vingerafdruk en wordt niet opnieuw gelezen', async () => {
    await SessionLogsRepo.put(log());
    await keep(run(false));
    expect(await ensureHrTime({ today: '2026-11-29' })).toBe(false);
    const after = (await SessionLogsRepo.getAll())[0];
    expect(after.hrTime).toBeUndefined();
    expect(after.hrTimeTried).toBe(runDetailFingerprint(KM, MINUTES));
    expect(wantsHrTime(after)).toBe(false);
  });

  it('een ander gat (Gat in je hartslag) leest het veld opnieuw uit de reeks, de rest van het log blijft', async () => {
    await SessionLogsRepo.put(log());
    // Een gat van 20 s halverwege: met 10 s telt het 10 s, met 30 s helemaal.
    const set = run();
    const gapped = { ...set, timeSec: set.timeSec.map((t) => (t >= 1200 ? t + 19 : t)) };
    await keep(gapped);
    expect(await ensureHrTime({ today: '2026-11-29' })).toBe(true);
    const first = (await SessionLogsRepo.getAll())[0];
    expect(first.hrTime?.bins).toEqual([[140, 2408]]);
    expect(first.hrTime).not.toHaveProperty('maxStepSec');
    await SettingsRepo.set({ hrTimeMaxGapSec: 30 });
    expect(await ensureHrTime({ today: '2026-11-29' })).toBe(true);
    const second = (await SessionLogsRepo.getAll())[0];
    expect(second.hrTime?.bins).toEqual([[140, 2418]]);
    expect(second.hrTime?.maxStepSec).toBe(30);
    expect({ ...second, hrTime: undefined }).toEqual({ ...log(), hrTime: undefined });
    expect(await ensureHrTime({ today: '2026-11-29' })).toBe(false);
  });

  it('schrijft een bestaand veld voor dezelfde totalen nooit over', async () => {
    const kept = { version: 1 as const, wholeKm: KM, wholeMinutes: MINUTES, builtAt: 'eerder', bins: [[150, 10]] as [number, number][] };
    await SessionLogsRepo.put(log({ hrTime: kept }));
    expect(await attachHrTimeFromStreams(log(), run())).toBe(false);
    expect((await SessionLogsRepo.getAll())[0].hrTime).toEqual(kept);
  });

  it('een ingekort log krijgt niets', () => {
    expect(wantsHrTime(log({ trim: {} as SessionLog['trim'] }))).toBe(false);
  });

  it('buiten de 12 weken niets', async () => {
    await SessionLogsRepo.put(log({ completedDate: '2026-06-01' }));
    await keep(run());
    expect(await ensureHrTime({ today: '2026-11-29' })).toBe(false);
  });
});

describe('migrateLogHrTime', () => {
  it('een log zonder veld blijft zoals het was', () => {
    expect(migrateLogHrTime(log())).toEqual(log());
  });
  it('een beschadigd veld valt weg, de rest blijft', () => {
    const bad = { ...log(), hrTime: { version: 1, bins: 'x' }, hrTimeTried: 42 } as unknown as SessionLog;
    expect(migrateLogHrTime(bad)).toEqual(log());
  });
  it('een heel veld komt mee door een back-up', () => {
    const hrTime = { version: 1 as const, wholeKm: KM, wholeMinutes: MINUTES, builtAt: '2026-11-25T09:00:00.000Z', bins: [[140, 2399]] as [number, number][] };
    expect(migrateLogHrTime(log({ hrTime }))).toEqual(log({ hrTime }));
  });
});
