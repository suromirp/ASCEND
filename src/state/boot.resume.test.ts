import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
vi.mock('../storage/integrations/externalActivities', () => ({
  syncWatchActivities: vi.fn(async () => {
    calls.push('intervals');
  }),
}));
vi.mock('../storage/integrations/healthConnect', () => ({
  syncHealthConnect: vi.fn(async () => {
    calls.push('health');
    return { status: 'too-soon' };
  }),
}));

import { resumeSync } from './boot';
import { syncHealthConnect } from '../storage/integrations/healthConnect';

beforeEach(() => {
  calls.length = 0;
});

describe('back in the app', () => {
  it('looks at intervals.icu first and then at Health Connect, regardless of the tab', async () => {
    await resumeSync();
    expect(calls).toEqual(['intervals', 'health']);
  });

  it('never throws, also when Health Connect fails', async () => {
    vi.mocked(syncHealthConnect).mockRejectedValueOnce(new Error('kapot'));
    await expect(resumeSync()).resolves.toBeUndefined();
  });
});
