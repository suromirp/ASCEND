import { describe, expect, it } from 'vitest';
import { withProfile } from '../engine/strengthSettings';
import { DEFAULT_SETTINGS, type AppSettings } from './database';
import { strengthPatchOn, writeStrengthPatch, type SettingsUpdate } from './strengthPatchWrite';

const lightRow = { weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde' as const, at: '2026-12-07T09:00:00.000Z' };

describe('een voorkeur van het krachtmodel opslaan', () => {
  it('een lichte week die intussen in de opslag kwam blijft staan', async () => {
    let stored = { ...DEFAULT_SETTINGS, strengthModel: { forgeMode: 'slim', forgePlan: { b: { lightWeeks: [lightRow] } }, levelHistory: [{ level: 'gevorderd', from: '2026-12-01', source: 'zelf' }] } } as AppSettings;
    const update: SettingsUpdate = async (change) => (stored = change(stored));
    const out = await writeStrengthPatch({ forgeMode: 'vast' }, update);
    expect(out.strengthModel?.forgeMode).toBe('vast');
    expect(out.strengthModel?.forgePlan?.b?.lightWeeks).toEqual([lightRow]);
    expect(out.strengthModel?.levelHistory).toHaveLength(1);
  });

  it('een functie draait op het vers gelezen model', () => {
    const fresh = { forgePlan: { b: { lightWeeks: [lightRow] } } };
    const out = strengthPatchOn(fresh, (m) => withProfile(m, { spotterRack: true }));
    expect(out.forgePlan?.b?.lightWeeks).toEqual([lightRow]);
    expect(out.profiles?.[0]?.spotterRack).toBe(true);
  });

  it('zonder opgeslagen model komt alleen het veld erin', () => {
    expect(strengthPatchOn(undefined, { keepScreenOn: false })).toEqual({ keepScreenOn: false });
  });
});
