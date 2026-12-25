// The switches for the signals from your data. Each one is on unless you turn it off.

import type { AppSettings } from '../../storage/core/database';

export const SIGNAL_KEYS = ['illnessSigns', 'morningRule', 'heatPace', 'weekdayPattern', 'airQuality', 'climbPace', 'stageOwnPace', 'paceCurve', 'heatAcclimation', 'mountainWeather', 'morningProposal'] as const satisfies readonly (keyof AppSettings)[];
export type SignalKey = (typeof SIGNAL_KEYS)[number];

export const signalOn = (s: Pick<AppSettings, SignalKey> | undefined, key: SignalKey): boolean => s?.[key] !== false;

export const signalsOnCount = (s: Pick<AppSettings, SignalKey> | undefined, keys: readonly SignalKey[] = SIGNAL_KEYS): number => keys.filter((k) => signalOn(s, k)).length;
