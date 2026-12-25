import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { migrateDirection, migrateStartChoices, migrateWaveSettings } from '../core/migrations';

describe('migrateDirection', () => {
  it('keeps known values', () => {
    expect(migrateDirection({ direction: 'improve', directionStart: '2026-10-26', weekBudget: { minutes: 135, strength: 3, doubleHard: false } })).toEqual({
      value: { direction: 'improve', directionStart: '2026-10-26', weekBudget: { minutes: 135, strength: 3, doubleHard: false } },
      skipped: 0,
    });
  });

  it('leaves an empty file as it was', () => {
    expect(migrateDirection({})).toEqual({ value: {}, skipped: 0 });
  });

  it('drops unknown values and counts them', () => {
    expect(migrateDirection({ direction: 'doel', directionStart: '2026-10-27', weekBudget: { minutes: 5, strength: 9, doubleHard: 'ja' } })).toEqual({ value: {}, skipped: 5 });
    expect(migrateDirection({ weekBudget: 'veel' })).toEqual({ value: {}, skipped: 1 });
  });

  it('saves the direction when only the start is wrong', () => {
    expect(migrateDirection({ direction: 'easy', directionStart: '2026-10-28' })).toEqual({ value: { direction: 'easy' }, skipped: 1 });
  });

  it('saves no start without a direction', () => {
    expect(migrateDirection({ directionStart: '2026-10-26' })).toEqual({ value: {}, skipped: 1 });
  });
});

describe('migrateWaveSettings', () => {
  it('keeps only a known beginner start', () => {
    expect(migrateWaveSettings({ beginnerStart: 'ja' })).toEqual({ value: { beginnerStart: 'ja' }, skipped: 0 });
    expect(migrateWaveSettings({ beginnerStart: 'soms' })).toEqual({ value: {}, skipped: 1 });
    expect(migrateWaveSettings({})).toEqual({ value: {}, skipped: 0 });
  });

  it('keeps only a known build of the start; without the field it stays without (normal until Akkoord)', () => {
    expect(migrateWaveSettings({ beginnerBuild: 'licht' })).toEqual({ value: { beginnerBuild: 'licht' }, skipped: 0 });
    expect(migrateWaveSettings({ beginnerBuild: 'gewoon' })).toEqual({ value: { beginnerBuild: 'gewoon' }, skipped: 0 });
    expect(migrateWaveSettings({ beginnerBuild: 'zwaar' })).toEqual({ value: {}, skipped: 1 });
  });

  it('keeps only the Akkoord on the ladder; an old file without stays without (very light from before the ladder)', () => {
    expect(migrateWaveSettings({ beginnerBuild: 'licht', beginnerLadder: 'agreed' })).toEqual({ value: { beginnerBuild: 'licht', beginnerLadder: 'agreed' }, skipped: 0 });
    expect(migrateWaveSettings({ beginnerBuild: 'licht', beginnerLadder: 'ja' })).toEqual({ value: { beginnerBuild: 'licht' }, skipped: 1 });
    expect(migrateWaveSettings({ beginnerBuild: 'licht' })).toEqual({ value: { beginnerBuild: 'licht' }, skipped: 0 });
  });

  it('keeps only a known length and the light week', () => {
    expect(migrateWaveSettings({ waves: { length: 6, lightWeek: false } })).toEqual({ value: { waves: { length: 6, lightWeek: false } }, skipped: 0 });
    expect(migrateWaveSettings({ waves: { length: 4 } })).toEqual({ value: {}, skipped: 0 });
    expect(migrateWaveSettings({ waves: { length: 9, lightWeek: 'nee' } })).toEqual({ value: {}, skipped: 2 });
    expect(migrateWaveSettings({ waves: 'lang' })).toEqual({ value: {}, skipped: 1 });
  });

  it('keeps the review and the step up, and an answer as date', () => {
    expect(migrateWaveSettings({ waves: { review: false, weeksForStep: 2 }, waveReviewDone: '2026-11-23' })).toEqual({ value: { waves: { review: false, weeksForStep: 2 }, waveReviewDone: '2026-11-23' }, skipped: 0 });
    expect(migrateWaveSettings({ waves: { review: 'nee', weeksForStep: 9 }, waveReviewDone: 7 })).toEqual({ value: {}, skipped: 3 });
  });

  it('keeps only a real Akkoord on neutral waves', () => {
    expect(migrateWaveSettings({ noGoalWaves: 'agreed' })).toEqual({ value: { noGoalWaves: 'agreed' }, skipped: 0 });
    expect(migrateWaveSettings({ noGoalWaves: true })).toEqual({ value: {}, skipped: 1 });
  });
});

