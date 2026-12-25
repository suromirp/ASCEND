import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { wipeAllData, seedIfEmpty, SettingsRepo, PlanChangeProposalsRepo } from '../core/database';
import { undoReentryNow } from './reentryUndo';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { addDays } from '../../utils/dates';

// Restoring a reentry is itself in the log of changes, and Ongedaan maken points at that line.
const TODAY = '2026-10-21';

describe('restoring the gentler return in the log', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
  });
  afterEach(() => vi.useRealTimers());

  it('restoring writes its own line; Ongedaan maken refers to it and puts the return back', async () => {
    const week = { from: TODAY, until: addDays(TODAY, 6), factor: 0.75 };
    await SettingsRepo.set({ reentryWeeks: [week] });

    const out = await undoReentryNow(TODAY);
    expect(out.settings.reentryWeeks).toEqual([]);
    expect((await SettingsRepo.get()).reentryWeeks).toEqual([]);
    expect(out.record).toMatchObject({ trigger: 'reentry_planned', issue: 'Rustiger instap teruggezet', resolution: 'accepted' });
    expect((await PlanChangeProposalsRepo.getAll()).map((p) => p.id)).toContain(out.record!.id);

    await undoPlanChangeNow({ id: out.record!.id, trigger: 'reentry_planned', title: 'Rustiger instap teruggezet', lines: [], why: '', before: [], addedIds: [], settingsBefore: { reentryWeeks: out.before }, createdAt: new Date().toISOString() });
    expect((await SettingsRepo.get()).reentryWeeks).toEqual([week]);
    const log = await PlanChangeProposalsRepo.getAll();
    const revert = log.find((p) => p.revertsProposalId)!;
    expect(revert.issue).toBe('Ongedaan gemaakt: Rustiger instap teruggezet');
    // The reference points at a line that exists.
    expect(log.some((p) => p.id === revert.revertsProposalId)).toBe(true);
  });

  it('a return that is already gone: nothing in the log', async () => {
    const out = await undoReentryNow(TODAY);
    expect(out.record).toBeUndefined();
    expect(await PlanChangeProposalsRepo.getAll()).toEqual([]);
  });
});
