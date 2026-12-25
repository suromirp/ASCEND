// When the Android app looks for a newer web version and when it switches to it: a look at the start and on a return to
// the app, at most once an hour. The moment of switching is the one of the browser (utils/updatePolicy.ts), with a short
// wait after a return so that a tap on the widget or a shortcut arrives first.

import type { LiveUpdatePort } from '../integrations/liveUpdate';
import { createUpdateController } from './updatePolicy';

export const LOOK_AGAIN_MS = 60 * 60 * 1000;
/** A look that failed, for example on a weak signal, may be done again sooner. */
export const RETRY_MS = 5 * 60 * 1000;
export const SETTLE_MS = 1500;
export const TICK_MS = 5 * 1000;

export interface LiveUpdateRunDeps {
  port: Pick<LiveUpdatePort, 'check' | 'switchNow'>;
  /** The setting "Automatisch bijwerken". */
  enabled: () => boolean;
  isBusy: () => boolean;
  isVisible: () => boolean;
  isOnline: () => boolean;
  now: () => number;
  /** The new version needs another APK. */
  onNeedsApp: () => void;
}

export interface LiveUpdateRun {
  look(): Promise<void>;
  hidden(): void;
  visible(): void;
  tick(): void;
}

export function createLiveUpdateRun(deps: LiveUpdateRunDeps): LiveUpdateRun {
  let lookedAt: number | null = null;
  let wait = LOOK_AGAIN_MS;
  let looking = false;
  let settledAt = 0;

  const controller = createUpdateController({
    now: deps.now,
    isVisible: deps.isVisible,
    // During a look a still newer version may be coming in; one switch is enough.
    isBusy: () => !deps.enabled() || looking || deps.now() < settledAt || deps.isBusy(),
    // One try per page: when it fails, the version comes at the next start.
    applyUpdate: () => void deps.port.switchNow(),
  });

  const look = async () => {
    // Without a connection it is not a look, so the next return tries again.
    if (looking || !deps.enabled() || !deps.isOnline()) return;
    looking = true;
    lookedAt = deps.now();
    const result = await deps.port.check(true).catch(() => 'failed' as const);
    looking = false;
    wait = result === 'failed' ? RETRY_MS : LOOK_AGAIN_MS;
    if (result === 'download' || result === 'ready') controller.updateWaiting();
    else if (result === 'needs-app') deps.onNeedsApp();
  };

  return {
    look,
    hidden: () => controller.hidden(),
    visible() {
      const now = deps.now();
      settledAt = now + SETTLE_MS;
      // A clock that was set back must not hold up the next look.
      if (lookedAt === null || now < lookedAt || now - lookedAt >= wait) void look();
      controller.visible();
    },
    tick: () => controller.tick(),
  };
}
