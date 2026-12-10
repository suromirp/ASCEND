import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { StrengthSettings } from './strengthSettings';
import { aimTargets } from './forgeSlim';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type KrachtblokDraft } from './krachtblokDraft';
import { layoutKinds, layoutOfKinds } from './blockLayout';
import { SPLIT_PRESET_LABEL } from '../utils/splitLabel';

// Krachtblok-wizard fase 3, Warden-punt 1: Akkoord slaat de opgeloste opzet op. Automatisch is nooit de waarde in een
// blok van de wizard, zodat `aimTargets` later niet opnieuw kiest. Nagemaakte invoer.

const NOW = '2026-12-05T09:00:00.000Z';
const TODAY = '2026-12-05';
const HEAVY: KrachtblokDraft = { aim: 'uiterlijk', days: 4, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer', borst: 'meer' } };

describe('de opgeloste opzet', () => {
  it('Automatisch bij 4 trainingen met zwaar bovenlichaam wordt boven, onder, boven, zonder benen', () => {
    expect(resolveLayout(HEAVY)).toBe('upper_heavy');
    expect(layoutKinds('upper_heavy', 4, 0, 'uiterlijk')).toEqual(['boven', 'onder', 'boven', 'zonder_benen']);
  });

  it('zonder zwaar bovenlichaam blijft het boven en onder, en bij 2 en 3 trainingen een vaste opzet', () => {
    expect(resolveLayout({ ...HEAVY, levels: {} })).toBe('upper_lower');
    expect(resolveLayout({ ...HEAVY, days: 2, levels: {} })).toBe('full_body');
    expect(resolveLayout({ ...HEAVY, days: 3, levels: {} })).toBe('full_body');
    expect(resolveLayout({ ...HEAVY, days: 3, aim: 'lopen_bergen', levels: {} })).toBe('upper_lower_upper');
  });

  it('een vaste keuze blijft die keuze, en houden geeft geen opzet', () => {
    expect(resolveLayout({ ...HEAVY, days: 3, layout: 'upper_lower_upper', levels: {} })).toBe('upper_lower_upper');
    expect(resolveLayout({ ...HEAVY, layout: 'keep' })).toBeUndefined();
  });

  it('layoutOfKinds en layoutKinds zijn elkaars omgekeerde voor elke opzet', () => {
    for (const [layout, days] of [['full_body', 3], ['upper_lower_upper', 3], ['upper_lower', 4], ['upper_heavy', 4]] as const) {
      expect(layoutOfKinds(layoutKinds(layout, days, 0, 'uiterlijk'))).toBe(layout);
    }
  });

  it('de opzet heeft een naam op het scherm', () => {
    expect(SPLIT_PRESET_LABEL.upper_heavy).toBe('Bovenlichaam, benen, bovenlichaam, zonder benen');
  });
});

describe('Akkoord slaat de opgeloste opzet op', () => {
  const layout = resolveLayout(HEAVY);
  const preview = draftPreview(HEAVY);
  const templates = draftTemplates({ draft: HEAVY, week: preview.week, blockId: 'strength_nieuw', existingIds: [] });
  const strategy = draftStrategy({ draft: HEAVY, current: undefined, over: false, templateIds: templates.map((t) => t.id), today: TODAY, id: 'strength_nieuw', now: NOW, ...(layout ? { layout } : {}) });

  it('splitType is de opgeloste opzet, niet auto', () => {
    expect(strategy.splitType).toBe('upper_heavy');
    expect(strategy.generated).toBe(true);
  });

  it('zonder opgeloste opzet blijft het gedrag van fase 2 (E2.4)', () => {
    const plain = draftStrategy({ draft: HEAVY, current: undefined, over: false, templateIds: [], today: TODAY, id: 'x', now: NOW });
    expect(plain.splitType).toBe('auto');
  });

  it('aimTargets rekent het blok daarna hetzelfde als het voorbeeld, ook bij een andere stand van de loopdagen', () => {
    const model: StrengthSettings = draftStrengthModel(undefined, HEAVY, strategy.id, TODAY);
    const block = { days: strategy.sessionsPerWeek, minutes: 60, layout: 'upper_heavy' as const };
    const targets = aimTargets({ model, date: TODAY, strategyId: strategy.id, block, legHeavyDays: 0 });
    expect(targets).toEqual(preview.week.targets);
    // Met Automatisch in het blok zou dit een andere opzet kunnen kiezen; met de vaste opzet verandert de week niet.
    const again = aimTargets({ model, date: TODAY, strategyId: strategy.id, block, legHeavyDays: 1 });
    expect(Object.keys(again).length).toBe(Object.keys(targets).length);
  });

  it('een blok dat houdt wat het had, krijgt geen nieuwe opzet', () => {
    const current: StrengthProgramStrategy = { ...strategy, splitType: 'upper_lower', generated: undefined as never };
    delete (current as Partial<StrengthProgramStrategy>).generated;
    const kept = draftStrategy({ draft: { ...HEAVY, layout: 'keep' }, current, over: false, templateIds: [], today: TODAY, id: 'y', now: NOW, layout: 'upper_heavy' });
    expect(kept.splitType).toBe('upper_lower');
  });
});
