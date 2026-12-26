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

  it('a return of three weeks stops from this week on, and what is over stays', async () => {
    const week = (from: string, factor: number) => ({ from, until: addDays(from, 6), factor });
    const older = week(addDays(TODAY, -60), 0.75);
    const chain = [week(addDays(TODAY, -7), 0.5), week(TODAY, 0.5), week(addDays(TODAY, 7), 0.75)];
    await SettingsRepo.set({ reentryWeeks: [older, ...chain] });
    const out = await undoReentryNow(TODAY);
    expect(out.settings.reentryWeeks).toEqual([older, chain[0]]);
    expect(out.before).toEqual([older, ...chain]);
  });

  it('halfway a week: the days that are over keep their length', async () => {
    const week = { from: addDays(TODAY, -3), until: addDays(TODAY, 3), factor: 0.5 };
    await SettingsRepo.set({ reentryWeeks: [week] });
    const out = await undoReentryNow(week.from);
    expect(out.settings.reentryWeeks).toEqual([{ ...week, until: addDays(TODAY, -1) }]);
    expect(out.record!.consequences).toMatch(/^Vanaf wo 21 oktober hebben je trainingen weer hun gewone duur\./);
    // Nothing is left to undo.
    expect((await undoReentryNow(week.from)).record).toBeUndefined();
  });

  it('a return that is already gone: nothing in the log', async () => {
    const out = await undoReentryNow(TODAY);
    expect(out.record).toBeUndefined();
    expect(await PlanChangeProposalsRepo.getAll()).toEqual([]);
  });
});
