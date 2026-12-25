import { describe, expect, it } from 'vitest';
import type { HealthSample, Workout } from '@capgo/capacitor-health';
import {
  HEALTH_CONNECT_ADAPTER_ID,
  HealthConnectError,
  createHealthConnectAdapter,
  distanceOf,
  healthConnectErrorOf,
  localStart,
  mapHealthBody,
  mapHealthRecovery,
  mapHealthWorkout,
  rangeBounds,
  type HealthConnectPort,
} from './healthConnect';

// Made-up trainings and nights, in local time, so that the test says the same in every time zone.
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m).toISOString();

function workout(extra: Partial<Workout> = {}): Workout {
  return { workoutType: 'running', duration: 40 * 60, startDate: at(20, 7, 30), endDate: at(20, 8, 10), platformId: 'p1', sourceId: 'com.example.watch', ...extra };
}

function sample(dataType: HealthSample['dataType'], value: number, start: string, end = start, extra: Partial<HealthSample> = {}): HealthSample {
  return { dataType, value, unit: 'count', startDate: start, endDate: end, ...extra };
}

describe('a training from Health Connect', () => {
  it('becomes the normal shape, with the source health-connect', () => {
    expect(mapHealthWorkout(workout({ totalDistance: 6400 }))).toEqual({
      externalId: 'health-connect:p1',
      source: 'health-connect',
      start: '2026-10-20T07:30:00',
      kind: 'run',
      durationSec: 2400,
      distanceM: 6400,
      treadmill: false,
    });
  });

  it('knows treadmill, walking, cycling, strength and the sports that can count', () => {
    expect(mapHealthWorkout(workout({ workoutType: 'runningTreadmill' }))?.treadmill).toBe(true);
    expect(mapHealthWorkout(workout({ workoutType: 'hiking' }))?.kind).toBe('hike');
    expect(mapHealthWorkout(workout({ workoutType: 'walking' }))?.kind).toBe('hike');
    expect(mapHealthWorkout(workout({ workoutType: 'cycling' }))?.kind).toBe('ride');
    expect(mapHealthWorkout(workout({ workoutType: 'bikingStationary' }))).toMatchObject({ kind: 'ride', treadmill: true });
    expect(mapHealthWorkout(workout({ workoutType: 'strengthTraining' }))).toMatchObject({ kind: 'strength', treadmill: false });
    expect(mapHealthWorkout(workout({ workoutType: 'swimmingPool' }))).toMatchObject({ kind: 'other', countedSport: 'swimming' });
    expect(mapHealthWorkout(workout({ workoutType: 'tableTennis' }))).toMatchObject({ kind: 'other', otherType: 'tableTennis' });
    const unknown = mapHealthWorkout(workout({ workoutType: 'other' }));
    expect(unknown?.kind).toBe('other');
    expect(unknown?.otherType).toBeUndefined();
  });

  it('without duration, without a valid start or with a nonsense distance: none or less', () => {
    expect(mapHealthWorkout(workout({ duration: 0 }))).toBeUndefined();
    expect(mapHealthWorkout(workout({ startDate: 'kapot' }))).toBeUndefined();
    expect(mapHealthWorkout(workout({ totalDistance: 900_000 }))?.distanceM).toBeUndefined();
  });

  it('without its own id an id from the start', () => {
    expect(mapHealthWorkout(workout({ platformId: undefined }))?.externalId).toBe(`${HEALTH_CONNECT_ADAPTER_ID}:${at(20, 7, 30)}`);
  });

  it('the distance comes from the distances of the same source within the training', () => {
    const w = workout();
    const samples = [
      sample('distance', 3000, at(20, 7, 30), at(20, 7, 50), { sourceId: 'com.example.watch' }),
      sample('distance', 3100, at(20, 7, 50), at(20, 8, 10), { sourceId: 'com.example.watch' }),
      // The phone in a pocket counts too, under another source: not twice.
      sample('distance', 6000, at(20, 7, 30), at(20, 8, 10), { sourceId: 'com.example.phone' }),
      // Outside the training.
      sample('distance', 900, at(20, 12, 0), at(20, 12, 10), { sourceId: 'com.example.watch' }),
    ];
    expect(distanceOf(w, samples)).toBe(6100);
    expect(distanceOf(workout({ sourceId: undefined }), samples)).toBeUndefined();
    expect(mapHealthWorkout(w, samples)?.distanceM).toBe(6100);
  });

  it('the local time of a moment, without a zone', () => {
    expect(localStart(at(3, 6, 5))).toBe('2026-10-03T06:05:00');
    expect(localStart('geen tijd')).toBeUndefined();
  });
});

