// The runs kept by the test mode: share one or erase it. Only you send it, through the share sheet of the phone.

import { useEffect, useState } from 'react';
import { eraseRunLog, runLogs, shareRunLog } from '../../../integrations/runLogs';
import type { RunLogFile } from '../../../integrations/routeCues';
import { coreText } from '../../../text/core';
import { guideText } from '../../../text/guide';
import { locale } from '../../../text/language';
import { PrimaryButton } from '../../core/ui';
import { TextButton } from '../../core/TextButton';

const dim = { color: 'var(--color-ink-dim)' };
// After the last sound the phone closes the file, some seconds after the finish.
const AGAIN_MS = 1_500;
const TRIES = 10;

const when = (log: RunLogFile) => new Date(log.startedMs).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Right after a run: one button for that run. */
export function ShareLastRun() {
  const [log, setLog] = useState<RunLogFile | 'missing'>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const look = async (left: number) => {
      const [last] = (await runLogs()) ?? [];
      if (!alive) return;
      if (last && !last.open) return setLog(last);
      if (left === 0) return setLog('missing');
      timer = setTimeout(() => void look(left - 1), AGAIN_MS);
    };
    void look(TRIES);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  if (log === 'missing') return <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{guideText.testRunMissing}</p>;
  return (
    <div className="flex flex-col gap-2">
      <PrimaryButton disabled={!log} onClick={() => void (log && shareRunLog(log.name).then((good) => setFailed(!good)))}>{guideText.share}</PrimaryButton>
      <p role="status" className="text-[13px] leading-snug" style={failed ? { color: 'var(--color-warning)' } : dim}>{failed ? guideText.shareFailed : log ? guideText.testRunShareHow : guideText.testRunWaits}</p>
    </div>
  );
}

export function RunLogList({ logs, onChanged }: { logs: readonly RunLogFile[]; onChanged: () => void }) {
  const [asking, setAsking] = useState<string>();
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function act(job: Promise<boolean>, failed: string) {
    setBusy(true);
    setNote((await job) ? undefined : failed);
    setBusy(false);
    setAsking(undefined);
    onChanged();
  }

  return (
    <div>
      {note && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{note}</p>}
      <ul>
        {logs.filter((log) => !log.open).map((log) => {
          const run = when(log);
          return (
            <li key={log.name} className="flex min-h-[60px] items-center gap-3 border-t first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] leading-snug tabular-nums">{asking === log.name ? guideText.eraseAsk : run}</p>
                {asking !== log.name && <p className="text-[13px] leading-snug tabular-nums" style={dim}>{coreText.minutes(Math.round(log.seconds / 60))}</p>}
              </div>
              {asking === log.name ? (
                <>
                  <TextButton tone="danger" disabled={busy} onClick={() => void act(eraseRunLog(log.name), guideText.eraseFailed)}>{guideText.erase}</TextButton>
                  <TextButton tone="dim" disabled={busy} onClick={() => setAsking(undefined)}>{guideText.cancel}</TextButton>
                </>
              ) : (
                <>
                  <TextButton tone="ink" icon="buiten" aria-label={guideText.shareRun(run)} disabled={busy} onClick={() => void act(shareRunLog(log.name), guideText.shareFailed)}>{guideText.shareShort}</TextButton>
                  <TextButton tone="dim" aria-label={guideText.eraseRun(run)} disabled={busy} onClick={() => setAsking(log.name)}>{guideText.erase}</TextButton>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
