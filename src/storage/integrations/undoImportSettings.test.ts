// "Import ongedaan maken" gives back every setting as it was, also one that was empty: stored with undefined, which is
// how the app empties a setting, or never there.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DIRECTION_IDS } from '../../data/directions';
import { WATCH_MODELS } from '../../data/watchModels';
import { BackupSnapshotsRepo, SettingsRepo, wipeAllData, type AppSettings } from '../core/database';
import { settingTypes } from '../../test/settingKeys';
import { buildBackupEnvelope } from './backupExport';
import { backupFileText } from './backupFile';
import { openBackupText } from './backupOpen';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, restoreSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';
import { backRest, restPatch, restState, sourceMaxPatch } from '../../engine/integrations/sourceAnchors';
import { backAnchor, currentAnchor, previousAnchor, typeAnchor } from '../../engine/body/heartAnchors';
import { todayISO } from '../../utils/dates';
import { cleanSettings } from './backupClean/cleanSettings';

// A maximum that came from the source, because only such a number follows the source.
const followed = (maxHr: number, day = '2026-11-01'): Pick<AppSettings, 'heartRate' | 'heartRateHistory'> => ({ heartRate: { maxHr }, heartRateHistory: [{ field: 'maxHr', value: maxHr, source: 'intervals.icu', measuredOn: day, changedOn: day, auto: true }] });
const FROM_SOURCE = { source: 'intervals.icu', maxHr: 193, readAt: '2026-11-30T08:00:00.000Z' };

// Settings whose value cannot be guessed from the type.
const VALUES: Record<string, unknown> = {
  language: 'en', reentry: 'half', homeLocation: { name: 'Verzonnen plek', lat: 1, lon: 1 }, knowledge: { read: ['t1'] }, startChoices: { beginnerStart: 'ja' }, routeRunOver: 0.08,
  routeLoopBand: 0.1, routeLoopRepeat: 0.1, raceLeadInMode: 'plan', weekBudget: { strength: 2 }, waves: { length: 3 },
  heartRateHistory: [{ field: 'maxHr', value: 190, source: 'zelf', changedOn: '2026-11-01' }],
  morningNotice: { enabled: true }, watchBrand: 'apple', watchModel: Object.keys(WATCH_MODELS)[0], watchFieldVersions: { zone2: { v2: { pages: [['timer']] } } }, sportCounting: { askNew: false },
  kindAmount: { easy: 'more' }, weekShape: { days: { tpl_long_run: 7 } }, directionStart: '2026-11-02', strengthStart: { from: '2026-11-02' }, calmStart: '2026-11-02', calmHikes: [{ from: '2026-11-30' }], publicHolidayCountry: 'NL', bootBreakInKm: 75,
  packList: { v: 1, items: [{ id: 'p1', group: 'overig', name: 'Touw', grams: 100, have: true }] }, clothingAdjust: { running: 1 },
  routeCues: { kind: 'word', tone: 'marimba', vibrate: true, moment: 'early' },
  stageRoutes: { goal_own: { route: 'gr5', name: 'Tocht' } },
  raceLeadIn: { goalId: 'g1', raceDate: '2027-04-11', from: '2026-11-02', choice: 'drempel' }, shortTestSeries: { answer: 'declined', date: '2026-11-02' },
  saidRaceTime: { date: '2026-11-02', km: 5, minutes: 27 }, runInsight: { enabled: false }, cardOrder: { stand: ['kracht', 'benen', 'belasting', 'ritme', 'lopen', 'invloed'] }, strengthModel: { restAuto: false, showPlates: false },
};

// Never emptied, so not tried here. History and answers: the device keeps every row, whoever wrote it.
const HISTORY = [
  'illnessEpisodes', 'reentryWeeks', 'weightEntries', 'morningCheckIns', 'nightJudgments', 'sweatEntries', 'sweatPre', 'influences', 'weeklyHealthChecks', 'legEaseDays',
  'legAnswers', 'legFactorLog', 'externalOneRm', 'leavePeriods', 'weeklyIntentions', 'sportRestOffers', 'journey', 'zoneAnswers', 'strapWorn',
  'testJudgments', 'firstSheet', 'routeLongerDeclined', 'shelterAsked',
  // Per sport the choice on the device wins, and a training can point at a sport of your own.
  'sportHandling', 'customSports',
];
// "Laatste back-up" belongs to the device.
const STAYS = new Set([...HISTORY, 'lastExportedAt', 'lastBackupLogs']);

