import { beforeEach, describe, expect, it, vi } from 'vitest';

// Cleaning up double mornings always throws here: what stands around it may not fall over because of that.
vi.mock('../../engine/body/morningDouble', async (original) => ({
  ...(await original<typeof import('../../engine/body/morningDouble')>()),
  doubleMornings: () => {
    throw new Error('opruimen hapert');
  },
}));

import { RecoveryMetricsRepo, wipeAllData } from '../core/database';
import { clearConnection, getConnection, saveConnection } from '../integrations/externalActivities';
import { syncWellness, tidyDoubleMornings } from '../integrations/wellness';
import type { RecoveryMetric } from '../../models/metrics';

const TODAY = '2026-11-20';
const CONNECTION = { athleteId: 'i12345', apiKey: 'nagemaakte-sleutel-0123' };
const sourceless: RecoveryMetric = { id: 'import:2026-11-10', date: '2026-11-10', source: 'import', restingHeartRate: 58 };
const fetched: RecoveryMetric = { id: 'intervals.icu:2026-11-10', date: '2026-11-10', source: 'import', restingHeartRate: 50 };

beforeEach(async () => {
  await wipeAllData();
});

describe('a clean-up that falters', () => {
  it('the step itself throws and leaves storage the same', async () => {
    await RecoveryMetricsRepo.putAll([sourceless, fetched]);
    await expect(tidyDoubleMornings()).rejects.toThrow('opruimen hapert');
    expect(await RecoveryMetricsRepo.getAll()).toEqual([sourceless, fetched]);
  });

  it('disconnecting succeeds anyway: the key is gone and the morning without a source is still there', async () => {
    await saveConnection(CONNECTION);
    await RecoveryMetricsRepo.putAll([sourceless, fetched]);
    await expect(clearConnection()).resolves.toBeUndefined();
    expect(await getConnection()).toBeFalsy();
    expect((await RecoveryMetricsRepo.getAll()).map((m) => m.id)).toContain('import:2026-11-10');
  });

  it('a fetch round succeeds anyway', async () => {
    await RecoveryMetricsRepo.putAll([sourceless]);
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify([{ id: '2026-11-10', restingHR: 50 }]), { status: 200 })) as unknown as typeof fetch;
    expect(await syncWellness(CONNECTION, { fetchImpl, today: TODAY })).toMatchObject({ status: 'ok', days: 1 });
    expect((await RecoveryMetricsRepo.getAll()).map((m) => m.id).sort()).toEqual(['import:2026-11-10', 'intervals.icu:2026-11-10']);
  });
});