describe('direction and week budget in the back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('the Akkoord on neutral waves travels along, an old file without stays without', async () => {
    await SettingsRepo.set({ noGoalWaves: 'agreed' });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.noGoalWaves).toBe('agreed');
    await SettingsRepo.set({ noGoalWaves: undefined });
    const old = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(old.settings?.noGoalWaves).toBeUndefined();
  });

  it('travel along in the settings', async () => {
    await SettingsRepo.set({ direction: 'stronger', directionStart: '2026-10-26', weekBudget: { minutes: 105, strength: 3 } });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.direction).toBe('stronger');
    expect(back.settings?.directionStart).toBe('2026-10-26');
    expect(back.settings?.weekBudget).toEqual({ minutes: 105, strength: 3 });
  });

  it('the beginner start travels along, a nonsense value does not', async () => {
    await SettingsRepo.set({ beginnerStart: 'nee' });
    expect(normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope()))).settings?.beginnerStart).toBe('nee');
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, beginnerStart: 'soms' };
    expect(normalizeBackupToCurrentModel(envelope).settings?.beginnerStart).toBeUndefined();
  });

  it('the build of the start travels along, a nonsense value does not, an old file stays without', async () => {
    expect(normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope()))).settings?.beginnerBuild).toBeUndefined();
    await SettingsRepo.set({ beginnerBuild: 'gewoon' });
    expect(normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope()))).settings?.beginnerBuild).toBe('gewoon');
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, beginnerBuild: 'zwaar' };
    expect(normalizeBackupToCurrentModel(envelope).settings?.beginnerBuild).toBeUndefined();
  });

  it('the Akkoord on the ladder travels along; a back-up from before the ladder imports as it was', async () => {
    await SettingsRepo.set({ beginnerBuild: 'licht' });
    const old = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope()))).settings;
    expect(old?.beginnerBuild).toBe('licht');
    expect(old?.beginnerLadder).toBeUndefined();
    await SettingsRepo.set({ beginnerBuild: 'licht', beginnerLadder: 'agreed' });
    expect(normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope()))).settings?.beginnerLadder).toBe('agreed');
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, beginnerLadder: true };
    expect(normalizeBackupToCurrentModel(envelope).settings?.beginnerLadder).toBeUndefined();
  });

  it('the answer from the start travels along, an unknown key or value does not', async () => {
    await SettingsRepo.set({ beginnerStart: 'nee', startChoices: { beginnerStart: 'nee' } });
    expect(normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope()))).settings?.startChoices).toEqual({ beginnerStart: 'nee' });
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, startChoices: { beginnerStart: 'soms', ambition: 'stevig' } };
    expect(normalizeBackupToCurrentModel(envelope).settings?.startChoices).toEqual({});
    expect(migrateStartChoices({ beginnerStart: 'ja' })).toEqual({ value: { beginnerStart: 'ja' }, skipped: 0 });
    expect(migrateStartChoices('ja')).toEqual({ skipped: 1 });
  });

  it('an older back-up without these fields imports as before', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.direction).toBeUndefined();
    expect(back.settings?.directionStart).toBeUndefined();
    expect(back.settings?.weekBudget).toBeUndefined();
  });

  it('a damaged value is left out instead of saved', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, direction: 'zweven', directionStart: 7, weekBudget: { minutes: 'veel' } };
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.direction).toBeUndefined();
    expect(back.settings?.directionStart).toBeUndefined();
    expect(back.settings?.weekBudget).toBeUndefined();
  });
});