function sampleOf(key: string, type: string): unknown {
  const literals = [...type.matchAll(/'([^']*)'|\b(\d+)\b/g)].map((m) => m[1] ?? Number(m[2]));
  const candidates = [VALUES[key], ...literals, true, false, 1, 2, 3, 5, 10, 30, 60, 90, '2026-12-01', '2026-12-01T09:00:00.000Z', '20:00', 'x', ['x'], { x: 1 }, { x: true }];
  // The start of a direction only counts beside a direction.
  const beside = key === 'directionStart' ? { direction: DIRECTION_IDS[0] } : {};
  return candidates.find((value) => {
    if (value === undefined) return false;
    const skipped = { n: 0 };
    const clean = cleanSettings({ ...beside, [key]: value }, skipped) as Record<string, unknown>;
    return skipped.n === 0 && JSON.stringify(clean[key]) === JSON.stringify(value);
  });
}

const samples = Object.fromEntries([...settingTypes()].filter(([key]) => !STAYS.has(key)).map(([key, type]) => [key, sampleOf(key, type)]));
const keys = Object.keys(samples);
const stored = async () => (await SettingsRepo.get()) as unknown as Record<string, unknown>;

async function fileWith(settings: Record<string, unknown>): Promise<string> {
  await SettingsRepo.set(settings as Partial<AppSettings>);
  return backupFileText(await buildBackupEnvelope());
}

async function importFile(text: string): Promise<string> {
  const backup = await openBackupText(text);
  const selections = defaultActionsForMode('full_restore');
  const policy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, selections, policy);
  const snapshot = await createPreImportSnapshot(backup.settings);
  await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
  // Copies are ordered by their time in milliseconds.
  await new Promise((resolve) => setTimeout(resolve, 5));
  return snapshot.id;
}

// Which import is the oldest is told by the real clock, which moves between two imports.
beforeEach(() => { vi.useRealTimers(); });

