// @vitest-environment happy-dom
// updateSettings writes only what a screen changed in the strength model it showed, also when another tab stored
// something since.
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { SettingsRepo, wipeAllData, type AppSettings } from '../storage/core/database';
import { useGoalActions } from './goalActions';

const line = { level: 'gevorderd', from: '2026-12-01', source: 'zelf' } as const;

function useTab(first: AppSettings) {
  const [settings, setSettings] = useState(first);
  const none = () => undefined;
  const { updateSettings } = useGoalActions({ trainingGoals: [], goalMilestones: [], settings, setSettings, setCelebration: none, setRecentChange: none, refresh: async () => undefined });
  return { settings, updateSettings };
}

describe('updateSettings from two tabs', () => {
  beforeEach(async () => { await wipeAllData(); });

  it('keeps what the other tab stored, and shows it from then on', async () => {
    const start = await SettingsRepo.set({ strengthModel: { enabled: true } });
    const tab = renderHook(() => useTab(start));
    const other = renderHook(() => useTab(start));
    await act(async () => { await other.result.current.updateSettings({ strengthModel: { enabled: true, levelHistory: [line], restAuto: false } }); });
    await act(async () => { await tab.result.current.updateSettings({ strengthModel: { ...tab.result.current.settings.strengthModel, leftNoticeSeen: true } }); });
    const all = { enabled: true, levelHistory: [line], restAuto: false, leftNoticeSeen: true };
    expect((await SettingsRepo.get()).strengthModel).toEqual(all);
    expect(tab.result.current.settings.strengthModel).toEqual(all);
    // And after that a switch goes back again.
    await act(async () => { await tab.result.current.updateSettings({ strengthModel: { ...tab.result.current.settings.strengthModel, restAuto: true } }); });
    expect((await SettingsRepo.get()).strengthModel).toEqual({ ...all, restAuto: true });
  });

  it('two taps from the same screen, before it draws again, both count', async () => {
    const start = await SettingsRepo.set({ strengthModel: {} });
    const { result } = renderHook(() => useTab(start));
    const { updateSettings, settings } = result.current;
    await act(async () => {
      await Promise.all([updateSettings({ strengthModel: { ...settings.strengthModel, restAuto: false } }), updateSettings({ strengthModel: { ...settings.strengthModel, showPlates: true } })]);
    });
    expect((await SettingsRepo.get()).strengthModel).toEqual({ restAuto: false, showPlates: true });
  });
});
