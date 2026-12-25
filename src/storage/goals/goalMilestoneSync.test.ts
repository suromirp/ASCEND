import { describe, it, expect, beforeEach } from 'vitest';
import { wipeAllData, TrainingGoalsRepo, GoalMilestonesRepo, GoalMilestoneProgressRepo, SessionLogsRepo, MetaRepo } from '../core/database';
import { syncGr5MilestoneDefinitions, GR5_MILESTONE_CONTENT_VERSION } from './goalMilestoneSync';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { migrateGr5ObjectiveData } from '../../engine/goals/goalMigration';
import type { TrainingGoal } from '../../models/goals';

const goal: TrainingGoal = {
  id: 'obj_gr5', name: 'GR5 / ALPINE READINESS', requirements: [],
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  status: 'active', targetDate: '2027-06-01',
};

// What version 4 holds. A device on that version gets nothing new, so another text here also needs a higher version.
const CONTENT_OF_VERSION_4 = [
  ['ms_gr5_easy_run_40min', '40 min rustig: hardlopen of stevig wandelen', { kind: 'duration', activityType: ['cardio', 'hiking'], minMinutes: 40 }],
  ['ms_gr5_bergconditie_60min', '60 min bergconditie volhouden', { kind: 'duration', activityType: 'hiking', minMinutes: 60 }],
  ['ms_gr5_wandeling_15km', '15 km wandeling', { kind: 'distance', minKm: 15 }],
  ['ms_gr5_twee_dagen', 'Twee dagen achter elkaar (licht)', { kind: 'consecutiveDays', days: 2 }],
  ['ms_gr5_dplus_300', '300 D+', { kind: 'elevation', minMeters: 300 }],
  ['ms_gr5_pack_licht_8kg', 'Lichte rugzaktocht: 8 kg, 10 km', { kind: 'backpack', minWeightKg: 8, minKm: 10 }],
  ['ms_gr5_dplus_500', '500 D+ / 300 D\u2212', { kind: 'elevation', minMeters: 500, minLossMeters: 300 }],
  ['ms_gr5_dplus_750', '750 D+ / 500 D\u2212', { kind: 'elevation', minMeters: 750, minLossMeters: 500 }],
  ['ms_gr5_dplus_1000_descent', '1000 D+ / 750 D\u2212', { kind: 'elevation', minMeters: 1000, minLossMeters: 750 }],
  ['ms_gr5_15km_1000dplus', '15 km + 1000 D+', { kind: 'distanceAndElevation', minKm: 15, minMeters: 1000 }],
  ['ms_gr5_rugzaksessie', 'Volle rugzaktocht: 14 kg, 15 km', { kind: 'backpack', minWeightKg: 14, minKm: 15 }],
  ['ms_gr5_weekend_simulatie', 'Weekend bergsimulatie', { kind: 'manual' }],
  ['ms_gr5_klaar', 'GR5 KLAAR', { kind: 'manual' }],
];

describe('the version of the milestones', () => {
  it('goes up when a text or a requirement changes: raise GR5_MILESTONE_CONTENT_VERSION and rewrite this list', () => {
    const objective = buildDefaultProgramData().objectives.find((o) => o.id === 'obj_gr5')!;
    const now = migrateGr5ObjectiveData(objective, []).milestones.map((m) => [m.id, m.title, m.requirement]);
    expect([GR5_MILESTONE_CONTENT_VERSION, now]).toEqual([4, CONTENT_OF_VERSION_4]);
  });
});

