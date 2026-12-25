import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { aimTargets } from '../session/forgeSlim';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type StrengthBlockDraft } from './strengthBlockDraft';
import { layoutKinds, layoutOfKinds } from './blockLayout';
import { SPLIT_PRESET_LABEL } from '../../../utils/splitLabel';

// Akkoord stores the resolved layout and never Automatisch, so `aimTargets` does not choose again later.

const NOW = '2026-12-05T09:00:00.000Z';
const TODAY = '2026-12-05';
const HEAVY: StrengthBlockDraft = { aim: 'hypertrofie', days: 4, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer', borst: 'meer' } };

describe('the resolved layout', () => {
  it('Automatisch at 4 trainings with a heavy upper body becomes upper, lower, upper, without legs', () => {
    expect(resolveLayout(HEAVY)).toBe('upper_heavy');
    expect(layoutKinds('upper_heavy', 4, 0, 'hypertrofie')).toEqual(['boven', 'onder', 'boven', 'zonder_benen']);
  });

  it('without a heavy upper body it stays upper and lower, and at 2 and 3 trainings a fixed layout', () => {
    expect(resolveLayout({ ...HEAVY, levels: {} })).toBe('upper_lower');
    expect(resolveLayout({ ...HEAVY, days: 2, levels: {} })).toBe('full_body');
    expect(resolveLayout({ ...HEAVY, days: 3, levels: {} })).toBe('full_body');
    expect(resolveLayout({ ...HEAVY, days: 3, aim: 'lopen_bergen', levels: {} })).toBe('upper_lower_upper');
  });

  it('a fixed choice stays that choice, and keeping gives no layout', () => {
    expect(resolveLayout({ ...HEAVY, days: 3, layout: 'upper_lower_upper', levels: {} })).toBe('upper_lower_upper');
    expect(resolveLayout({ ...HEAVY, layout: 'keep' })).toBeUndefined();
  });

  it('layoutOfKinds and layoutKinds are each other\'s inverse for every layout', () => {
    for (const [layout, days] of [['full_body', 3], ['upper_lower_upper', 3], ['upper_lower', 4], ['upper_heavy', 4]] as const) {
      expect(layoutOfKinds(layoutKinds(layout, days, 0, 'hypertrofie'))).toBe(layout);
    }
  });

  it('the layout has a name on screen', () => {
    expect(SPLIT_PRESET_LABEL.upper_heavy).toBe('Upper, lower, upper, zonder benen');
  });
});

describe('Akkoord saves the resolved layout', () => {
  const layout = resolveLayout(HEAVY);
  const preview = draftPreview(HEAVY);
  const templates = draftTemplates({ draft: HEAVY, week: preview.week, blockId: 'strength_nieuw', existingIds: [] });
  const strategy = draftStrategy({ draft: HEAVY, current: undefined, over: false, templateIds: templates.map((t) => t.id), today: TODAY, id: 'strength_nieuw', now: NOW, ...(layout ? { layout } : {}) });

  it('splitType is the resolved layout, not auto', () => {
    expect(strategy.splitType).toBe('upper_heavy');
    expect(strategy.generated).toBe(true);
  });

  it('without a resolved layout the behaviour of phase 2 stays', () => {
    const plain = draftStrategy({ draft: HEAVY, current: undefined, over: false, templateIds: [], today: TODAY, id: 'x', now: NOW });
    expect(plain.splitType).toBe('auto');
  });

  it('aimTargets then calculates the block the same as the example, also with a different state of the running days', () => {
    const model: StrengthSettings = draftStrengthModel(undefined, HEAVY, strategy.id, TODAY);
    const block = { days: strategy.sessionsPerWeek, minutes: 60, layout: 'upper_heavy' as const };
    const targets = aimTargets({ model, date: TODAY, strategyId: strategy.id, block, legHeavyDays: 0 });
    expect(targets).toEqual(preview.week.targets);
    // With Automatisch in the block this could choose another layout; with the fixed one the week does not change.
    const again = aimTargets({ model, date: TODAY, strategyId: strategy.id, block, legHeavyDays: 1 });
    expect(Object.keys(again).length).toBe(Object.keys(targets).length);
  });

  it('a block that keeps what it had gets no new layout', () => {
    const current: StrengthProgramStrategy = { ...strategy, splitType: 'upper_lower', generated: undefined as never };
    delete (current as Partial<StrengthProgramStrategy>).generated;
    const kept = draftStrategy({ draft: { ...HEAVY, layout: 'keep' }, current, over: false, templateIds: [], today: TODAY, id: 'y', now: NOW, layout: 'upper_heavy' });
    expect(kept.splitType).toBe('upper_lower');
  });
});
