import { useState } from 'react';
import type { SessionLog } from '../../models/training';
import { GROUND_ANSWERS, type GroundAnswer } from '../../models/runGround';
import { asksGround, groundBar } from '../../engine/running/runGround';
import { logSport } from '../../engine/history/sports';
import { useAppData } from '../../state/AppDataContext';
import { zone2RunsText } from '../../text/zone2Runs';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

const SAVE_LIMIT_MS = 10_000;

/** Three buttons, one tap. The chosen one stays marked; the same tap again takes it away. */
export function GroundQuestion({ log, title }: { log: SessionLog; title?: string }) {
  const t = zone2RunsText.ground;
  const { answerGround } = useAppData();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | undefined>();
  async function choose(answer: GroundAnswer) {
    if (busy) return;
    setBusy(true);
    setNote(undefined);
    try {
      if (!(await withTimeout(answerGround(log.id, answer), SAVE_LIMIT_MS))) setNote(t.failed);
    } catch (err) {
      setNote(err instanceof TimeoutError ? t.slow : t.failed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-2" data-testid="ground-question">
      <div>
        <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>{title ?? t.ask}</p>
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{log.ground ? t.tooLittle : t.noTrack}</p>
      </div>
      <div className="flex gap-2" role="group" aria-label={title ?? t.ask}>
        {GROUND_ANSWERS.map((a) => {
          const on = log.groundAnswer === a;
          return (
            <button
              key={a}
              type="button"
              aria-pressed={on}
              disabled={busy}
              onClick={() => void choose(a)}
              className="min-h-[44px] flex-1 rounded-xl px-2 py-2 text-sm font-medium active:opacity-70 disabled:opacity-40"
              style={{ border: `1.5px solid var(--color-${on ? 'ink' : 'control-border'})`, color: 'var(--color-ink)', fontWeight: on ? 600 : undefined }}
            >
              {t.answers[a]}
            </button>
          );
        })}
      </div>
      {note && <p role="status" className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>}
    </div>
  );
}

/** What this run went over: the bar from the map, or the question when the app does not know. */
export function GroundRow({ log }: { log: SessionLog }) {
  if (logSport(log) !== 'running') return null;
  const t = zone2RunsText.ground;
  const bar = groundBar(log);
  if (!bar) return asksGround(log) ? <div className="mt-4"><GroundQuestion log={log} /></div> : null;
  return (
    <div className="mt-4 flex flex-col gap-1.5" data-testid="ground-bar">
      <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{t.title}</span>
      <div className="flex h-2.5 gap-0.5" aria-hidden>
        {bar.pavedPct > 0 && <span className="rounded-sm" style={{ flex: bar.pavedPct, background: 'var(--color-ground-paved)' }} />}
        {bar.unpavedPct > 0 && <span className="rounded-sm" style={{ flex: bar.unpavedPct, background: 'var(--color-ground-path)' }} />}
      </div>
      <div className="flex justify-between text-xs" style={{ color: 'var(--color-ink)' }}>
        <span>{t.paved(bar.pavedPct)}</span>
        <span>{t.unpaved(bar.unpavedPct)}</span>
      </div>
    </div>
  );
}
