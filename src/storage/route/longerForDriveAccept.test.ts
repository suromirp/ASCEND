// Akkoord on "Maak hem langer en rijd" through the real commitPlanChange writes only the length
// and lock of that one row, on the same day and not as moved. Undo restores it. useCallback
// returns the function itself here, so the hook runs without a screen. Test data is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useCallback: <T,>(fn: T) => fn, useMemo: <T,>(fn: () => T) => fn() }));
vi.mock('../../utils/flipDom', () => ({ armFlip: () => undefined, disarmFlip: () => undefined }));

import { wipeAllData, seedIfEmpty, PlannedSessionsRepo } from '../core/database';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { usePlanChangeActions } from '../../state/planChangeActions';
import { longerForDriveProposal, type LongerForDriveOffer } from '../../engine/route/longerForDrive';
import { deriveSessionStatus } from '../../engine/history/sessionStatus';
import type { PlannedSession } from '../../models/training';
import type { RecentPlanChange } from '../../models/planChange';

const TODAY = '2027-03-26';
const row = (id: string, scheduledDate: string): PlannedSession => ({ id, templateId: 'tpl_mountain_hike', scheduledDate, weekStartDate: '2027-03-22', status: 'planned', order: 0 });
const OFFER: LongerForDriveOffer = { id: 'longer:hike', sessionId: 'hike', date: '2027-03-27', fromMinutes: 60, toMinutes: 90, spot: { name: 'Nepberg', minutes: 30 } as LongerForDriveOffer['spot'], factor: 3 };

function useFlow() {
  const box: { change: RecentPlanChange | null } = { change: null };
  const setRecentChange = (v: RecentPlanChange | null | ((p: RecentPlanChange | null) => RecentPlanChange | null)) => { box.change = typeof v === 'function' ? v(box.change) : v; };
  const actions = usePlanChangeActions({ setGoalEngineConfig: () => undefined, setSettings: () => undefined, setRecentChange, recentChange: null, setAdviceResponses: () => undefined, refresh: async () => undefined });
  return { actions, change: () => box.change };
}

describe('Akkoord on Maak hem langer en rijd', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
    await wipeAllData();
    await seedIfEmpty({ withProgram: false });
    for (const s of [row('hike', '2027-03-27'), row('other', '2027-03-28')]) await PlannedSessionsRepo.put(s);
  });
  afterEach(() => vi.useRealTimers());

  it('writes the length and the lock on the same day; Ongedaan maken puts it back', async () => {
    const before = await PlannedSessionsRepo.getAll();
    const { actions, change } = useFlow();
    expect(await actions.commitPlanChange(longerForDriveProposal(OFFER, `${TODAY}T10:00:00.000Z`, 'pc_langer'), 'Langer voor de rit')).toBe(true);
    // The notice names the new length, never "0 trainingen aangepast".
    expect(change()?.lines).toHaveLength(1);
    expect(change()?.lines[0]).toMatch(/→ 90 minuten$/);
    const after = await PlannedSessionsRepo.getAll();
    const hike = after.find((s) => s.id === 'hike')!;
    expect(hike).toMatchObject({ scheduledDate: '2027-03-27', status: 'planned', plannedMinutes: 90, lock: { by: 'proposal', proposalId: 'pc_langer' } });
    expect(hike.movedFromDate).toBeUndefined();
    expect(deriveSessionStatus(hike, []).wasMoved).toBe(false);
    expect(after.find((s) => s.id === 'other')).toEqual(before.find((s) => s.id === 'other'));

    await undoPlanChangeNow(change()!);
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === 'hike')).toEqual(before.find((s) => s.id === 'hike'));
  });
});
