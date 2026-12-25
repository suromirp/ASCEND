import { describe, it, expect, beforeEach } from 'vitest';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo } from '../core/database';
import { planIllnessChange } from '../../engine/body/illness';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { addDays, todayISO } from '../../utils/dates';

// Reporting sick is a proposal: calculating stores nothing, Akkoord stores the period and removes the trainings,
// Liever niet leaves everything.

async function setup() {
  const [sessions, templates] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll()]);
  const stored = await SettingsRepo.get();
  const today = todayISO();
  const plan = planIllnessChange({ action: 'report', kind: 'below_neck' }, stored.illnessEpisodes ?? [], sessions, templates, [], today)!;
  return { sessions, plan, today };
}

describe('reporting sick as a proposal', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
    await syncProgramHorizon();
  });

  it('the proposal saves nothing: Liever niet leaves planning and periods as they were', async () => {
    const before = JSON.stringify(await PlannedSessionsRepo.getAll());
    const { plan } = await setup();
    expect(plan.changesPlanning).toBe(true);
    // Liever niet calls nothing, so nothing is stored.
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(before);
    expect((await SettingsRepo.get()).illnessEpisodes ?? []).toEqual([]);
  });

  it('Akkoord saves the period and removes the sessions of the proposal', async () => {
    const { plan, sessions, today } = await setup();
    const applied = applyPlanChangeItems(plan.proposal.changes, sessions, undefined, { by: 'proposal', proposalId: plan.proposal.id, at: new Date().toISOString() });
    expect(applied.unsupported).toEqual([]);
    await SettingsRepo.set({ illnessEpisodes: plan.episodesAfter });
    const stored = await SettingsRepo.get();
    expect(stored.illnessEpisodes).toHaveLength(1);
    expect(stored.illnessEpisodes![0]).toMatchObject({ kind: 'below_neck', startDate: today });
    const gone = new Set(plan.proposal.changes.map((c) => c.plannedSessionId));
    expect(applied.sessions.filter((s) => gone.has(s.id) && s.status !== 'skipped')).toEqual([]);
  });

  it('a running period from before this version keeps working for better again', async () => {
    await SettingsRepo.set({ illnessEpisodes: [{ id: 'oud', kind: 'stomach', startDate: addDays(todayISO(), -2) }] });
    const [sessions, templates, stored] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SettingsRepo.get()]);
    const plan = planIllnessChange({ action: 'recover' }, stored.illnessEpisodes ?? [], sessions, templates, [], todayISO())!;
    expect(plan.episodesAfter).toEqual([{ id: 'oud', kind: 'stomach', startDate: addDays(todayISO(), -2), endDate: todayISO() }]);
    // Not stored yet.
    expect((await SettingsRepo.get()).illnessEpisodes![0].endDate).toBeUndefined();
  });
});
