import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import { intensityMix } from '../goals/standing';
import { hardEffort } from '../integrations/activityFit';
import { effortMinutes } from '../week/weekEffort';
import { heartRateByDay } from './heartAnchors';

// At 150 a run was zone 3 with the threshold of 160, and is zone 2 with the 176 that came between the two runs.
const settings = {
  heartRate: { lthr: 176 },
  heartRateHistory: [
    { field: 'lthr' as const, value: 160, source: 'testloop' as const, changedOn: '2026-05-01' },
    { field: 'lthr' as const, value: 176, source: 'testloop' as const, changedOn: '2026-06-10', auto: true as const },
  ],
};
const run = (id: string, completedDate: string) => ({
  id, completedDate, templateId: 'tpl', type: 'cardio', sport: 'running', durationMinutes: 40, cardioData: { avgHeartRate: 150, durationMinutes: 40 },
  detail: { quality: { heartRateCoveragePct: 100 }, slices: [{ sec: 2400, distanceM: 7000, gainM: 0, lossM: 0, heartRate: 150 }] },
}) as unknown as SessionLog;
const logs = [run('old', '2026-06-01'), run('new', '2026-06-12')];
const hr = heartRateByDay(settings);

describe('runs of the past keep the zones of their own day', () => {
  it('in the minutes of a week and in the division of a month', () => {
    expect(effortMinutes(logs, new Map(), hr)).toEqual({ easy: 40, hard: 40, uncounted: 0 });
    expect(effortMinutes(logs, new Map(), settings.heartRate)).toEqual({ easy: 80, hard: 0, uncounted: 0 });
    expect(intensityMix(logs, [], '2026-06-15', hr).minutes).toEqual({ easy: 40, middle: 40, hard: 0 });
  });
  it('and in the question whether an easy run was too hard', () => {
    const at = (day: string) => hardEffort({ minutes: 40, avgHr: 150, day }, { hr });
    expect(at('2026-06-01')).toMatchObject({ by: 'hr', limit: 142 });
    expect(at('2026-06-12')).toBeUndefined();
  });
});
