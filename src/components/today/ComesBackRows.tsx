// In the sheet of a training still to come: the exercises that come back in it, with a way to take each one off.

import { useState } from 'react';
import type { PlannedSession } from '../../models/training';
import { comesBackIn, waitsNow } from '../../engine/forge/session/leftOutFacts';
import { useAppData } from '../../state/AppDataContext';
import { leftOutText } from '../../text/leftOut';
import { weekdayLongNL } from '../../utils/dates';
import { TextButton } from '../core/TextButton';

export function ComesBackRows({ session: opened }: { session: PlannedSession }) {
  const { plannedSessions, sessionLogs, templates, settings, openDraftId, leftOut } = useAppData();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // The sheet keeps the row it opened with; taking an exercise off has to show at once.
  const session = plannedSessions.find((s) => s.id === opened.id) ?? opened;
  const ctx = { sessions: plannedSessions, logs: sessionLogs, templates, model: settings.strengthModel };
  const rows = comesBackIn(session, ctx);
  const waiting = waitsNow(session, ctx);
  if (rows.length === 0 && waiting.length === 0 && !failed) return null;
  const started = openDraftId === session.id;

  async function takeOff(item: { slot: string; fromId: string }) {
    if (busy) return;
    setBusy(true);
    setFailed(!(await leftOut.takeOff(session.id, item).catch(() => false)));
    setBusy(false);
  }

  return (
    <div className="mt-4 flex flex-col gap-3" data-testid="komt-terug">
      {rows.map((r) => (
        <div key={`${r.item.slot} ${r.item.fromId}`}>
          <p className="text-[15px] leading-snug" style={{ color: 'var(--color-ink)' }}>{leftOutText.here(r.name)}</p>
          <p className="mt-0.5 text-[13px] leading-relaxed tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{leftOutText.hereLine(weekdayLongNL(r.leftOutOn), r.sets)}{r.minutes && session.plannedMinutes === undefined ? ` ${leftOutText.hereMinutes(r.minutes)}` : ''}</p>
          {!started && <TextButton onClick={() => void takeOff(r.item)} disabled={busy}>{leftOutText.undo}</TextButton>}
        </div>
      ))}
      {waiting.map((r) => <p key={`${r.item.slot} ${r.item.fromId}`} className="text-[13px] leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{r.why === 'pain' ? leftOutText.waits(r.name) : leftOutText.waitsLegs(r.name)}</p>)}
      {failed && <p role="status" className="text-[13px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>{leftOutText.failed}</p>}
    </div>
  );
}
