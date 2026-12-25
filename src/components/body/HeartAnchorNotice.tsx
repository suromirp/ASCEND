// The notice after your threshold or maximum heart rate adjusted itself. The number has already changed, so there is nothing
// to decide except going back: a quiet card without mint that stays until Begrepen or going back.

import { useState } from 'react';
import { ackHeartNotice, heartNotices, undoHeartNotice, type HeartNotice } from '../../engine/body/heartNotices';
import { useAppData } from '../../state/AppDataContext';
import { syncWatchWorkouts } from '../../storage/integrations/watchWorkouts';
import { thresholdText } from '../../text/threshold';
import { todayISO } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';
import { TextButton } from '../core/TextButton';
import { Card, Eyebrow } from '../core/ui';

const LIMIT_MS = 10_000;

export function HeartAnchorNotice() {
  const { settings, updateSettings } = useAppData();
  const text = thresholdText.notice;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // One at a time: the next one shows after this one is seen.
  const notice = heartNotices(settings, todayISO()).at(0);
  if (!notice) return null;
  const save = async (kind: 'undo' | 'seen', about: HeartNotice) => {
    if (busy) return;
    const patch = kind === 'undo' ? undoHeartNotice(settings, about, todayISO()) : ackHeartNotice(settings, about);
    if (!patch) {
      setFailed(text.cannotBack);
      return;
    }
    setBusy(true);
    setFailed(null);
    try {
      await withTimeout(updateSettings(patch), LIMIT_MS);
      // The workouts on the watch follow the restored number; an error there shows in the watch status.
      if (kind === 'undo') void syncWatchWorkouts({ force: true }).catch(() => undefined);
    } catch {
      setFailed(kind === 'undo' ? text.backFailed : text.saveFailed);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="flex flex-col gap-2" data-heart-anchor-notice>
      <Eyebrow>{text.title}</Eyebrow>
      <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{notice.line}</p>
      {notice.why && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{notice.why}</p>}
      {failed && <p className="text-sm leading-snug" role="alert" style={{ color: 'var(--color-warning)' }}>{failed}</p>}
      <div className="flex items-center gap-3">
        {notice.from !== undefined && <TextButton tone="dim" disabled={busy} onClick={() => void save('undo', notice)}>{busy ? text.busy : text.back(notice.from)}</TextButton>}
        <TextButton tone="ink" disabled={busy} onClick={() => void save('seen', notice)}>{text.seen}</TextButton>
      </div>
    </Card>
  );
}