describe('mornings from Health Connect', () => {
  it('sleep on the day you woke up, with resting heart rate and HRV of that day', () => {
    const sleep = [sample('sleep', 450, at(19, 23, 0), at(20, 6, 30))];
    const rhr = [sample('restingHeartRate', 49, at(20, 6, 0)), sample('restingHeartRate', 48, at(20, 9, 0))];
    const hrv = [sample('heartRateVariability', 61.24, at(20, 6, 0))];
    expect(mapHealthRecovery({ sleep, restingHeartRate: rhr, heartRateVariability: hrv })).toEqual([
      { id: 'health-connect:2026-10-20', date: '2026-10-20', source: 'health-connect', sleepMinutes: 450, restingHeartRate: 48, hrv: 61.2 },
    ]);
  });

  it('with sleep stages counts only real sleep, and takes the longest per night', () => {
    const night = sample('sleep', 480, at(19, 22, 30), at(20, 6, 30), {
      stages: [
        { startDate: at(19, 22, 30), endDate: at(20, 2, 30), stage: 'light', durationMinutes: 240 },
        { startDate: at(20, 2, 30), endDate: at(20, 3, 0), stage: 'awake', durationMinutes: 30 },
        { startDate: at(20, 3, 0), endDate: at(20, 6, 30), stage: 'deep', durationMinutes: 210 },
      ],
    });
    const nap = sample('sleep', 30, at(20, 14, 0), at(20, 14, 30));
    expect(mapHealthRecovery({ sleep: [nap, night] })[0].sleepMinutes).toBe(450);
  });

  it('a number outside what a body can do drops out, the rest of the day stays', () => {
    const out = mapHealthRecovery({ restingHeartRate: [sample('restingHeartRate', 400, at(21, 6))], heartRateVariability: [sample('heartRateVariability', 55, at(21, 6))] });
    expect(out).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', hrv: 55 }]);
    expect(mapHealthRecovery({ restingHeartRate: [sample('restingHeartRate', 400, at(21, 6))] })).toEqual([]);
  });
});

describe('the range and the errors', () => {
  it('from midnight to now at most: today does not count as past yet', () => {
    const now = new Date(2026, 9, 22, 10, 15);
    const b = rangeBounds({ from: '2026-10-15', to: '2026-10-23' }, now);
    expect(b.from).toBe(new Date(2026, 9, 15).toISOString());
    expect(b.to).toBe(now.toISOString());
    expect(rangeBounds({ from: '2026-10-15', to: '2026-10-18' }, now).to).toBe(new Date(2026, 9, 18).toISOString());
  });

  it('a refused permission, a time-out and the rest each become their own kind of error', () => {
    expect(healthConnectErrorOf(new Error('SecurityException: Caller doesn\'t have android.permission.health.READ_EXERCISE')).kind).toBe('denied');
    expect(healthConnectErrorOf(Object.assign(new Error('Het duurde te lang.'), { name: 'TimeoutError' })).kind).toBe('timeout');
    expect(healthConnectErrorOf(new Error('Rate limited request quota has been exceeded')).kind).toBe('failed');
    const own = new HealthConnectError('not-installed');
    expect(healthConnectErrorOf(own)).toBe(own);
    expect(own.message).toMatch(/Play Store/);
  });
});

