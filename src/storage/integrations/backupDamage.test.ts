import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, restoreSnapshot } from './backupApply';
import { buildBackupEnvelope } from './backupExport';
import { buildImportPreview } from './backupPreview';
import { defaultActionsForMode } from './backupMerge';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { CapabilityEvidenceRepo, GoalMilestonesRepo, InjuryNotesRepo, MetaRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, StrengthProgramStrategiesRepo, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { SettingsRepo } from '../settings/databaseSettings';
import { PLACES_KEY, SAVED_ROUTES_KEY } from '../route/places';
import { DEFAULT_PROFILE } from '../../engine/forge/program/strengthSettings/gymProfile';
import { DEFAULT_GOAL_ENGINE_CONFIG } from '../../models/goalEngineConfig';
import { SKILL_GOALS_KEY } from '../goals/skillGoals';
import { ROUTE_PLAN_KEY, SOLO_PLAN_KEY } from '../route/routePlan';
import { GR5_STAGES } from '../../data/gr5Stages';
import type { BackupDataCategory } from './backupTypes';

// The device and the file hold other rows of everything, so a full restore replaces it all.
type Row = Record<string, unknown>;
const row = <T>(value: Row) => value as unknown as T & { id: string };

async function fill(tag: string): Promise<void> {
  await ProgramsRepo.put(row({ id: `program-${tag}`, name: tag, phases: [] }));
  await SessionTemplatesRepo.put(row({ id: `template-${tag}`, name: tag, type: 'strength', exercises: [] }));
  await StrengthProgramStrategiesRepo.put(row({ id: `strategy-${tag}` }));
  await PlannedSessionsRepo.put(row({ id: `planned-${tag}`, templateId: `template-${tag}`, scheduledDate: '2026-12-01', weekStartDate: '2026-11-30', status: 'planned' }));
  await SessionLogsRepo.put(row({ id: `log-${tag}`, templateId: `template-${tag}`, completedDate: '2026-11-02', completedAt: '2026-11-02T10:00:00.000Z' }));
  await TrainingGoalsRepo.put(row({ id: `goal-${tag}`, title: tag, type: 'race', status: 'active' }));
  await GoalMilestonesRepo.put(row({ id: `milestone-${tag}`, goalId: `goal-${tag}`, title: tag }));
  await CapabilityEvidenceRepo.put(row({ id: `evidence-${tag}` }));
  await InjuryNotesRepo.put(row({ id: `injury-${tag}`, date: '2026-11-01', bodyPart: 'Knie', severity: 'licht', note: tag }));
  await SettingsRepo.set({ ...(await SettingsRepo.get()), restNotice: tag === 'device', weekNoticeTime: tag === 'device' ? '19:00' : '18:00', strengthModel: { enabled: true, words: tag === 'device' ? 'plain' : 'jargon', progression: tag === 'device' ? 'reps_first' : 'weight_first', activeProfileId: tag, profiles: [{ ...DEFAULT_PROFILE, id: tag, name: tag }] } } as never);
  await MetaRepo.set(PLACES_KEY, [{ id: `place-${tag}`, name: tag, lat: 52, lon: 5, createdAt: '2026-11-01' }]);
  await MetaRepo.set('missedTraining', { notNow: [tag], auto: [], declined: [] });
  await MetaRepo.set('adviceResponses', { [tag]: true });
  await MetaRepo.set('goalEngineConfig', { [tag]: 1 });
}

const ids = async (repo: { getAll(): Promise<{ id: string }[]> }) => (await repo.getAll()).map((x) => x.id).sort();

async function device() {
  const settings = await SettingsRepo.get();
  return {
    program: await ids(ProgramsRepo),
    templates: (await SessionTemplatesRepo.stored()).map((t) => t.id).filter((id) => id.startsWith('template-')).sort(),
    strengthProgramStrategies: await ids(StrengthProgramStrategiesRepo),
    plannedSessions: await ids(PlannedSessionsRepo),
    sessionLogs: await ids(SessionLogsRepo),
    trainingGoals: await ids(TrainingGoalsRepo),
    goalMilestones: await ids(GoalMilestonesRepo),
    capabilityEvidence: await ids(CapabilityEvidenceRepo),
    injuryNotes: await ids(InjuryNotesRepo),
    restNotice: settings.restNotice,
    weekNoticeTime: settings.weekNoticeTime,
    gyms: settings.strengthModel?.profiles?.map((p) => p.id),
    gym: settings.strengthModel?.activeProfileId,
    places: ((await MetaRepo.get<{ id: string }[]>(PLACES_KEY)) ?? []).map((p) => p.id),
    missed: (await MetaRepo.get<{ notNow: string[] }>('missedTraining'))?.notNow,
    advice: Object.keys((await MetaRepo.get<Row>('adviceResponses')) ?? {}),
    config: Object.keys((await MetaRepo.get<Row>('goalEngineConfig')) ?? {}),
  };
}

let file: { payload: Row };
beforeEach(async () => {
  await wipeAllData();
  await fill('file');
  file = JSON.parse(JSON.stringify(await buildBackupEnvelope())) as { payload: Row };
  await wipeAllData();
});

async function restore(payload: Row) {
  const backup = normalizeBackupToCurrentModel({ ...file, payload: { ...file.payload, ...payload } });
  const selections = defaultActionsForMode('full_restore');
  const preview = await buildImportPreview(backup, selections, 'restore_backup_plan');
  const snapshot = await createPreImportSnapshot(backup.settings);
  await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, 'restore_backup_plan', [], snapshot.id));
  const entry = (c: BackupDataCategory) => preview.diffByCategory.find((d) => d.category === c)!;
  return { preview, entry, snapshot };
}

