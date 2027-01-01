// What the settings say differently on this phone. Read at once, so no row waits for it.

import type { PhoneFacts } from '../../engine/settings/summary/summaryTypes';
import { deviceCan, hasOfflineKeeping } from '../../integrations/deviceShell';
import { hasHeartStrap } from '../../integrations/heartStrap';
import { isAppleMobile } from '../../utils/applePhone';

export function phoneFacts(): PhoneFacts {
  const can = deviceCan();
  return { vibrates: can.vibrate, staysAwake: can.holdScreen, appleMobile: isAppleMobile(), strap: hasHeartStrap(), offline: hasOfflineKeeping() };
}
