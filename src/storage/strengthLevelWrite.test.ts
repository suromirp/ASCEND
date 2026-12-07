// ASCEND: je niveau schrijven in één settings-transactie, vers gelezen, alleen aanvullen (Warden fase 4, punt C).
import { beforeEach, describe, expect, it } from 'vitest';
import { acceptLevelProposal, chooseLevel, declineLevelProposal } from '../engine/strengthLevel';
import type { StrengthSettings } from '../engine/strengthSettings';
import { MetaRepo, SettingsRepo, wipeAllData, type AppSettings } from './database';
import { withLevelMode } from '../engine/levelParts';
import { levelOnly, writeLevelChange, type SettingsUpdate } from './strengthLevelWrite';

const DAY = '2026-12-07';
const entry = (level: 'beginner' | 'gevorderd' | 'ervaren', from: string, source: 'zelf' | 'profiel' | 'voorstel' = 'zelf') => ({ level, from, source });
const proposal = { steps: [{ from: 'beginner' as const, to: 'gevorderd' as const, rows: [] }], newest: { id: 'lift:squat:2|man', milestoneId: 'lift:squat:2', clearedDate: '2026-12-03', sourceSessionLogId: 'l1' } };

describe('levelOnly', () => {
  it('neemt alleen nieuwe regels achteraan en nieuwe dagen in levelAsked', () => {
    const fresh: StrengthSettings = { levelHistory: [entry('beginner', '2026-08-01', 'profiel')], forgeMode: 'slim' } as StrengthSettings;
    const next = chooseLevel(fresh, 'gevorderd', DAY, 'zelf');
    expect(levelOnly(fresh, next)?.levelHistory).toEqual([entry('beginner', '2026-08-01', 'profiel'), entry('gevorderd', DAY)]);
    expect(levelOnly(fresh, next)).toMatchObject({ forgeMode: 'slim' });
  });

  it('een functie die een regel weghaalt of andere velden verandert raakt niets', () => {
    const fresh = { levelHistory: [entry('beginner', '2026-08-01'), entry('gevorderd', '2026-09-01')], forgeMode: 'slim' } as StrengthSettings;
    expect(levelOnly(fresh, { levelHistory: [entry('ervaren', DAY)] })).toBe(fresh);
    expect(levelOnly(fresh, { ...fresh, forgeMode: 'vast' } as StrengthSettings)).toBe(fresh);
  });

  it('de stand levelMode gaat mee, maar geen regel; een onbekende waarde of een ontbrekende doet niets', () => {
    const fresh = { levelHistory: [entry('gevorderd', '2026-08-01', 'profiel')], forgeMode: 'slim' } as StrengthSettings;
    const on = levelOnly(fresh, { ...fresh, levelMode: 'onderdeel' });
    expect(on).toMatchObject({ levelMode: 'onderdeel', forgeMode: 'slim', levelHistory: fresh.levelHistory });
    expect(levelOnly(fresh, { ...fresh, levelMode: 'raar' as 'een' })).toBe(fresh);
    expect(levelOnly(on, { levelHistory: [] })).toBe(on);
    expect(levelOnly(on, { ...on, levelMode: 'onderdeel' })).toBe(on);
  });

  it('een oudere dag in levelAsked zet een nieuwere niet terug', () => {
    const fresh = { levelAsked: { a: '2026-12-01' } } as StrengthSettings;
    expect(levelOnly(fresh, { levelAsked: { a: '2026-11-01', b: DAY } })?.levelAsked).toEqual({ a: '2026-12-01', b: DAY });
  });
});