const CATEGORY = {
  program: 'program_and_templates', templates: 'program_and_templates', strengthProgramStrategies: 'program_and_templates',
  plannedSessions: 'planned_schedule', sessionLogs: 'training_history', trainingGoals: 'objectives_and_milestones', goalMilestones: 'objectives_and_milestones',
  capabilityEvidence: 'capability_evidence', injuryNotes: 'injuries',
} as const;
type ListPart = Exclude<keyof typeof CATEGORY, 'program'>;
const LISTS = Object.keys(CATEGORY).filter((k) => k !== 'program') as ListPart[];

describe('a damaged part of a backup leaves what the device has', () => {
  it('a whole file replaces everything, and nothing is called damaged', async () => {
    await fill('device');
    const { preview } = await restore({});
    expect(preview.backupMeta.skippedInvalid).toBe(0);
    expect(preview.diffByCategory.some((d) => d.damaged)).toBe(false);
    const after = await device();
    expect(after).toMatchObject({ program: ['program-file'], templates: ['template-file'], plannedSessions: ['planned-file'], trainingGoals: ['goal-file'], goalMilestones: ['milestone-file'], capabilityEvidence: ['evidence-file'], injuryNotes: ['injury-file'], restNotice: false, weekNoticeTime: '18:00', gyms: ['file', 'device'], gym: 'file', places: ['place-file'], missed: ['file'], advice: ['file'], config: ['file'] });
  });

  const damages: [string, (list: Row[]) => unknown][] = [
    ['a text', () => 'kapot'],
    ['one broken row beside a good one', (list) => [...list, { note: 'no id' }]],
    ['only broken rows', (list) => list.map(() => 42)],
  ];
  for (const part of LISTS) {
    it.each(damages)(`${part} as %s`, async (_name, damage) => {
      await fill('device');
      const before = await device();
      const { preview, entry } = await restore({ [part]: damage(file.payload[part] as Row[]) });
      const after = await device();
      expect(after[part]).toEqual(expect.arrayContaining(before[part]));
      expect(entry(CATEGORY[part])).toMatchObject({ damaged: 'own', toRemove: 0 });
      expect(preview.backupMeta.skippedInvalid).toBeGreaterThan(0);
      // Every training that stands there still has its template.
      const planned = await PlannedSessionsRepo.getAll();
      expect(after.templates).toEqual(expect.arrayContaining(planned.map((p) => p.templateId)));
      // Every milestone still has its goal.
      const goals = after.trainingGoals;
      expect((await GoalMilestonesRepo.getAll()).filter((m) => m.id === 'milestone-device').every((m) => goals.includes(m.goalId))).toBe(true);
    });
  }

  it('one broken row in the planning: the planning stays, never two beside each other', async () => {
    await fill('device');
    const { entry } = await restore({ plannedSessions: [...(file.payload.plannedSessions as Row[]), 42] });
    expect(await device()).toMatchObject({ plannedSessions: ['planned-device'], program: ['program-device'], trainingGoals: ['goal-file'] });
    expect(entry('planned_schedule').action).toBe('keep_current');
    expect(entry('program_and_templates')).toMatchObject({ damaged: 'with', toRemove: 0 });
  });

  it('a broken program: the program and its planning stay', async () => {
    await fill('device');
    const { entry } = await restore({ program: 'kapot' });
    expect(await device()).toMatchObject({ plannedSessions: ['planned-device'], program: ['program-device'] });
    expect(entry('program_and_templates').damaged).toBe('own');
    expect(entry('planned_schedule')).toMatchObject({ damaged: 'with', action: 'keep_current' });
  });

  it('a list that is empty in the file still means empty', async () => {
    await fill('device');
    const { entry } = await restore({ trainingGoals: [], goalMilestones: [] });
    expect(entry('objectives_and_milestones').toRemove).toBe(2);
    expect((await device()).trainingGoals).toEqual([]);
  });

  it('goals without a list of milestones: the milestones of a goal that stays do not go', async () => {
    await fill('device');
    await restore({ goalMilestones: undefined, trainingGoals: [{ ...(file.payload.trainingGoals as Row[])[0], id: 'goal-device' }] });
    expect((await device()).goalMilestones).toEqual(['milestone-device']);
  });

  it.each([
    ['restNotice', 'kapot', 'restNotice', true],
    ['weekNoticeTime', 99, 'weekNoticeTime', '19:00'],
    ['strengthModel', 'kapot', 'gyms', ['device']],
  ] as const)('the setting %s broken: that one stays, the others come', async (key, value, read, expected) => {
    await fill('device');
    const { entry } = await restore({ settings: { ...(file.payload.settings as Row), [key]: value } });
    const after = await device();
    expect(after[read]).toEqual(expected);
    expect(after.restNotice === false || key === 'restNotice').toBe(true);
    expect(after.weekNoticeTime === '18:00' || key === 'weekNoticeTime').toBe(true);
    expect(entry('app_settings').damaged).toBe('own');
  });

  it('strength settings that are damaged in part: every gym stays, a broken field too, the rest comes', async () => {
    await fill('device');
    const settings = file.payload.settings as { strengthModel: { profiles: Row[] } };
    await restore({ settings: { ...settings, strengthModel: { ...settings.strengthModel, profiles: [...settings.strengthModel.profiles, 42], progression: 'kapot' } } });
    expect((await device()).gyms).toEqual(['file', 'device']);
    expect((await SettingsRepo.get()).strengthModel).toMatchObject({ words: 'jargon', progression: 'reps_first' });
  });

  it('all settings as a text: they stay, and are called damaged, not missing', async () => {
    await fill('device');
    const { entry } = await restore({ settings: 'kapot' });
    expect(await device()).toMatchObject({ restNotice: true, gyms: ['device'], places: ['place-device'] });
    expect(entry('app_settings')).toMatchObject({ damaged: 'own', action: 'keep_current' });
  });

  it.each([
    ['places', 'places', ['place-device']],
    ['missedTraining', 'missed', ['device']],
    ['adviceResponses', 'advice', ['device']],
    ['goalEngineConfig', 'config', ['device']],
  ] as const)('%s broken, whole or in part', async (part, read, expected) => {
    const own = file.payload[part];
    const halves: unknown[] = ['kapot', ...(part === 'places' ? [[...(own as Row[]), 42]] : part === 'missedTraining' ? [{ ...(own as Row), auto: 'kapot' }, { notNow: ['file', 7] }] : [])];
    for (const damaged of halves) {
      await wipeAllData();
      await fill('device');
      const { entry } = await restore({ [part]: damaged });
      expect((await device())[read]).toEqual(expected);
      expect(entry('app_settings').damaged).toBe('own');
    }
  });

  it('broken saved routes: the places and routes of the device stay together', async () => {
    await fill('device');
    const routes = [{ id: 'route-device', placeId: 'place-device' }];
    await MetaRepo.set(SAVED_ROUTES_KEY, routes);
    await restore({ savedRoutes: [42] });
    expect((await device()).places).toEqual(['place-device']);
    expect(await MetaRepo.get(SAVED_ROUTES_KEY)).toEqual(routes);
  });

  it('damage deep inside a setting: the whole setting of the device stays', async () => {
    await fill('device');
    const set = async (values: object) => SettingsRepo.set({ ...(await SettingsRepo.get()), ...values } as never);
    await set({ weekShape: { days: { tpl_upper_a: 1, tpl_lower_a: 3 }, allowed: [1, 3] } });
    const own = (await SettingsRepo.get()).weekShape;
    const settings = file.payload.settings as Row;
    const { entry } = await restore({ settings: { ...settings, weekShape: { days: { tpl_upper_a: 2, tpl_lower_a: 'kapot' } }, strengthModel: { ...(settings.strengthModel as Row), supersets: { 'template-file': [['a', 'b'], 42] } } } });
    expect((await SettingsRepo.get()).weekShape).toEqual(own);
    expect(own?.days).toEqual({ tpl_upper_a: 1, tpl_lower_a: 3 });
    expect(entry('app_settings').damaged).toBe('own');
  });

  it('what is damaged is found at every depth, and nothing else is', () => {
    const read = (settings: Row) => normalizeBackupToCurrentModel({ ...file, payload: { ...file.payload, settings } }).damaged;
    expect(read({ strengthModel: { words: 'plain', supersets: 'kapot' } })?.strengthFields).toEqual(['supersets']);
    expect(read({ strengthModel: { words: 'plain', profiles: [{ ...DEFAULT_PROFILE, platesKg: ['zwaar'] }] } })?.strengthFields).toEqual(['profiles']);
    expect(read({ restNotice: 'kapot', kindAmount: {}, weekNoticeTime: '19:00' })?.settings).toEqual(['restNotice']);
    // Fields in the order the app adds them, and the older form of a choice, are no damage.
    const forgePlan = { sps1: { rampAsked: '2026-11-09', acceptedAt: '2026-11-02T10:00:00.000Z', restartAsked: '2026-11-16', lightAsked: '2026-11-23' } };
    expect(read({ strengthModel: { forgePlan } })).toBeUndefined();
    expect(read({ strengthModel: { forgePlan: { sps1: { ...forgePlan.sps1, rampAsked: 'ooit' } } } })?.strengthFields).toEqual(['forgePlan']);
    expect(read({ strengthModel: { learnStacks: false } })).toBeUndefined();
    expect(read({ strengthModel: { restSound: 'gong', words: 'plain' } })).toBeUndefined();
    expect(read({ strengthModel: { restSound: 'herrie', words: 'plain' } })?.strengthFields).toEqual(['restSound']);
    expect(read({ strengthModel: { learnStacks: true, words: 'plain' } })).toBeUndefined();
  });

  it('a broken ladder: the ladder and its strength stay together', async () => {
    await fill('device');
    await SettingsRepo.set({ ...(await SettingsRepo.get()), calmLadder: 'gentle', calmStrength: 'full' } as never);
    await restore({ settings: { ...(file.payload.settings as Row), calmLadder: 42 } });
    expect(await SettingsRepo.get()).toMatchObject({ calmLadder: 'gentle', calmStrength: 'full' });
    await restore({ settings: { ...(file.payload.settings as Row), calmLadder: 'steady', calmStrength: 42 } });
    expect(await SettingsRepo.get()).toMatchObject({ calmLadder: 'gentle', calmStrength: 'full' });
  });

  it('a phone with only settings: a number of your own stays beside a damaged one', async () => {
    await SettingsRepo.set({ ...(await SettingsRepo.get()), heartRate: { maxHr: 185, lthr: 165 } } as never);
    await restore({ settings: { ...(file.payload.settings as Row), heartRate: { maxHr: 190, lthr: 'kapot' } } });
    expect((await SettingsRepo.get()).heartRate).toMatchObject({ maxHr: 185, lthr: 165 });
  });

  it('days of an answer that cannot be read: the answers of the device stay', async () => {
    await fill('device');
    const { entry } = await restore({ missedTraining: { notNow: ['file'], auto: [], declined: [], declinedOn: { 'a|b': 'ooit' } } });
    expect((await device()).missed).toEqual(['device']);
    expect(entry('app_settings').damaged).toBe('own');
  });

  it('beside damage nothing with the same id is written over', async () => {
    await fill('device');
    const other = (part: string, id: string) => [...(file.payload[part] as Row[]), { ...(file.payload[part] as Row[])[0], id, name: 'other', title: 'other', note: 'other' }];
    const { entry } = await restore({ plannedSessions: 'kapot', templates: other('templates', 'template-device'), trainingGoals: [...other('trainingGoals', 'goal-device'), 42], injuryNotes: [...other('injuryNotes', 'injury-device'), 42] });
    expect((await SessionTemplatesRepo.stored()).find((t) => t.id === 'template-device')?.name).toBe('device');
    expect((await TrainingGoalsRepo.getAll()).find((g) => g.id === 'goal-device')).toMatchObject({ title: 'device' });
    expect((await InjuryNotesRepo.getAll()).find((n) => n.id === 'injury-device')?.note).toBe('device');
    for (const c of ['program_and_templates', 'objectives_and_milestones', 'injuries'] as const) expect(entry(c)).toMatchObject({ toReplace: 0, toRemove: 0 });
  });

  it('a skill goal beside a broken one: the target of the device stays', async () => {
    const skill = (target: number) => ({ id: 'sk1', ladderId: 'handstand', targetStep: target, createdAt: '2026-11-01' });
    const read = (raw: unknown) => normalizeBackupToCurrentModel({ ...file, payload: { ...file.payload, skillGoals: raw } });
    expect(read({ goals: 'kapot', progress: [] }).damaged?.parts).toEqual({ skillGoals: true });
    const good = read({ goals: [skill(2)], progress: [] });
    expect(good.damaged).toBeUndefined();
    expect(good.skillGoals?.goals).toHaveLength(1);
    await fill('device');
    await MetaRepo.set(SKILL_GOALS_KEY, { goals: [skill(5)], progress: [] });
    const step = async () => (await MetaRepo.get<{ goals: { targetStep: number }[] }>(SKILL_GOALS_KEY))?.goals[0].targetStep;
    await restore({ skillGoals: { goals: [skill(2), 42], progress: [] } });
    expect(await step()).toBe(5);
    await restore({ skillGoals: { goals: [skill(2)], progress: [] } });
    expect(await step()).toBe(2);
  });

  it('a trek plan, the agreement with home or the training setup damaged in part: that of the device stays', async () => {
    await fill('device');
    const route = { choices: { [GR5_STAGES[0].id]: { restAfter: true } }, updatedAt: '2026-11-01' };
    const solo = { who: 'Iemand', checkInTime: '20:00', ifMissing: 'Bel', satellite: '', satelliteNote: '', gear: '', updatedAt: '2026-11-01' };
    await MetaRepo.set(ROUTE_PLAN_KEY, route);
    await MetaRepo.set(SOLO_PLAN_KEY, solo);
    const damaged = { routePlan: { choices: { [GR5_STAGES[0].id]: 'kapot' }, updatedAt: '' }, soloPlan: { ...solo, who: 42, ifMissing: {} }, goalEngineConfig: { strategy: 'kapot' } };
    const { entry } = await restore(damaged);
    expect(entry('app_settings').damaged).toBe('own');
    expect(await MetaRepo.get(ROUTE_PLAN_KEY)).toEqual(route);
    expect(await MetaRepo.get(SOLO_PLAN_KEY)).toEqual(solo);
    expect((await device()).config).toEqual(['device']);
    const parts = (payload: Row) => normalizeBackupToCurrentModel({ ...file, payload: { ...file.payload, ...payload } }).damaged?.parts;
    expect(parts(damaged)).toEqual({ routePlan: true, soloPlan: true, goalEngineConfig: true });
    expect(parts({ routePlan: { ...route, choices: { ...route.choices, 'stage of later': {} } }, soloPlan: solo, goalEngineConfig: DEFAULT_GOAL_ENGINE_CONFIG })).toBeUndefined();
  });

  it.each([
    ['injuryNotes', { side: 'kapot' }],
    ['trainingGoals', { name: 42 }],
    ['trainingGoals', { requirements: [42] }],
    ['goalMilestones', { requirement: 'kapot' }],
    ['plannedSessions', { fixed: 'kapot' }],
    ['templates', { exercises: 'kapot' }],
    ['capabilityEvidence', { measured: 7 }],
    ['strengthProgramStrategies', { sessionTemplateIds: 'kapot' }],
  ] as const)('a broken field in a row of %s never replaces the good row of the device', async (part, broken) => {
    await fill('file');
    const before = await device();
    const own = { ...(file.payload[part] as Row[])[0] };
    const { entry } = await restore({ [part]: [{ ...own, ...broken }] });
    expect(await device()).toEqual(before);
    expect(entry(CATEGORY[part])).toMatchObject({ damaged: 'own', toReplace: 0, toRemove: 0 });
  });

  it('a program that cannot be read never replaces the one of the device', async () => {
    await fill('device');
    await restore({ program: { ...(file.payload.program as Row), phases: 'kapot' } });
    expect((await device()).program).toEqual(['program-device']);
  });

  it('beside a program that stays no second strength block comes', async () => {
    await fill('device');
    await restore({ plannedSessions: 'kapot' });
    expect((await device()).strengthProgramStrategies).toEqual(['strategy-device']);
  });

  it('a milestone never comes without its goal', async () => {
    await restore({ trainingGoals: [42] });
    expect(await device()).toMatchObject({ trainingGoals: [], goalMilestones: [] });
  });

  it('an old goal without milestones is damaged, and the rest of the file still opens', () => {
    const flat = { schemaVersion: 1, exportDate: '2026-06-01T00:00:00.000Z', program: null, templates: [], plannedSessions: [], sessionLogs: [], objectives: [{ id: 'o1' }], milestoneProgress: [], settings: {} };
    expect(normalizeBackupToCurrentModel(flat).damaged?.parts).toEqual({ trainingGoals: true });
  });

  it('an old file with a broken marathon in the settings: the goals stay', async () => {
    await fill('device');
    const flat = { schemaVersion: 1, exportDate: '2026-06-01T00:00:00.000Z', program: null, templates: [], plannedSessions: [], sessionLogs: [], objectives: [], milestoneProgress: [], settings: { marathonRaceType: 'kapot', marathonTargetDate: '2027-04-11' } };
    const preview = await buildImportPreview(normalizeBackupToCurrentModel(flat), defaultActionsForMode('full_restore'), 'restore_backup_plan');
    expect(preview.diffByCategory.find((d) => d.category === 'objectives_and_milestones')).toMatchObject({ damaged: 'own', toRemove: 0 });
  });

  it('a file without a planning: the planning keeps the program and the templates it points at', async () => {
    await fill('device');
    const { entry } = await restore({ plannedSessions: undefined });
    expect(await device()).toMatchObject({ plannedSessions: ['planned-device'], program: ['program-device'] });
    expect((await device()).templates).toContain('template-device');
    expect(entry('planned_schedule')).toMatchObject({ missingInBackup: true });
    expect(entry('program_and_templates').damaged).toBe('alone');
  });

  it('a training whose template is damaged does not come to an empty phone', async () => {
    const { entry } = await restore({ templates: [42] });
    expect((await device()).plannedSessions).toEqual([]);
    expect(entry('planned_schedule')).toMatchObject({ damaged: 'with', toAdd: 0 });
  });

  it('on an empty device everything that can be read comes back', async () => {
    const one = (part: string) => [...(file.payload[part] as Row[]), 42];
    await restore({ ...Object.fromEntries(LISTS.map((p) => [p, one(p)])), places: one('places') });
    expect(await device()).toMatchObject({ program: ['program-file'], templates: ['template-file'], plannedSessions: ['planned-file'], sessionLogs: ['log-file'], trainingGoals: ['goal-file'], goalMilestones: ['milestone-file'], injuryNotes: ['injury-file'], places: ['place-file'], gyms: ['file'] });
  });

  it('undoing an import goes back whole, also when the device itself held a row that cannot be read', async () => {
    await fill('device');
    await TrainingGoalsRepo.put(row({ id: 'goal-odd', name: 42 }));
    await MetaRepo.set('goalEngineConfig', { strategy: 'own' });
    await SessionTemplatesRepo.put(row({ id: 'template-odd', name: 'odd', type: 'strength', exercises: 'own' }));
    await PlannedSessionsRepo.put(row({ id: 'planned-odd', scheduledDate: '2026-12-02' }));
    const { snapshot } = await restore({});
    expect((await device()).plannedSessions).toEqual(['planned-file']);
    await restoreSnapshot(snapshot.id);
    expect(await device()).toMatchObject({ plannedSessions: ['planned-device'], program: ['program-device'], trainingGoals: ['goal-device', 'goal-odd'], gyms: ['device'], places: ['place-device'], config: ['strategy'], templates: ['template-device', 'template-odd'] });
  });
});
