import { describe, expect, it } from 'vitest';
import { SIGNAL_KEYS, signalOn, signalsOnCount } from './signalSettings';
import { rowSummary } from './settingsSummary';
import { placementOf } from '../../data/settingsLayout';
import { normalizeBackupToCurrentModel } from '../../storage/integrations/backupNormalize';

describe('signals from your data', () => {
  it('are all on until you turn one off', () => {
    expect(SIGNAL_KEYS).toEqual(['illnessSigns', 'morningRule', 'heatPace', 'weekdayPattern', 'airQuality', 'climbPace', 'stageOwnPace', 'paceCurve', 'heatAcclimation', 'mountainWeather', 'morningProposal']);
    expect(signalsOnCount(undefined)).toBe(SIGNAL_KEYS.length);
    expect(signalOn({ heatPace: false }, 'heatPace')).toBe(false);
    expect(signalsOnCount({ heatPace: false, airQuality: false })).toBe(SIGNAL_KEYS.length - 2);
  });

  it('the two that need outside weather or air have their switch with the weather', () => {
    for (const [id, key] of [['bergweer', 'mountainWeather'], ['luchtkwaliteit', 'airQuality']] as const) {
      expect(placementOf(id), id).toEqual({ page: 'app', row: 'bundel-weer', sheet: true });
      expect(rowSummary(id, { settings: {} } as never).checked, id).toBe(true);
      expect(rowSummary(id, { settings: { [key]: false } } as never).checked, id).toBe(false);
    }
  });

  it('an old backup does not have them and imports as it was, a wrong value drops out', () => {
    const old = normalizeBackupToCurrentModel({ backupSchemaVersion: 5, createdAt: '2026-10-01T08:00:00.000Z', payload: { version: 5, settings: { askShortNight: true } } });
    for (const key of [...SIGNAL_KEYS, 'watchSilence', 'morningInBackup']) expect(old.settings).not.toHaveProperty(key);
    const bad = normalizeBackupToCurrentModel({ backupSchemaVersion: 5, createdAt: '2026-10-31T08:00:00.000Z', payload: { version: 5, settings: { heatPace: 'ja', airQuality: false, watchSilence: 1 } } });
    expect(bad.settings).not.toHaveProperty('heatPace');
    expect(bad.settings).not.toHaveProperty('watchSilence');
    expect(bad.settings.airQuality).toBe(false);
  });
});
