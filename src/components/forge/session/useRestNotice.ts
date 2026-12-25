import { useEffect } from 'react';
import { REST_NOTICE_ID, restNotice, restNoticePreemptDelay, restNoticeStep } from '../../../engine/core/deviceNotices';
import type { RestAlert } from '../../../engine/forge/program/strengthSettings/strengthChoices';
import { notificationPort } from '../../../integrations/notifications';

/**
 * The end of the rest as a notice at the real end time, so that your phone also vibrates with the screen off. When
 * the rest changes the notice is planned again, and when it stops or Forge closes it goes, also from the phone's list. With the screen on
 * Forge takes over the signal just before the end and the notice goes away, so that it does not vibrate twice. In the
 * browser this does nothing.
 */
export function useRestNotice(rest: { endsAt: number; name: string } | undefined, enabled: boolean, alert: RestAlert): void {
  const endsAt = rest?.endsAt;
  const name = rest?.name ?? '';
  useEffect(() => {
    const port = notificationPort();
    if (!port.timed) return;
    if (restNoticeStep({ endsAt, enabled, now: Date.now() }) === 'cancel' || endsAt === undefined) {
      void port.cancel([REST_NOTICE_ID], { shown: true }).catch(() => undefined);
      return;
    }
    const notice = restNotice({ endsAt, name }, alert);
    void port.schedule([notice]).catch(() => undefined);
    const preempt = window.setTimeout(() => {
      if (document.visibilityState === 'visible') void port.cancel([REST_NOTICE_ID], { shown: true }).catch(() => undefined);
    }, restNoticePreemptDelay(endsAt, Date.now()));
    // When the screen goes off right after taking over, the notice comes back.
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && endsAt > Date.now()) void port.schedule([notice]).catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(preempt);
      document.removeEventListener('visibilitychange', onVisibility);
      void port.cancel([REST_NOTICE_ID], { shown: true }).catch(() => undefined);
    };
  }, [endsAt, name, enabled, alert]);
}
