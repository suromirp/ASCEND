import { describe, expect, it } from 'vitest';
import { INSIGHT_LIMIT_MS } from '../../engine/running/meaningCard';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import { SENSOR_BY_MS, sensorInTime } from './heartSensor';

const activity = { externalId: 'intervals-icu:i1' } as ExternalActivity;

describe('a recording that does not come never holds up the kilometres', () => {
  it('the wait ends before the screen gives up, and the download stops', async () => {
    expect(SENSOR_BY_MS).toBeLessThan(INSIGHT_LIMIT_MS);
    let stopped = false;
    const never = (_: unknown, signal?: AbortSignal) => new Promise<undefined>(() => signal?.addEventListener('abort', () => { stopped = true; }));
    const from = Date.now();
    expect(await sensorInTime({ fetchHeartSensor: never }, activity, from - SENSOR_BY_MS + 50)).toBeUndefined();
    expect(Date.now() - from).toBeLessThan(1000);
    expect(stopped).toBe(true);
  });
  it('after slow series it is not asked at all', async () => {
    let asked = 0;
    const fetchHeartSensor = async () => { asked++; return 'strap' as const; };
    expect(await sensorInTime({ fetchHeartSensor }, activity, Date.now() - SENSOR_BY_MS)).toBeUndefined();
    expect(asked).toBe(0);
    expect(await sensorInTime({ fetchHeartSensor }, activity, Date.now())).toBe('strap');
  });
});
