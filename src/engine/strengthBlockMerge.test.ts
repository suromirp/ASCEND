import { describe, expect, it } from 'vitest';
import { moveForgePlanEntry } from './strengthBlockMerge';
import type { StrengthSettings } from './strengthSettings';

const focus = (from: string) => ({ muscles: ['chest' as const], from, levels: { borst: 'meer' as const } });

describe('moveForgePlanEntry (I-350)', () => {
  it('zet de nadruk van het nieuwe id onder het opgeslagen id', () => {
    const model = { forgePlan: { A: { focus: focus('2026-12-09') }, B: { focus: focus('2026-12-10') } } } as unknown as StrengthSettings;
    const out = moveForgePlanEntry(model, 'B', 'A')!;
    expect(out.forgePlan?.B).toBeUndefined();
    expect(out.forgePlan?.A?.focus?.from).toBe('2026-12-10');
  });

  it('laat de historie van het blok dat blijft staan', () => {
    const lightWeeks = [{ weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde' as const, at: 'x' }];
    const model = { forgePlan: { A: { lightWeeks, lightAsked: '2026-12-09' }, B: { focus: focus('2026-12-10'), lightAsked: 'ander' } } } as unknown as StrengthSettings;
    const entry = moveForgePlanEntry(model, 'B', 'A')!.forgePlan!.A!;
    expect(entry.lightWeeks).toEqual(lightWeeks);
    expect(entry.lightAsked).toBe('2026-12-09');
    expect(entry.focus?.from).toBe('2026-12-10');
  });

  it('een voorstel zonder nadruk haalt de oude nadruk weg', () => {
    const model = { forgePlan: { A: { focus: focus('2026-12-09') }, B: {} } } as unknown as StrengthSettings;
    expect(moveForgePlanEntry(model, 'B', 'A')!.forgePlan?.A?.focus).toBeUndefined();
  });

  it('niets te verhuizen geeft undefined', () => {
    expect(moveForgePlanEntry(undefined, 'B', 'A')).toBeUndefined();
    expect(moveForgePlanEntry({ forgePlan: { A: {} } } as StrengthSettings, 'B', 'A')).toBeUndefined();
  });
});
