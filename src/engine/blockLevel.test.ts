// ASCEND: I-430 stap 3, het niveau lezen bij een nieuw blok. Alleen een blok met `forgePlan[blok].level` leest het; een
// blok zonder rekent zoals voorheen (Gevorderd). Testdata is nagemaakt.

import { describe, expect, it } from 'vitest';
import { aimTargets } from './forgeSlim';
import { draftStrengthModel, draftWeekInput } from './krachtblokDraft';
import { cleanForgePlan, type StrengthSettings } from './strengthSettings';

const levels = { rug: 'normaal', borst: 'normaal', benen: 'normaal' } as const;
const block = (level?: { boven: 'beginner' | 'gevorderd' | 'ervaren'; benen: 'beginner' | 'gevorderd' | 'ervaren' }): StrengthSettings => ({
  strengthAim: 'hypertrofie',
  forgePlan: { blk: { focus: { muscles: [], from: '2026-12-01', levels }, ...(level ? { level } : {}) } },
});
const shape = { days: 3, minutes: 60 };
const targets = (model: StrengthSettings) => aimTargets({ model, date: '2026-12-16', strategyId: 'blk', block: shape });

describe('het niveau van de start van het blok', () => {
  it('een blok zonder niveau rekent zoals voorheen, gelijk aan Gevorderd', () => {
    expect(targets(block())).toEqual(targets(block({ boven: 'gevorderd', benen: 'gevorderd' })));
  });

  it('Beginner verlaagt rug, borst en benen; Ervaren rekent als Gevorderd', () => {
    const base = targets(block());
    const beginner = targets(block({ boven: 'beginner', benen: 'beginner' }));
    expect(beginner.chest).toBeLessThan(base.chest);
    expect(beginner.quadriceps).toBeLessThan(base.quadriceps);
    expect(targets(block({ boven: 'ervaren', benen: 'ervaren' }))).toEqual(base);
    // Per onderdeel: alleen het bovenlichaam beginner, de benen blijven.
    const upperOnly = targets(block({ boven: 'beginner', benen: 'gevorderd' }));
    expect(upperOnly.chest).toBeLessThan(base.chest);
    expect(upperOnly.quadriceps).toBe(base.quadriceps);
  });

  it('Akkoord legt het niveau vast bij het blok; de wizard rekent ermee', () => {
    const draft = { days: 3, minutes: 60, aim: 'hypertrofie', levels, layout: 'auto' } as unknown as Parameters<typeof draftStrengthModel>[1];
    const level = { boven: 'beginner', benen: 'gevorderd' } as const;
    expect(draftStrengthModel({}, draft, 'blk', '2026-12-16', null, level).forgePlan?.blk.level).toEqual(level);
    expect(draftStrengthModel({}, draft, 'blk', '2026-12-16', null).forgePlan?.blk.level).toBeUndefined();
    expect(draftWeekInput(draft, { blockLevel: level }).groupLevels?.borst).toBe('beginner');
    expect(draftWeekInput(draft, {}).groupLevels).toBeUndefined();
  });

  it('de opslag: een heel niveau blijft, een kapot valt weg', () => {
    expect(cleanForgePlan({ blk: { level: { boven: 'beginner', benen: 'ervaren' } } })).toEqual({ blk: { level: { boven: 'beginner', benen: 'ervaren' } } });
    expect(cleanForgePlan({ blk: { level: { boven: 'meester', benen: 'ervaren' } } })).toEqual({ blk: {} });
  });
});