describe('syncGr5MilestoneDefinitions', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('does nothing when the GR5 goal was never migrated on this device', async () => {
    await syncGr5MilestoneDefinitions();
    expect(await GoalMilestonesRepo.getAll()).toEqual([]);
    expect(await MetaRepo.get<number>('gr5MilestoneContentVersion')).toBe(GR5_MILESTONE_CONTENT_VERSION);
  });

  it('overwrites the GR5 goal milestones with the current ladder content, preserving stable ids used elsewhere', async () => {
    await TrainingGoalsRepo.put(goal);
    // A device that was migrated with an earlier ladder: an old title and requirement under an id that the ladder
    // still uses.
    await GoalMilestonesRepo.put({ id: 'ms_gr5_dplus_300', goalId: 'obj_gr5', order: 4, title: '300 D+ / D-', requirement: { kind: 'elevation', minMeters: 300, minLossMeters: 300 } });

    await syncGr5MilestoneDefinitions();

    const milestones = await GoalMilestonesRepo.getAll();
    // The full ladder was written, not only the one old row.
    expect(milestones.length).toBeGreaterThan(1);
    const ascent300 = milestones.find((m) => m.id === 'ms_gr5_dplus_300');
    // No longer tied to the descent.
    expect(ascent300?.requirement).toEqual({ kind: 'elevation', minMeters: 300 });
    // A milestone that the earlier ladder did not have.
    expect(milestones.some((m) => m.id === 'ms_gr5_pack_licht_8kg')).toBe(true);
  });

  it('never touches GoalMilestoneProgress rows — existing history stays intact under the same stable ids', async () => {
    await TrainingGoalsRepo.put(goal);
    await GoalMilestoneProgressRepo.put({ id: 'p1', goalId: 'obj_gr5', milestoneId: 'ms_gr5_weekend_simulatie', clearedDate: '2026-05-01' });

    await syncGr5MilestoneDefinitions();

    const progress = await GoalMilestoneProgressRepo.getAll();
    expect(progress).toEqual([{ id: 'p1', goalId: 'obj_gr5', milestoneId: 'ms_gr5_weekend_simulatie', clearedDate: '2026-05-01' }]);
    // That id still belongs to a milestone in the ladder, so the progress is no orphan.
    const milestoneIds = (await GoalMilestonesRepo.getAll()).map((m) => m.id);
    expect(milestoneIds).toContain('ms_gr5_weekend_simulatie');
  });

  it('never touches the TrainingGoal row itself — a real targetDate/targetDistanceKm is not overwritten by the seed defaults', async () => {
    await TrainingGoalsRepo.put(goal);
    await syncGr5MilestoneDefinitions();
    const goals = await TrainingGoalsRepo.getAll();
    // Only the old default English name becomes Dutch. What the user set stays exactly as it was.
    expect(goals).toEqual([goal.name === 'GR5 / ALPINE READINESS' ? { ...goal, name: 'GR5 / ALPENKLAAR' } : goal]);
  });

  it('is a no-op the second time it runs (guarded by the version flag)', async () => {
    await TrainingGoalsRepo.put(goal);
    await syncGr5MilestoneDefinitions();
    // The user has deleted it in the meantime.
    await GoalMilestonesRepo.delete('ms_gr5_pack_licht_8kg');
    await syncGr5MilestoneDefinitions();
    expect((await GoalMilestonesRepo.getAll()).some((m) => m.id === 'ms_gr5_pack_licht_8kg')).toBe(false);
  });

  describe('version 4: the full rucksack hike follows the rucksack target', () => {
    const oldPackMilestone = { id: 'ms_gr5_rugzaksessie', goalId: 'obj_gr5', order: 11, title: 'Volle rugzaktocht: 12 kg, 15 km', requirement: { kind: 'backpack' as const, minWeightKg: 12, minKm: 15 } };
    const hikeLog = (id: string, kg: number, date: string) => SessionLogsRepo.put({
      id, templateId: 'tpl_mountain_hike', type: 'hiking', completedDate: date, completedAt: `${date}T12:00:00Z`, variant: 'full', durationMinutes: 300,
      outdoorData: { durationMinutes: 300, distanceKm: 16, backpackWeightKg: kg, source: 'manual' }, source: 'manual',
    });
    const packMilestone = async () => (await GoalMilestonesRepo.getAll()).find((m) => m.id === 'ms_gr5_rugzaksessie')!;

    it('asks 14 kg by default, in the title and in the requirement', async () => {
      await TrainingGoalsRepo.put(goal);
      await GoalMilestonesRepo.put(oldPackMilestone);
      await syncGr5MilestoneDefinitions();
      expect(await packMilestone()).toMatchObject({ title: 'Volle rugzaktocht: 14 kg, 15 km', requirement: { kind: 'backpack', minWeightKg: 14, minKm: 15 } });
    });

    it('asks what the goal says: 16 kg, or 12 kg between huts', async () => {
      const withPack = (kg: number): TrainingGoal => ({ ...goal, requirements: [{ id: 'p', kind: 'packWeight', scope: 'SINGLE_EVENT', target: { amount: kg, unit: 'kg' } }] });
      await TrainingGoalsRepo.put(withPack(16));
      await syncGr5MilestoneDefinitions();
      expect((await packMilestone()).requirement).toMatchObject({ minWeightKg: 16 });
      await wipeAllData();
      await TrainingGoalsRepo.put(withPack(12));
      await syncGr5MilestoneDefinitions();
      expect((await packMilestone()).requirement).toMatchObject({ minWeightKg: 12, minKm: 15 });
    });

    it('what you reached under the old 12 kg stays reached: a row dated at that tour, nothing rewritten', async () => {
      await TrainingGoalsRepo.put(goal);
      await GoalMilestonesRepo.put(oldPackMilestone);
      await hikeLog('l-12', 12, '2026-09-20');
      await hikeLog('l-13', 13, '2026-10-04');
      // Another milestone, cleared by hand: its row stays exactly as it was.
      const mine = { id: 'mine', goalId: 'obj_gr5', milestoneId: 'ms_gr5_weekend_simulatie', clearedDate: '2026-05-01' };
      await GoalMilestoneProgressRepo.put(mine);
      await syncGr5MilestoneDefinitions();
      const rows = await GoalMilestoneProgressRepo.getAll();
      expect(rows).toHaveLength(2);
      expect(rows).toContainEqual(mine);
      expect(rows.find((r) => r.id !== 'mine')).toMatchObject({ goalId: 'obj_gr5', milestoneId: 'ms_gr5_rugzaksessie', clearedDate: '2026-09-20' });
      // The version flag keeps a second run from adding more.
      await syncGr5MilestoneDefinitions();
      expect(await GoalMilestoneProgressRepo.getAll()).toHaveLength(2);
    });

    it('a tour that also fits the new requirement needs no row: it is reached anyway', async () => {
      await TrainingGoalsRepo.put(goal);
      await GoalMilestonesRepo.put(oldPackMilestone);
      await hikeLog('l-15', 15, '2026-09-20');
      await syncGr5MilestoneDefinitions();
      expect(await GoalMilestoneProgressRepo.getAll()).toEqual([]);
    });
  });
});
