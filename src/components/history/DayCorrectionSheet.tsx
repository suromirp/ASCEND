// "Dag wijzigen": the days around a finished training, with what is known about each. The old day stays on the log.

import { useState } from 'react';
import { dayChoices, type DayChoice } from '../../engine/history/dayCorrection';
import type { SessionLog } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { trainingDayText } from '../../text/trainingDay';
import { formatDateNL, formatWeekdayDateNL, localTimeOf, todayISO, weekdayLongNL } from '../../utils/dates';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { SheetRow, SheetRows } from '../core/SheetRows';
import { TextButton } from '../core/TextButton';
import { Sheet } from '../settings/Sheet';

const WRITE_MS = 15_000;

const capital = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

function factsOf(choice: DayChoice, now: string): string | undefined {
  const facts = [
    choice.date === now ? trainingDayText.now : undefined,
    choice.planned ? trainingDayText.planned : undefined,
    choice.beganAt !== undefined ? trainingDayText.began(localTimeOf(new Date(choice.beganAt).toISOString())) : undefined,
  ].filter((f): f is string => !!f);
  return facts.length > 0 ? capital(facts.join(' · ')) : undefined;
}

export function DayCorrectionSheet({ log, templateName, onClose }: { log: SessionLog; templateName: string; onClose: () => void }) {
  const { plannedSessions, changeLogDay } = useAppData();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; quiet: boolean } | null>(null);
  const planned = plannedSessions.find((s) => s.id === log.plannedSessionId);
  const was = log.dayCorrection?.wasDate;
  // Holds the height of the row after Terugzetten, or a second tap lands outside the sheet that just shrank.
  const [hadWas, setHadWas] = useState(!!was);

  async function choose(day: string, close?: () => void) {
    if (busy) return;
    if (day === log.completedDate) {
      close?.();
      return;
    }
    setBusy(true);
    if (was) setHadWas(true);
    setNote(null);
    try {
      const written = await withTimeout(changeLogDay(log.id, log.completedDate, day), WRITE_MS);
      setNote({ text: written ? trainingDayText.done(formatWeekdayDateNL(day)) : trainingDayText.gone, quiet: written });
    } catch (err) {
      setNote({ text: err instanceof TimeoutError ? trainingDayText.slow : trainingDayText.failed, quiet: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet eyebrow={templateName} title={trainingDayText.title} line={trainingDayText.line} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-3 pb-4">
          {/* The list already shows the new day, so that line is only spoken. */}
          {note && <p className={note.quiet ? 'sr-only' : 'text-sm'} role="status" style={{ color: 'var(--color-ink)' }}>{note.text}</p>}
          {!was && hadWas && <div className="min-h-11" aria-hidden="true" />}
          {was && (
            <div className="flex min-h-11 items-center justify-between gap-3">
              <span className="min-w-0 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{trainingDayText.madeOn(formatWeekdayDateNL(was))}</span>
              <TextButton disabled={busy} aria-label={trainingDayText.backAria(formatWeekdayDateNL(was))} onClick={() => void choose(was)}>{trainingDayText.back}</TextButton>
            </div>
          )}
          <SheetRows label={trainingDayText.days}>
            {dayChoices(log, planned?.scheduledDate, todayISO()).map((c) => (
              <SheetRow key={c.date} title={capital(`${weekdayLongNL(c.date)} ${formatDateNL(c.date)}`)} sub={factsOf(c, log.completedDate)} emphasis={c.date === log.completedDate} disabled={busy} onClick={() => void choose(c.date, close)} />
            ))}
          </SheetRows>
        </div>
      )}
    </Sheet>
  );
}
