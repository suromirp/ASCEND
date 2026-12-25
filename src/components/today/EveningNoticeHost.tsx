// The notice is set again after every change and every time the app opens, computed for the moment it appears with
// what the app knows now. With nothing to lay out, or switched off, it is cancelled.

import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { EVENING_NOTICE_ID, eveningNotice, eveningNoticeAt, resolveEveningBefore } from '../../engine/today/eveningBefore';
import { generalChannel } from '../../engine/core/deviceNotices';
import type { NotificationPort } from '../../integrations/notifications';
import { useEveningNoticeView } from './useEveningBefore';

export function EveningNoticeHost({ port }: { port: NotificationPort }) {
  const { settings } = useAppData();
  const evening = resolveEveningBefore(settings);
  const active = port.timed && evening.on && evening.notice;
  // The moment of tonight, looked at again on coming back to the app.
  const [stamp, setStamp] = useState(() => Date.now());
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setStamp(Date.now());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  const at = useMemo(() => (active ? eveningNoticeAt(new Date(stamp), evening.time) : undefined), [active, stamp, evening.time]);
  const view = useEveningNoticeView(at);
  const notice = eveningNotice(view, at, generalChannel(settings.haptics !== false));
  const key = notice ? JSON.stringify([notice.at, notice.title, notice.largeBody, notice.channel]) : '';

  useEffect(() => {
    if (!port.timed) return;
    // A series of changes in a row has to schedule only once.
    const timer = window.setTimeout(() => {
      // A moment that has passed since the app was opened is not handed to the phone.
      const job = notice && notice.at > Date.now() ? port.schedule([notice]) : port.cancel([EVENING_NOTICE_ID]);
      void job.catch(() => undefined);
    }, 1000);
    return () => window.clearTimeout(timer);
    // `key` sums up the notice; the object itself is new on every render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [port, key]);

  return null;
}
