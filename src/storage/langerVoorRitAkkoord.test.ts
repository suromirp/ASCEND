// I-185 in de opslag: Akkoord op Maak hem langer en rijd loopt door de echte commitPlanChange (state/planChangeActions.ts)
// en schrijft alleen de lengte en het slot van het voorstel op die ene rij, op dezelfde dag en niet als verplaatst.
// Ongedaan maken uit de melding zet de rij terug zoals hij was. useCallback geeft hier de functie zelf terug, zodat de
// hook zonder scherm draait. Testdata is nagemaakt.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useCallback: <T,>(fn: T) => fn, useMemo: <T,>(fn: () => T) => fn() }));
vi.mock('../utils/flipDom', () => ({ armFlip: () => undefined, disarmFlip: () => undefined }));

import { wipeAllData, seedIfEmpty, PlannedSessionsRepo } from './database';
import { undoPlanChangeNow } from './undoPlanChange';
import { usePlanChangeActions } from '../state/planChangeActions';
import { longerForDriveProposal, type LongerForDriveOffer } from '../engine/longerForDrive';
import { deriveSessionStatus } from '../engine/sessionStatus';
import type { PlannedSession } from '../models/training';
import type { RecentPlanChange } from '../models/planChange';

const TODAY = '2027-03-26';
const row = (id: string, scheduledDate: string): PlannedSession => ({ id, templateId: 'tpl_mountain_hike', scheduledDate, weekStartDate: '2027-03-22', status: 'planned', order: 0 });
const OFFER: LongerForDriveOffer = { id: 'longer:hike', sessionId: 'hike', date: '2027-03-27', fromMinutes: 60, toMinutes: 90, spot: { name: 'Nepberg', minutes: 30 } as LongerForDriveOffer['spot'], factor: 3 };

function useFlow() {
  const box: { change: RecentPlanChange | null } = { change: null };
  const setRecentChange = (v: RecentPlanChange | null | ((p: RecentPlanChange | null) => RecentPlanChange | null)) => { box.change = typeof v === 'function' ? v(box.change) : v; };
  const actions = usePlanChangeActions({ setGoalEngineConfig: () => undefined, setSettings: () => undefined, setRecentChange, recentChange: null, setAdviceResponses: () => undefined, refresh: async () => undefined });
  return { actions, change: () => box.change };
}

describe('Akkoord op Maak hem langer en rijd', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
    await wipeAllData();
    await seedIfEmpty({ withProgram: false });
    for (const s of [row('hike', '2027-03-27'), row('other', '2027-03-28')]) await PlannedSessionsRepo.put(s);
  });
  afterEach(() => vi.useRealTimers());

  it('schrijft de lengte en het slot op dezelfde dag; Ongedaan maken zet hem terug', async () => {
    const before = await PlannedSessionsRepo.getAll();
    const { actions, change } = useFlow();
    expect(await actions.commitPlanChange(longerForDriveProposal(OFFER, `${TODAY}T10:00:00.000Z`, 'pc_langer'), 'Langer voor de rit')).toBe(true);
    // De melding noemt de nieuwe lengte, nooit "0 trainingen aangepast" (Lookout, 29 november).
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