describe('undoing an import empties what was empty', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('every setting has a value to try, or a reason not to', () => {
    expect(keys.filter((key) => samples[key] === undefined)).toEqual([]);
    expect([...STAYS].filter((key) => !settingTypes().has(key))).toEqual([]);
  });

  it('for every setting the app emptied', async () => {
    const text = await fileWith(samples);
    await SettingsRepo.set(Object.fromEntries(keys.map((key) => [key, undefined])));
    const snapshot = await importFile(text);
    const imported = await stored();
    expect(keys.filter((key) => imported[key] === undefined)).toEqual([]);

    await restoreSnapshot(snapshot);
    const after = await stored();
    expect(keys.filter((key) => after[key] !== undefined)).toEqual([]);
  });

  it('for every setting that was never there', async () => {
    const text = await fileWith(samples);
    await wipeAllData();
    const before = await stored();
    const snapshot = await importFile(text);
    const imported = await stored();
    expect(keys.filter((key) => imported[key] === undefined)).toEqual([]);

    await restoreSnapshot(snapshot);
    const after = await stored();
    expect(keys.filter((key) => JSON.stringify(after[key]) !== JSON.stringify(before[key]))).toEqual([]);
  });

  it('for a setting that was an empty object', async () => {
    const objects = keys.filter((key) => { const v = samples[key]; return typeof v === 'object' && v !== null && !Array.isArray(v) && key !== 'homeLocation' && key !== 'raceLeadIn' && key !== 'shortTestSeries'; });
    expect(objects).toContain('strengthModel');
    const text = await fileWith(samples);
    await wipeAllData();
    await SettingsRepo.set(Object.fromEntries(objects.map((key) => [key, {}])));
    const snapshot = await importFile(text);
    await restoreSnapshot(snapshot);
    const after = await stored();
    expect(objects.filter((key) => JSON.stringify(after[key] ?? {}) !== '{}')).toEqual([]);
  });

  // Per list a row of the device, one of the import and one from after it.
  const LISTS: Record<string, [unknown, unknown, unknown]> = {
    morningCheckIns: [{ date: '2026-11-01', legs: 'fris' }, { date: '2026-11-02', legs: 'spierpijn' }, { date: '2026-11-03', legs: 'fris' }],
    weeklyHealthChecks: [{ weekStart: '2026-11-02', trouble: 'geen' }, { weekStart: '2026-11-09', trouble: 'geen' }, { weekStart: '2026-11-16', trouble: 'geen' }],
    zoneAnswers: ['a', 'b', 'c'].map((logId, i) => ({ logId, answer: 'declined', date: `2026-11-0${i + 1}`, lthrTo: 170 })) as [unknown, unknown, unknown],
    strapWorn: ['log_a', 'log_b', 'log_c'],
    shelterAsked: ['g1', 'g2', 'g3'],
  };
  const LIST_KEYS = Object.keys(LISTS);
  const pick = (...rows: number[]) => Object.fromEntries(LIST_KEYS.map((key) => [key, rows.map((i) => LISTS[key][i])]));
  const listsNow = async () => { const now = await stored(); return Object.fromEntries(LIST_KEYS.map((key) => [key, now[key]])); };

  // The two lists of ids keep the newest last; which one came first does not matter here.
  const sorted = async (lists: Promise<Record<string, unknown>>) => { const now = await lists; return { ...now, strapWorn: [...(now.strapWorn as string[])].sort(), shelterAsked: [...(now.shelterAsked as string[])].sort() }; };

  it.each([['the device had rows', [0]], ['the device had none', []]])('the user\'s rows stay and those of the import go: %s', async (_name, own) => {
    const text = await fileWith(pick(1));
    await wipeAllData();
    if (own.length > 0) await SettingsRepo.set(pick(...own) as Partial<AppSettings>);
    const snapshot = await importFile(text);
    // Joined: what the file brings beside what was there.
    expect(await sorted(listsNow())).toEqual(pick(...own, 1));
    await SettingsRepo.set(pick(...own, 1, 2) as Partial<AppSettings>);
    await restoreSnapshot(snapshot);
    expect(await listsNow()).toEqual(pick(...own, 2));
  });

  it('an answer changed after the import wins over the one in the copy', async () => {
    await SettingsRepo.set({ morningCheckIns: [{ date: '2026-11-01', legs: 'fris' }] } as Partial<AppSettings>);
    const snapshot = await importFile(backupFileText(await buildBackupEnvelope()));
    await SettingsRepo.set({ morningCheckIns: [{ date: '2026-11-01', legs: 'spierpijn' }] } as Partial<AppSettings>);
    await restoreSnapshot(snapshot);
    expect((await stored()).morningCheckIns).toEqual([{ date: '2026-11-01', legs: 'spierpijn' }]);
  });

  it('an accepted threshold goes back with the number, so it can be offered again; a declined one stays', async () => {
    const accepted = { logId: 'b', answer: 'accepted', date: '2026-11-02', lthrFrom: 160, lthrTo: 170 };
    const declined = { logId: 'c', answer: 'declined', date: '2026-11-03', lthrTo: 175 };
    const line = { field: 'maxHr', value: 190, source: 'zelf', changedOn: '2026-11-04' };
    const text = await fileWith({ restDay: 3 });
    await wipeAllData();
    await SettingsRepo.set({ heartRate: { lthr: 160 } });
    const snapshot = await importFile(text);
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 }, zoneAnswers: [accepted, declined], heartRateHistory: [line] } as Partial<AppSettings>);
    await restoreSnapshot(snapshot);
    const after = await stored();
    expect([after.heartRate, after.zoneAnswers, after.heartRateHistory]).toEqual([{ lthr: 160 }, [declined], undefined]);
  });

  it('an import joins the answers: one given since the back-up stays, and on the same one the device wins', async () => {
    const text = await fileWith({ ...pick(0), morningCheckIns: [{ date: '2026-11-01', legs: 'fris' }, { date: '2026-11-03', legs: 'stijf' }] });
    await SettingsRepo.set(pick(0, 1, 2) as Partial<AppSettings>);
    await importFile(text);
    expect(await sorted(listsNow())).toEqual(pick(0, 1, 2));
  });

  it('an import keeps sixty mornings, and what falls out goes to the leg index', async () => {
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
    const morning = (n: number) => ({ date: day(n), legs: 'spierpijn' });
    const text = await fileWith({ morningCheckIns: Array.from({ length: 40 }, (_, i) => morning(79 - i)) });
    await wipeAllData();
    await SettingsRepo.set({ morningCheckIns: Array.from({ length: 40 }, (_, i) => morning(39 - i)) } as Partial<AppSettings>);
    await importFile(text);
    const now = await stored();
    const mornings = now.morningCheckIns as { date: string }[];
    expect([mornings.length, mornings[0].date, mornings.at(-1)!.date]).toEqual([60, day(59), day(0)]);
    expect((now.legAnswers as { date: string }[]).map((a) => a.date)).toEqual(Array.from({ length: 20 }, (_, i) => day(79 - i)));
  });

  it('an import that puts the threshold back takes the accepted answer along, so it can be offered again', async () => {
    const accepted = { logId: 'b', answer: 'accepted', date: '2026-11-02', lthrFrom: 160, lthrTo: 170 };
    const declined = { logId: 'c', answer: 'declined', date: '2026-11-03', lthrTo: 175 };
    const text = await fileWith({ heartRate: { lthr: 160 } });
    await SettingsRepo.set({ heartRate: { lthr: 170 }, zoneAnswers: [accepted, declined] } as Partial<AppSettings>);
    await importFile(text);
    const after = await stored();
    expect([after.heartRate, after.zoneAnswers]).toEqual([{ lthr: 160 }, [declined]]);
  });

  it.each(['undoing', 'importing'])('%s puts the maximum back, and then the source may bring its number again', async (way) => {
    const text = await fileWith(followed(185));
    const snapshot = await importFile(text);
    // As the app does it, with the line in the history that also says the number was taken over.
    await SettingsRepo.set(sourceMaxPatch(await SettingsRepo.get(), FROM_SOURCE, '2026-11-30')!);
    expect((await SettingsRepo.get()).heartRate).toEqual({ maxHr: 193 });
    if (way === 'undoing') await restoreSnapshot(snapshot);
    else await importFile(text);
    const after = await SettingsRepo.get();
    expect(after.heartRate).toEqual({ maxHr: 185 });
    expect(sourceMaxPatch(after, FROM_SOURCE, '2026-12-01')?.heartRate).toEqual({ maxHr: 193 });
  });

  it.each([['another', 180, {}], ['the same', 185, {}], ['the same, with an older number of the source', 185, { 'intervals.icu': 189 }]])('a number of the source that you put back stays refused after a file with %s maximum', async (_name, maxHr, sourceMaxApplied) => {
    const text = await fileWith({ ...followed(maxHr), sourceMaxApplied });
    await wipeAllData();
    await SettingsRepo.set(followed(185));
    await SettingsRepo.set(sourceMaxPatch(await SettingsRepo.get(), FROM_SOURCE, '2026-11-30')!);
    await SettingsRepo.set(backAnchor(await SettingsRepo.get(), 'maxHr', '2026-11-30')!);
    const snapshot = await importFile(text);
    const imported = await SettingsRepo.get();
    expect([imported.heartRate, sourceMaxPatch(imported, FROM_SOURCE, '2026-12-01')]).toEqual([{ maxHr }, undefined]);
    await restoreSnapshot(snapshot);
    const undone = await SettingsRepo.get();
    expect([undone.heartRate, sourceMaxPatch(undone, FROM_SOURCE, '2026-12-01')]).toEqual([{ maxHr: 185 }, undefined]);
  });

  it('a file with an older number of the same source: the newer one, never refused, may come again and an older refused one not', async () => {
    const from = (maxHr: number) => ({ ...FROM_SOURCE, maxHr });
    const take = async (maxHr: number) => SettingsRepo.set(sourceMaxPatch(await SettingsRepo.get(), from(maxHr), '2026-11-30')!);
    await SettingsRepo.set(followed(180));
    await take(184);
    await SettingsRepo.set(backAnchor(await SettingsRepo.get(), 'maxHr', '2026-11-30')!);
    await take(188);
    const text = backupFileText(await buildBackupEnvelope());
    await take(193);
    await importFile(text);
    const after = await SettingsRepo.get();
    expect(after.heartRate).toEqual({ maxHr: 188 });
    expect(sourceMaxPatch(after, FROM_SOURCE, '2026-12-01')?.heartRate).toEqual({ maxHr: 193 });
    const lower = { ...after, heartRate: { maxHr: 180 }, heartRateHistory: [...after.heartRateHistory!, ...followed(180, '2026-12-01').heartRateHistory!] };
    expect(sourceMaxPatch(lower, from(184), '2026-12-01')).toBeUndefined();
  });

  it('a resting heart rate that you put back stays your own choice after an import, and an automatic one stays automatic', async () => {
    const rest = (value: number) => ({ days: 20, value, lastDay: todayISO() });
    const auto = async (value: number) => SettingsRepo.set(restPatch(await SettingsRepo.get(), rest(value), todayISO())!);
    await auto(50);
    const automatic = backupFileText(await buildBackupEnvelope());
    await auto(53);
    await SettingsRepo.set(backRest(await SettingsRepo.get(), rest(53), todayISO())!);
    const own = backupFileText(await buildBackupEnvelope());
    await auto(57);
    await importFile(own);
    expect(restState(await SettingsRepo.get())).toEqual({ kind: 'manual', value: 50, ref: 53 });
    expect(restPatch(await SettingsRepo.get(), rest(53), todayISO())).toBeUndefined();
    await auto(57);
    await importFile(automatic);
    expect(restState(await SettingsRepo.get())).toEqual({ kind: 'auto', value: 50 });
  });

  it('a resting heart rate you typed stays your own choice when the joined lines have another one last', async () => {
    const line = (value: number, changedOn: string, over: object = {}) => ({ field: 'restingHr', value, source: 'zelf', changedOn, ...over });
    const text = await fileWith({ heartRate: { restingHr: 52 }, heartRateHistory: [line(52, '2026-11-05', { against: 56 })] });
    await SettingsRepo.set({ heartRate: { restingHr: 55 }, heartRateHistory: [line(55, '2026-11-02'), line(58, '2026-11-06', { source: 'ochtenden', auto: true }), line(55, '2026-11-07', { back: true, against: 58 })] } as Partial<AppSettings>);
    await importFile(text);
    const after = await SettingsRepo.get();
    expect(restState(after)).toEqual({ kind: 'manual', value: 52, ref: 56 });
    // The number stands there twice in a row; one tap back still gives the one before it, and the one after that works.
    expect(previousAnchor(after, 'restingHr')?.value).toBe(55);
    const back = { ...after, ...backAnchor(after, 'restingHr', todayISO())! };
    expect([back.heartRate?.restingHr, currentAnchor(back, 'restingHr')?.value, previousAnchor(back, 'restingHr')]).toEqual([55, 55, undefined]);
    await importFile(text);
    expect((await SettingsRepo.get()).heartRateHistory).toEqual(after.heartRateHistory);
  });

  it('the same number, automatic here and your own in the file: the file decides', async () => {
    const text = await fileWith({ heartRate: { restingHr: 52 }, heartRateHistory: [{ field: 'restingHr', value: 52, source: 'zelf', changedOn: '2026-11-05', against: 56 }] });
    await SettingsRepo.set({ heartRateHistory: [{ field: 'restingHr', value: 52, source: 'ochtenden', changedOn: '2026-11-10', auto: true }] } as Partial<AppSettings>);
    await importFile(text);
    expect(restState(await SettingsRepo.get())).toEqual({ kind: 'manual', value: 52, ref: 56 });
  });

  it('a number that you refused since the import stays refused when the import is undone', async () => {
    const text = await fileWith({ ...followed(185), sourceMaxApplied: { horloge: 188 } });
    await wipeAllData();
    await SettingsRepo.set(followed(180));
    const snapshot = await importFile(text);
    await SettingsRepo.set(sourceMaxPatch(await SettingsRepo.get(), FROM_SOURCE, '2026-11-30')!);
    await SettingsRepo.set(backAnchor(await SettingsRepo.get(), 'maxHr', '2026-11-30')!);
    await restoreSnapshot(snapshot);
    const undone = await SettingsRepo.get();
    expect([undone.heartRate, undone.sourceMaxApplied]).toEqual([{ maxHr: 180 }, { 'intervals.icu': 193 }]);
  });

  it('an import loses no line of the heart rate and no muscle budget, and the number keeps its origin', async () => {
    const file = { heartRate: { maxHr: 185 }, heartRateHistory: [{ field: 'maxHr', value: 185, source: 'testloop', measuredOn: '2026-10-01', changedOn: '2026-10-02' }] };
    const row = (date: string, to: number) => ({ date, muscle: 'quadriceps', from: 10, to, reason: 'eigen keuze' });
    const text = await fileWith({ ...file, strengthModel: { budgetChanges: [row('2026-10-01', 12), row('2026-10-05', 13)] } } as unknown as Record<string, unknown>);
    await SettingsRepo.set(typeAnchor(await SettingsRepo.get(), 'maxHr', 190, '2026-11-01')!);
    const own = await SettingsRepo.get();
    await SettingsRepo.set({ strengthModel: { ...own.strengthModel, budgetChanges: [...own.strengthModel!.budgetChanges!, row('2026-11-01', 8)] } } as Partial<AppSettings>);
    await importFile(text);
    const after = await SettingsRepo.get();
    expect(after.heartRate).toEqual({ maxHr: 185 });
    expect(after.heartRateHistory!.map((e) => [e.value, e.source])).toEqual([[185, 'testloop'], [190, 'zelf'], [185, 'testloop']]);
    expect(currentAnchor(after, 'maxHr')).toMatchObject({ source: 'testloop', measuredOn: '2026-10-01' });
    expect(after.strengthModel!.budgetChanges!.map((r) => r.to)).toEqual([12, 13, 8]);
    // Once more adds nothing.
    await importFile(text);
    expect((await SettingsRepo.get()).heartRateHistory).toEqual(after.heartRateHistory);
  });

  it('imports that keep failing leave one copy, not one per try', async () => {
    const text = await fileWith({ restDay: 3 });
    await wipeAllData();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push(await importFile(text));
    for (let i = 0; i < 4; i++) {
      const write = vi.spyOn(IDBObjectStore.prototype, 'clear').mockImplementation(() => { throw new Error('vol'); });
      await expect(importFile(text)).rejects.toThrow();
      write.mockRestore();
    }
    const left = await BackupSnapshotsRepo.getAll();
    expect([left.length, ids.every((id) => left.some((s) => s.id === id))]).toEqual([4, true]);
    await importFile(text);
    expect((await BackupSnapshotsRepo.getAll()).some((s) => s.unused)).toBe(false);
  });

  it('a number of the source that you put back yourself stays away when the maximum does not change', async () => {
    const text = await fileWith({ heartRate: { maxHr: 185 } });
    await SettingsRepo.set({ sourceMaxApplied: { 'intervals.icu': 193 } });
    await importFile(text);
    expect((await stored()).sourceMaxApplied).toEqual({ 'intervals.icu': 193 });
  });

  it('a write that fails keeps every copy, and leaves none of its own', async () => {
    const text = await fileWith({ restDay: 3 });
    await wipeAllData();
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push(await importFile(text));
    const write = vi.spyOn(IDBObjectStore.prototype, 'clear').mockImplementation(() => { throw new Error('vol'); });
    await expect(restoreSnapshot(ids[0])).rejects.toThrow('Er is niets gewijzigd');
    write.mockRestore();
    const left = await BackupSnapshotsRepo.getAll();
    expect(left.map((s) => s.id).sort()).toEqual([...ids].sort());
    await restoreSnapshot(ids[0]);
    expect((await stored()).restDay).toBeUndefined();
    expect(await BackupSnapshotsRepo.getAll()).toHaveLength(5);
  });

  describe('two imports, and then the oldest copy', () => {
    const B = () => ({ ...samples, ...pick(1) });

    it('what only the second brought goes too, and the rows of the user stay', async () => {
      const second = await fileWith(B());
      await wipeAllData();
      const first = await fileWith({ restDay: 3 });
      await wipeAllData();
      await SettingsRepo.set(pick(0) as Partial<AppSettings>);
      const before = await stored();
      const oldest = await importFile(first);
      // Between the two imports: the second one writes its own list over this row.
      await SettingsRepo.set(pick(0, 2) as Partial<AppSettings>);
      await importFile(second);
      await restoreSnapshot(oldest);
      const after = await stored();
      expect(keys.filter((key) => JSON.stringify(after[key]) !== JSON.stringify(before[key]))).toEqual([]);
      expect(await listsNow()).toEqual(pick(0, 2));
    });

    it('with an oldest copy of an older version: preferences to the advice, what the newer copy knows goes, and no row is lost', async () => {
      const second = await fileWith(B());
      await wipeAllData();
      const first = await fileWith({ restDay: 3 });
      await wipeAllData();
      await SettingsRepo.set(pick(0) as Partial<AppSettings>);
      const oldest = await importFile(first);
      const { absentSettings: _a, importedRows: _r, knownPreferences: _k, ...older } = (await BackupSnapshotsRepo.getAll()).find((s) => s.id === oldest)!;
      await BackupSnapshotsRepo.put(older);
      await SettingsRepo.set(pick(0, 2) as Partial<AppSettings>);
      await importFile(second);
      await restoreSnapshot(oldest);
      const after = await stored();
      expect([after.heatPace, after.airQuality, after.homeLocation, after.strengthModel]).toEqual([undefined, undefined, undefined, undefined]);
      expect(await listsNow()).toEqual(pick(0, 2));
    });

    const typed = (name: string, maxHr: number) => ({ homeLocation: { name, lat: 1, lon: 1 }, heartRate: { maxHr } });

    it('a value the user typed between the imports comes back, not that of the second import', async () => {
      const second = await fileWith(typed('Plek 9', 200));
      await wipeAllData();
      const first = await fileWith({ restDay: 3 });
      await wipeAllData();
      const oldest = await importFile(first);
      await SettingsRepo.set(typed('Plek 1', 180) as Partial<AppSettings>);
      await importFile(second);
      await restoreSnapshot(oldest);
      const after = await stored();
      expect([after.homeLocation, after.heartRate, after.restDay]).toEqual([typed('Plek 1', 180).homeLocation, { maxHr: 180 }, undefined]);
    });

    it('an answer of the user that came back through their own back-up is not taken for one of an import', async () => {
      const first = await fileWith(pick(1));
      await wipeAllData();
      const wrong = await fileWith({ restDay: 3, ...Object.fromEntries(LIST_KEYS.map((key) => [key, []])) });
      await wipeAllData();
      await SettingsRepo.set(pick(0) as Partial<AppSettings>);
      const oldest = await importFile(first);
      const own = await fileWith(pick(1, 2));
      await importFile(wrong);
      await importFile(own);
      await restoreSnapshot(oldest);
      expect(await listsNow()).toEqual(pick(0, 2));
    });

    it('three imports with something of the user between each', async () => {
      const files: string[] = [];
      for (const n of [7, 8, 9]) {
        files.push(await fileWith({ ...typed(`Plek ${n}`, 190 + n), strapWorn: [`file_${n}`], morningCheckIns: [{ date: `2026-10-0${n}`, legs: 'stijf' }] }));
        await wipeAllData();
      }
      const own = async (n: number) => {
        const now = await stored();
        await SettingsRepo.set({ ...typed(`Eigen ${n}`, 170 + n), strapWorn: [...((now.strapWorn as string[]) ?? []), `own_${n}`], morningCheckIns: [...((now.morningCheckIns as unknown[]) ?? []), { date: `2026-11-0${n}`, legs: 'fris' }] } as Partial<AppSettings>);
      };
      const copies: string[] = [];
      for (const n of [1, 2, 3]) {
        await own(n);
        copies.push(await importFile(files[n - 1]));
      }
      await own(4);
      // Undoing only the third leaves what the first two did: their rows, beside the own ones.
      for (const [n, straps, mornings] of [
        [3, ['file_7', 'file_8', 'own_1', 'own_2', 'own_3', 'own_4'], ['2026-10-07', '2026-10-08', '2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04']],
        [1, ['own_1', 'own_2', 'own_3', 'own_4'], ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04']],
      ] as const) {
        await restoreSnapshot(copies[n - 1]);
        const after = await stored();
        expect(after.homeLocation).toEqual(typed(`Eigen ${n}`, 0).homeLocation);
        expect(after.heartRate).toEqual({ maxHr: 170 + n });
        expect([...(after.strapWorn as string[])].sort()).toEqual(straps);
        expect((after.morningCheckIns as { date: string }[]).map((m) => m.date)).toEqual(mornings);
      }
    });

    it('going back twice does not take the rows of the user for those of an import', async () => {
      const file = await fileWith(pick(1));
      await wipeAllData();
      await SettingsRepo.set(pick(0) as Partial<AppSettings>);
      const oldest = await importFile(file);
      await SettingsRepo.set(pick(0, 2) as Partial<AppSettings>);
      const newer = await importFile(file);
      await restoreSnapshot(newer);
      expect(await listsNow()).toEqual(pick(0, 2));
      await restoreSnapshot(oldest);
      expect(await listsNow()).toEqual(pick(0, 2));
    });
  });

  it('of the Forge settings only the level stays, which is history', async () => {
    const line = { from: '2026-11-01', level: 'gevorderd', source: 'eigen' };
    const text = await fileWith({ strengthModel: { restAuto: false, showPlates: false } });
    await wipeAllData();
    const snapshot = await importFile(text);
    await SettingsRepo.set({ strengthModel: { restAuto: false, showPlates: false, levelHistory: [line] } } as Partial<AppSettings>);
    await restoreSnapshot(snapshot);
    expect((await stored()).strengthModel).toEqual({ levelHistory: [line] });
  });

  it('a preference goes back to the moment of the copy, but not one that a newer version added since', async () => {
    const text = await fileWith({ restDay: 3 });
    await wipeAllData();
    const id = await importFile(text);
    const copy = (await BackupSnapshotsRepo.getAll()).find((s) => s.id === id)!;
    await BackupSnapshotsRepo.put({ ...copy, knownPreferences: copy.knownPreferences!.filter((key) => key !== 'airQuality') });
    await SettingsRepo.set({ heatPace: false, airQuality: false });
    await restoreSnapshot(id);
    const after = await stored();
    expect([after.restDay, after.heatPace, after.airQuality]).toEqual([undefined, undefined, false]);
  });

  it('a copy of an older version, without the list, empties nothing by guessing', async () => {
    const text = await fileWith({ homeLocation: samples.homeLocation });
    await wipeAllData();
    const id = await importFile(text);
    const { absentSettings: _a, importedRows: _r, knownPreferences: _k, ...older } = (await BackupSnapshotsRepo.getAll()).find((s) => s.id === id)!;
    await BackupSnapshotsRepo.put(older);
    await restoreSnapshot(id);
    expect((await stored()).homeLocation).toEqual(samples.homeLocation);
  });
});