describe('writeLevelChange', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('leest vers: een ander tabblad dat net iets aan het krachtmodel veranderde blijft staan', async () => {
    // Het scherm rekende met een oud model in geheugen; intussen zette een ander tabblad forgeMode en een regel.
    await SettingsRepo.set({ strengthModel: { forgeMode: 'slim', levelHistory: [entry('beginner', '2026-08-01', 'profiel')] } as StrengthSettings });
    const at = `${DAY}T10:00:00.000Z`;
    const after = await writeLevelChange((m) => chooseLevel(m, 'gevorderd', DAY, 'zelf'), undefined, () => at);
    expect(after.strengthModel).toMatchObject({ forgeMode: 'slim' });
    // De nieuwe regel krijgt het tijdstip (R31); de oude blijft zoals hij was.
    expect(after.strengthModel?.levelHistory).toEqual([entry('beginner', '2026-08-01', 'profiel'), { ...entry('gevorderd', DAY), at }]);
    expect((await SettingsRepo.get()).strengthModel?.levelHistory).toHaveLength(2);
  });

  it('twee tabbladen die tegelijk kiezen: beide regels staan er', async () => {
    await Promise.all([
      writeLevelChange((m) => chooseLevel(m, 'gevorderd', DAY, 'zelf')),
      writeLevelChange((m) => acceptLevelProposal(m, { ...proposal, steps: [{ ...proposal.steps[0], part: 'benen' }] }, DAY)),
    ]);
    const history = (await SettingsRepo.get()).strengthModel?.levelHistory ?? [];
    expect(history.map((e) => [e.level, e.part ?? null])).toEqual([['gevorderd', null], ['gevorderd', 'benen']]);
  });

  it('Liever niet schrijft alleen levelAsked', async () => {
    await SettingsRepo.set({ strengthModel: { levelHistory: [entry('beginner', '2026-08-01', 'profiel')] } as StrengthSettings });
    const after = await writeLevelChange((m) => declineLevelProposal(m, proposal, DAY));
    expect(after.strengthModel?.levelAsked).toEqual({ 'lift:squat:2|man': DAY });
    expect(after.strengthModel?.levelHistory).toHaveLength(1);
  });

  it('een keuze op het tweede blad: precies één regel met dat part en bron zelf, niets gewijzigd, de reeks zonder part blijft (E4b.3)', async () => {
    const before = [entry('gevorderd', '2026-08-01', 'profiel'), { ...entry('beginner', '2026-09-01'), part: 'boven' as const }];
    await SettingsRepo.set({ strengthModel: { levelMode: 'onderdeel', levelHistory: before } as StrengthSettings });
    const after = await writeLevelChange((m) => chooseLevel(m, 'ervaren', DAY, 'zelf', 'benen'), undefined, () => `${DAY}T09:00:00.000Z`);
    const list = after.strengthModel?.levelHistory ?? [];
    expect(list.slice(0, 2)).toEqual(before);
    expect(list).toHaveLength(3);
    expect(list[2]).toMatchObject({ level: 'ervaren', from: DAY, source: 'zelf', part: 'benen' });
    expect(after.strengthModel?.levelMode).toBe('onderdeel');
  });

  it('de stand wisselen schrijft alleen levelMode, vers gelezen; terug laat alle regels staan (E4b.2, E4b.7)', async () => {
    const history = [entry('gevorderd', '2026-08-01', 'profiel'), { ...entry('beginner', '2026-09-01'), part: 'benen' as const }];
    await SettingsRepo.set({ strengthModel: { levelHistory: history, forgeMode: 'slim' } as StrengthSettings });
    const on = await writeLevelChange((m) => withLevelMode(m, 'onderdeel'));
    expect(on.strengthModel).toMatchObject({ levelMode: 'onderdeel', forgeMode: 'slim' });
    expect(on.strengthModel?.levelHistory).toEqual(history);
    const off = await writeLevelChange((m) => withLevelMode(m, 'een'));
    expect(off.strengthModel?.levelMode).toBe('een');
    expect(off.strengthModel?.levelHistory).toEqual(history);
  });

  it('gebruikt één transactie (de update van MetaRepo)', async () => {
    let calls = 0;
    const update: SettingsUpdate = (change) => { calls += 1; return MetaRepo.update<AppSettings>('settings', change); };
    await writeLevelChange((m) => chooseLevel(m, 'ervaren', DAY, 'zelf'), update);
    expect(calls).toBe(1);
  });
});
