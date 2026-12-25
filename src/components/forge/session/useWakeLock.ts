import { useEffect } from 'react';
import { deviceShell } from '../../../integrations/deviceShell';

/**
 * Keeps the screen on: with the Screen Wake Lock API in the browser, with the Keep Awake plugin in the Android app.
 * When that is not possible nothing happens.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    return deviceShell().holdScreen();
  }, [active]);
}
