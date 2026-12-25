// The light start with strength (engine/planning/strengthStart.ts): the step you are on, what comes after it, and the
// Akkoord on the barbell. The exercises only change here, or by the steps you agreed to at the start.
import { useEffect, useMemo, useRef, useState } from 'react';
import { strengthStartAccepted, strengthStartNow } from '../../../engine/forge/program/strengthStartNow';
import { parseStrengthStart, type StrengthStart } from '../../../engine/planning/strengthStart';
import { useAppData } from '../../../state/AppDataContext';
import { strengthStartText } from '../../../text/strengthStart';
import { todayISO } from '../../../utils/dates';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { TextButton } from '../../core/TextButton';
import { Eyebrow } from '../../core/ui';
import { Sheet } from '../../settings/Sheet';
import { AskButtons } from '../strengthBlock/AskButtons';

const SAVE_MS = 8000;

function useStrengthStart() {
  const { settings, templates, plannedSessions, sessionLogs } = useAppData();
  const today = todayISO();
  return useMemo(() => strengthStartNow({ settings, templates, plannedSessions, logs: sessionLogs, today }), [settings, templates, plannedSessions, sessionLogs, today]);
}

/** The row on Forge, only while there is something to say. */
export function StrengthStartEntry() {
  const view = useStrengthStart();
  const [open, setOpen] = useState(false);
  return (
    <>
      {view && (
        <SheetRows>
          <SheetRow title={view.title} sub={view.sub} onClick={() => setOpen(true)} sheetFrom />
        </SheetRows>
      )}
      {open && <StrengthStartSheet onClose={() => setOpen(false)} />}
    </>
  );
}

export function StrengthStartSheet({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings, refresh } = useAppData();
  const now = useStrengthStart();
  // An answer changes what there is to say, so while the sheet closes it keeps what it showed.
  const [view] = useState(now);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | undefined>(undefined);
  // "Ik ben hier al aan toe" shows the question before the app would ask it.
  const [asked, setAsked] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  if (!view) return null;

  const start = parseStrengthStart(settings.strengthStart);
  async function save(next: StrengthStart, close: () => void) {
    if (busy) return;
    setBusy(true);
    setNote(undefined);
    try {
      // The trainings are read again too: they follow this setting.
      await withTimeout(updateSettings({ strengthStart: next }).then(() => refresh()), SAVE_MS);
      if (live.current) close();
    } catch (err) {
      if (live.current) setNote(err instanceof TimeoutError ? strengthStartText.slow : strengthStartText.failed);
    } finally {
      if (live.current) setBusy(false);
    }
  }

  const changes = asked ? (view.ahead ?? view.changes) : view.changes;
  const asks = view.kind === 'offer' || view.kind === 'ready' || asked;
  return (
    <Sheet eyebrow={strengthStartText.eyebrow} title={view.title} line={view.sub} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-4">
          {(asked ? [strengthStartText.earlierLine, strengthStartText.readyPath] : view.lines).map((l) => <p key={l} className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{l}</p>)}
          {changes.length > 0 && (
            <div className="flex flex-col gap-3">
              <Eyebrow>{asks ? strengthStartText.changesHead : strengthStartText.laterHead}</Eyebrow>
              {changes.map((c) => (
                <div key={c.name} className="flex flex-col gap-1">
                  <p className="text-sm font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{c.name}</p>
                  {c.lines.map((l) => <p key={l} className="text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{l}</p>)}
                </div>
              ))}
            </div>
          )}
          {busy && <p className="text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }} role="status">{strengthStartText.busy}</p>}
          {note && <p className="text-[13px] leading-snug" style={{ color: 'var(--color-warning)' }} role="alert">{note}</p>}
          {asks && <AskButtons onNo={close} onYes={() => void save(strengthStartAccepted(view, start, todayISO()), close)} busy={busy} />}
          {view.kind === 'running' && !asked && <div className="flex"><TextButton tone="ink" onClick={() => setAsked(true)}>{strengthStartText.earlier}</TextButton></div>}
          {view.kind === 'last' && start && <div className="flex"><TextButton tone="ink" disabled={busy} onClick={() => void save({ from: start.from }, close)}>{strengthStartText.back}</TextButton></div>}
        </div>
      )}
    </Sheet>
  );
}