describe('weight from Health Connect', () => {
  it('per day the first weigh-in, within 30 to 250 kg, with the fat percentage of that day', () => {
    expect(
      mapHealthBody({
        weight: [sample('weight', 83.6, at(20, 21)), sample('weight', 82.4, at(20, 7)), sample('weight', 400, at(21, 6)), sample('weight', 82.2, at(21, 7)), sample('weight', 20, at(22, 7))],
        bodyFat: [sample('bodyFat', 18.4, at(20, 7)), sample('bodyFat', 19, at(20, 21)), sample('bodyFat', 75, at(21, 7)), sample('bodyFat', 17, at(23, 7))],
      }),
    ).toEqual([
      { id: 'health-connect:2026-10-20', date: '2026-10-20', source: 'health-connect', weightKg: 82.4, bodyFatPct: 18.4 },
      { id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', weightKg: 82.2 },
    ]);
  });
});

describe('the adapter', () => {
  function port(over: Partial<HealthConnectPort> = {}): HealthConnectPort {
    return {
      inApp: true,
      availability: async () => 'ready',
      granted: async () => ['workouts', 'distance', 'sleep', 'restingHeartRate', 'heartRateVariability'],
      request: async () => [],
      workouts: async () => [workout(), workout({ platformId: 'p1' }), workout({ platformId: 'p2', workoutType: 'hiking', startDate: at(21, 9), endDate: at(21, 12), duration: 3 * 3600 })],
      samples: async (kind) => (kind === 'restingHeartRate' ? [sample('restingHeartRate', 50, at(21, 6))] : []),
      openSettings: async () => undefined,
      ...over,
    };
  }
  const range = { from: '2026-10-15', to: '2026-10-23' };
  const now = new Date(2026, 9, 22, 10);

  it('fills the same shapes as every other source, without duplicate ids', async () => {
    const adapter = createHealthConnectAdapter(port(), { now: () => now });
    expect(adapter.id).toBe(HEALTH_CONNECT_ADAPTER_ID);
    expect(adapter.isConnected()).toBe(true);
    const acts = await adapter.fetchExternalActivities!(range);
    expect(acts.map((a) => a.externalId)).toEqual(['health-connect:p1', 'health-connect:p2']);
    expect(await adapter.fetchRecoveryMetrics!(range)).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', restingHeartRate: 50 }]);
  });

  it('a training that is not over yet is not included', async () => {
    const running = workout({ platformId: 'p9', startDate: at(22, 9, 45), endDate: at(22, 10, 30) });
    const adapter = createHealthConnectAdapter(port({ workouts: async () => [running] }), { now: () => now });
    expect(await adapter.fetchExternalActivities!(range)).toEqual([]);
  });

  it('asks only for what is allowed', async () => {
    const asked: string[] = [];
    const adapter = createHealthConnectAdapter(
      port({
        granted: async () => ['sleep'],
        workouts: async () => {
          asked.push('workouts');
          return [];
        },
        samples: async (kind) => {
          asked.push(kind);
          return [];
        },
      }),
      { now: () => now },
    );
    expect(await adapter.fetchExternalActivities!(range)).toEqual([]);
    await adapter.fetchRecoveryMetrics!(range);
    expect(asked).toEqual(['sleep']);
  });

  it('weight and fat percentage as BodyMetric, only with permission for weight', async () => {
    const samples: HealthConnectPort['samples'] = async (kind) =>
      kind === 'weight' ? [sample('weight', 82.4, at(21, 7))] : kind === 'bodyFat' ? [sample('bodyFat', 18.4, at(21, 7))] : [];
    const withWeight = createHealthConnectAdapter(port({ granted: async () => ['weight', 'bodyFat'], samples }), { now: () => now });
    expect(await withWeight.fetchBodyMetrics!(range)).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', weightKg: 82.4, bodyFatPct: 18.4 }]);
    const asked: string[] = [];
    const without = createHealthConnectAdapter(port({ granted: async () => ['bodyFat'], samples: async (kind) => (asked.push(kind), []) }), { now: () => now });
    expect(await without.fetchBodyMetrics!(range)).toEqual([]);
    expect(asked).toEqual([]);
  });

  it('not in the app: not connected and nothing to fetch', async () => {
    const adapter = createHealthConnectAdapter(port({ inApp: false }), { now: () => now });
    expect(adapter.isConnected()).toBe(false);
    await expect(adapter.fetchExternalActivities!(range)).rejects.toMatchObject({ kind: 'web' });
  });
});
