// Made-up test runs, races and hard ordinary runs for the threshold heart rate. No real person.

import type { StreamSet } from '../../models/activityDetail';
import type { RunKm } from '../../models/runDetail';
import type { SessionLog } from '../../models/training';

interface RunSpec {
  km: number;
  sec: number;
  /** Per kilometre, or one number for all. */
  hr: number | number[];
  templateId?: string;
  strap?: boolean;
  /** `null`: unknown. */
  tempC?: number | null;
  rpe?: number;
  /** `null`: unknown. */
  climbM?: number | null;
  extra?: Partial<SessionLog>;
}

function flatRun(id: string, date: string, o: RunSpec): SessionLog {
  const secKm = o.sec / o.km;
  const kms: RunKm[] = Array.from({ length: Math.floor(o.km) }, (_, i) => ({
    index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: secKm, paceSecKm: secKm, hrAvg: Array.isArray(o.hr) ? o.hr[i] : o.hr,
  }));
  const minutes = o.sec / 60;
  return {
    id, templateId: o.templateId ?? 'tpl_easy_run', type: 'cardio', sport: 'running', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: minutes, source: 'manual',
    cardioData: { durationMinutes: minutes, distanceKm: o.km, source: 'manual', ...(o.climbM === null ? {} : { elevationGainM: o.climbM ?? 0 }) },
    detail: { version: 1, quality: { ...(o.strap === false ? {} : { chestStrapSeen: true }) }, ...(o.tempC === null ? {} : { conditions: { tempC: o.tempC ?? 12 } }) },
    runDetail: {
      version: 1, wholeKm: o.km, wholeMinutes: minutes, builtAt: `${date}T11:00:00.000Z`, totalM: o.km * 1000, movingSec: o.sec, pauseSec: 0, kms,
      line: { n: 2, distM: [0, o.km * 1000], timeSec: [0, o.sec], paceSecKm: [secKm, secKm], hr: [150, 170], altitudeM: [0, 0] },
      ...(o.km === 5 ? { bestFive: { startM: 0, endM: 5000, startSec: 0, sec: o.sec, kms } } : {}),
    },
    ...(o.rpe !== undefined ? { rpe: o.rpe } : {}),
    ...o.extra,
  } as unknown as SessionLog;
}

/** A test of 5 km in 25 minutes; the threshold it gives is 98 percent of `hr`. */
export const testRun = (id: string, date: string, hr: number, over: Partial<RunSpec> = {}) => flatRun(id, date, { km: 5, sec: 1500, hr, templateId: 'tpl_test_run', ...over });

/** A race of 10 km in 52 minutes, all out: as fast as a test in 25 minutes predicts. */
export const raceRun = (id: string, date: string, over: Partial<RunSpec> = {}) => flatRun(id, date, { km: 10, sec: 3120, hr: 170, templateId: 'tpl_race', rpe: 9, ...over });

/** An ordinary run of 45 minutes. */
export const steadyRun = (id: string, date: string, hr: number, over: Partial<RunSpec> = {}) => flatRun(id, date, { km: 9, sec: 2700, hr, ...over });

/** One reading per second at an even pace. */
export function evenStreams(sec: number, km: number, hr: (t: number) => number | null, o: { strap?: boolean; rrMs?: number[] } = {}): StreamSet {
  const timeSec = Array.from({ length: sec + 1 }, (_, i) => i);
  return {
    timeSec, distanceM: timeSec.map((t) => (t / sec) * km * 1000), heartRate: timeSec.map(hr),
    ...(o.strap === false ? {} : { stanceBalanceLeftPct: timeSec.map(() => 50) }),
    ...(o.rrMs ? { rrMs: o.rrMs } : {}),
  };
}
