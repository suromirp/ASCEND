// Turning is allowed while the screen that asks for it is open; after that the app stands upright again. `free` can
// be passed for the test.

import { useEffect } from 'react';
import { deviceShell } from '../../../integrations/deviceShell';

export function useFreeRotation(free: (() => () => void) | undefined = deviceShell().freeRotation): void {
  useEffect(() => free?.(), [free]);
}
