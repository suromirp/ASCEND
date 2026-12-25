import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { migrateLegAnswers, migrateLegFactorLog } from '../core/migrations';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { currentLegFactor, legIndexSafeFactor, legIndexShownFactor, resolveLegLearning } from '../../engine/body/legIndexLearning';
import { legFatigueOn } from '../../engine/body/legFatigue';
import type { LegAnswer, LegFactorEntry } from '../../models/legIndex';
import type { MorningCheckIn } from '../../models/checkIn';
import type { SessionLog } from '../../models/training';
import { addDays, todayISO } from '../../utils/dates';

async function importEnvelope(payload: unknown) {
  const backup = normalizeBackupToCurrentModel(payload);
  const categorySelections = defaultActionsForMode('full_restore');
  const planPolicy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, categorySelections, planPolicy);
  const snapshot = await createPreImportSnapshot();
  const plan = createImportPlan(backup, 'full_restore', categorySelections, planPolicy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
  await applyImportPlan(backup, plan);
  return backup;
}

const checks: MorningCheckIn[] = [
  { date: '2026-10-01', legs: 'stijf', energy: 'gewoon' },
  { date: '2026-10-02', allNormal: true },
  { date: '2026-10-03', legs: 'spierpijn', soreWhere: 'upper' },
];
const answers: LegAnswer[] = [{ date: '2026-08-01', legs: 'stijf', from: 'zelf' }, { date: '2026-08-02', legs: 'goed' }];
const log: LegFactorEntry[] = [{ at: '2026-09-01T07:00:00.000Z', factor: 1.15, source: 'akkoord' }];

// The standard index: without the new fields the app calculates exactly the model without an own factor.
const { templates } = buildDefaultProgramData();
const lowerA = (date: string): SessionLog => ({ id: `l-${date}`, templateId: 'tpl_lower_a', type: 'strength', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 60, rpe: 8, source: 'manual' });
function standardIndex(factor: number) {
  const D = '2026-10-10';
  return legFatigueOn(addDays(D, 1), { logs: [lowerA(D)], plannedSessions: [], templates, today: D, factor }).index;
}

describe('your own leg index in the back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('a made-up v5 back-up without the fields imports as before and gives the default index', async () => {
    const v5 = { backupSchemaVersion: 5, createdAt: '2026-10-05T08:00:00.000Z', payload: { version: 5, program: null, templates: [], plannedSessions: [], sessionLogs: [], trainingGoals: [], goalMilestones: [], goalMilestoneProgress: [], capabilityEvidence: [], injuryNotes: [], settings: { morningCheckIns: checks, restDay: 3 } } };
    const backup = await importEnvelope(v5);
    expect(backup.skippedInvalid).toBe(0);
    const s = await SettingsRepo.get();
    expect(s.morningCheckIns).toEqual(checks);
    expect(s.legAnswers).toBeUndefined();
    expect(s.legFactorLog).toBeUndefined();
    expect(s.legIndexLearning).toBeUndefined();
    expect(resolveLegLearning(s.legIndexLearning)).toBe('aan');
    const k = currentLegFactor(s.legFactorLog, resolveLegLearning(s.legIndexLearning));
    expect(k).toBe(1);
    expect(standardIndex(legIndexSafeFactor(k))).toBe(standardIndex(1));
    expect(standardIndex(legIndexShownFactor(k))).toBe(legFatigueOn('2026-10-11', { logs: [lowerA('2026-10-10')], plannedSessions: [], templates, today: '2026-10-10' }).index);
  });

  it('a back-up without leg index imports as before and leaves the device alone', async () => {
    await SettingsRepo.set({ morningCheckIns: checks });
    const envelope = await buildBackupEnvelope();
    expect(envelope.backupSchemaVersion).toBe(8);
    expect(envelope.payload.settings.legAnswers).toBeUndefined();
    await SettingsRepo.set({ legAnswers: answers, legFactorLog: log });
    const backup = await importEnvelope(envelope);
    expect(backup.skippedInvalid).toBe(0);
    const s = await SettingsRepo.get();
    expect(s.legAnswers).toEqual(answers);
    expect(s.legFactorLog).toEqual(log);
  });

  it('goes there and back through an export and a full restore', async () => {
    await SettingsRepo.set({ legAnswers: answers, legFactorLog: log, legIndexLearning: 'uit', morningCheckIns: [{ ...checks[0], legsFrom: 'voorstel' }] });
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    await wipeAllData();
    await importEnvelope(envelope);
    const s = await SettingsRepo.get();
    expect(s.legAnswers).toEqual(answers);
    expect(s.legFactorLog).toEqual(log);
    expect(s.legIndexLearning).toBe('uit');
    expect(s.morningCheckIns?.[0].legsFrom).toBe('voorstel');
  });

  it('restoring merges; a newer decision on the device beats an old Akkoord in the back-up', async () => {
    await SettingsRepo.set({ legFactorLog: log, legAnswers: [answers[0]] });
    const envelope = await buildBackupEnvelope();
    const later: LegFactorEntry = { at: '2026-10-01T07:00:00.000Z', factor: 1, source: 'standaard' };
    await SettingsRepo.set({ legFactorLog: [...log, later], legAnswers: [{ ...answers[0], legs: 'fris' }, answers[1]] });
    await importEnvelope(envelope);
    const s = await SettingsRepo.get();
    expect(s.legFactorLog).toEqual([...log, later]);
    expect(currentLegFactor(s.legFactorLog)).toBe(1);
    expect(s.legAnswers).toEqual([{ ...answers[0], legs: 'fris' }, answers[1]]);
  });

  it('a decision without an ISO timestamp drops and is counted: only the app\'s shape sorts as text on time', async () => {
    const ok = (at: string): LegFactorEntry => ({ at, factor: 1.15, source: 'akkoord' });
    const raw = [
      ok('2026-09-01T07:00:00.000Z'),
      // Date.parse accepts them all, but as text they sort in the wrong place.
      ok('2026-09-02T09:00:00+02:00'), ok('2026-09-03T07:00:00Z'), ok('2026-09-04'), ok('Sep 5, 2026'), ok('2026-09-06 07:00:00.000Z'),
      // The right form, but not a real moment.
      ok('2026-02-30T07:00:00.000Z'), ok('2026-09-07T25:00:00.000Z'),
      ok('2026-08-01T06:00:00.000Z'),
    ];
    const f = migrateLegFactorLog(raw);
    expect(f.skipped).toBe(7);
    expect(f.list?.map((e) => e.at)).toEqual(['2026-08-01T06:00:00.000Z', '2026-09-01T07:00:00.000Z']);
    // What the app writes itself always stays, so an old backup keeps importing.
    const now = new Date().toISOString();
    expect(migrateLegFactorLog([ok(now)])).toEqual({ list: [ok(now)], skipped: 0 });
    // Through the whole import: counted as skipped, the rest comes in.
    await SettingsRepo.set({ legFactorLog: log });
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings.legFactorLog = [...log, ok('2026-09-02T09:00:00+02:00')];
    await wipeAllData();
    const backup = await importEnvelope(envelope);
    expect(backup.skippedInvalid).toBe(1);
    expect((await SettingsRepo.get()).legFactorLog).toEqual(log);
  });

  it('a broken row drops and is counted; a broken choice too', async () => {
    const a = migrateLegAnswers([answers[0], { date: 'nooit', legs: 'fris' }, { date: '2026-08-03', legs: 'heel erg' }, { date: '2026-08-04', legs: 'fris', upper: true, from: 'raar' }, { ...answers[0], legs: 'flink' }]);
    expect(a.list).toEqual([answers[0], { date: '2026-08-04', legs: 'fris' }]);
    expect(a.skipped).toBe(2);
    expect(migrateLegAnswers('oops')).toEqual({ list: undefined, skipped: 1 });
    expect(migrateLegAnswers(undefined)).toEqual({ list: undefined, skipped: 0 });
    const f = migrateLegFactorLog([log[0], { at: 'gisteren', factor: 1, source: 'akkoord' }, { at: log[0].at, factor: 'veel', source: 'akkoord' }, { at: log[0].at, factor: 1, source: 'misschien' }]);
    expect(f.list).toEqual(log);
    expect(f.skipped).toBe(3);
    const envelope = await buildBackupEnvelope();
    const backup = normalizeBackupToCurrentModel({ ...envelope, payload: { ...envelope.payload, settings: { legAnswers: [answers[0], 7], legFactorLog: [log[0], null], legIndexLearning: 'soms' } } });
    expect(backup.settings.legAnswers).toEqual([answers[0]]);
    expect(backup.settings.legFactorLog).toEqual(log);
    expect('legIndexLearning' in backup.settings).toBe(false);
    expect(backup.skippedInvalid).toBe(3);
  });
});

