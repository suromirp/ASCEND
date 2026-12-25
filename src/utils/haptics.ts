import { REST_ALARM_PATTERN } from '../engine/settings/restVibration';
import { deviceShell } from '../integrations/deviceShell';

// The Vibration API in the browser, the Haptics plugin in the Android app. iOS Safari has neither, so a call does
// nothing there and nobody needs to check for support.
function vibrate(pattern: number | number[]) {
  deviceShell().vibrate(pattern);
}

/** Many Android motors drop a pulse under about 70 ms, so this one is not felt on every phone. */
export const TAP_MS = 15;

// The setting "Trillen", on while the settings still load. Only `tap` and `success` read it: `alarm` and `pattern`
// are the rest signal of Forge, which has its own setting.
let enabled = true;
export function setHapticsEnabled(on: boolean) {
  enabled = on;
}

export const haptics = {
  tap: () => {
    if (enabled) vibrate(TAP_MS);
  },
  // Two short pulses, for a logged session or a cleared milestone.
  success: () => {
    if (enabled) vibrate([12, 50, 18]);
  },
  // Three pulses long enough to feel through a pocket: many Android motors drop very short ones.
  alarm: () => vibrate([...REST_ALARM_PATTERN]),
  // A pattern of navigator.vibrate (vibrate, pause, ...), so the end of a rest feels like the chosen sound.
  pattern: (pattern: number[]) => vibrate(pattern),
};