describe('the archive when saving the morning checks', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  const today = todayISO();
  const day = (i: number): MorningCheckIn => ({ date: addDays(today, -60 + i), legs: i % 2 ? 'fris' : 'stijf', ...(i % 3 === 0 ? { legsFrom: 'zelf' as const } : {}) });

  it('what falls out of the front of the 60 goes to legAnswers; the rest stays in the morning checks', async () => {
    const sixty = Array.from({ length: 60 }, (_, i) => day(i));
    await SettingsRepo.set({ morningCheckIns: sixty });
    expect((await SettingsRepo.get()).legAnswers).toBeUndefined();
    await SettingsRepo.set({ morningCheckIns: [...sixty, day(60)].slice(-60) });
    const s = await SettingsRepo.get();
    expect(s.legAnswers).toEqual([{ date: day(0).date, legs: 'stijf', from: 'zelf' }]);
    expect(s.morningCheckIns).toHaveLength(60);
  });

  it('a patch with morning checks and legAnswers together loses nothing: what drops is added to the patch\'s list', async () => {
    const sixty = Array.from({ length: 60 }, (_, i) => day(i));
    await SettingsRepo.set({ morningCheckIns: sixty });
    // Like an import: both at once, with an own row in legAnswers on another date and one on day(1).
    const own: LegAnswer = { date: addDays(today, -100), legs: 'spierpijn', from: 'zelf' };
    const same: LegAnswer = { date: day(1).date, legs: 'flink' };
    await SettingsRepo.set({ morningCheckIns: [...sixty, day(60), day(61)].slice(-60), legAnswers: [own, same] });
    const s = await SettingsRepo.get();
    // day(0) drops off and is added; day(1) is already in the patch and stays as the patch gave it.
    expect(s.legAnswers).toEqual([own, { date: day(0).date, legs: 'stijf', from: 'zelf' }, same]);
    expect(s.morningCheckIns).toHaveLength(60);
    // When nothing drops off, the patch writes exactly its own list.
    await SettingsRepo.set({ morningCheckIns: s.morningCheckIns, legAnswers: [own] });
    expect((await SettingsRepo.get()).legAnswers).toEqual([own]);
  });

  it('undoing today leaves the archive alone', async () => {
    await SettingsRepo.set({ morningCheckIns: [day(58), day(59), day(60)] });
    await SettingsRepo.set({ morningCheckIns: [day(58), day(59)] });
    expect((await SettingsRepo.get()).legAnswers).toBeUndefined();
  });
});
