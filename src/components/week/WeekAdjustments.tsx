// The lines come from `weekAdjustments`, the same outcome as the word "aangepast" on a day row. The sheet is read only,
// except for undoing a calmer return after a break.

import { useState } from 'react';
import { adjustmentsSub, decidedLine, type WeekAdjustment } from '../../engine/history/changeLog';
import { reentryUndoneLine } from '../../engine/body/reentry';
import { bodyText } from '../../text/body';
import { formatDateNL, formatWeekdayDateNL, todayISO } from '../../utils/dates';
import { capitalize } from '../../utils/capitalize';
import { useSheetClose } from '../../utils/useSheetClose';
import { useBackToClose } from '../../utils/useBackToClose';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { SheetRow, SheetRows } from '../core/SheetRows';
import { Card, SecondaryButton, SheetGrip } from '../core/ui';
import { useAppData } from '../../state/useAppData';
import { withTimeout } from '../../utils/withTimeout';

const UNDO_LIMIT_MS = 8000;

const TITLE = 'Aangepast door ASCEND';

export function WeekAdjustmentsRow({ adjustments, weekStart, current }: { adjustments: WeekAdjustment[]; weekStart: string; current: boolean }) {
  const [open, setOpen] = useState(false);
  if (adjustments.length === 0) return null;
  return (
    <>
      <SheetRow title={TITLE} sub={adjustmentsSub(adjustments.length, current)} onClick={() => setOpen(true)} sheetFrom />
      {open && <WeekAdjustmentsSheet adjustments={adjustments} weekStart={weekStart} onClose={() => setOpen(false)} />}
    </>
  );
}

function WeekAdjustmentsSheet({ adjustments, weekStart, onClose }: { adjustments: WeekAdjustment[]; weekStart: string; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const [picked, setPicked] = useState<WeekAdjustment | null>(null);
  const { undoReentry } = useAppData();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Undoes the calmer return from this week on. ASCEND does not ask again for the same return.
  const undoNow = (from: string) => {
    setBusy(true);
    setNote(null);
    // The outcome also goes to the notice bar, which stays when this sheet closes.
    void withTimeout(undoReentry(from), UNDO_LIMIT_MS, 'Ongedaan maken')
      .then(() => { setNote(reentryUndoneLine(from > todayISO() ? from : todayISO())); setPicked(null); })
      .catch(() => setNote('Dat duurde te lang. Er is niets veranderd; probeer het zo nog eens.'))
      .finally(() => setBusy(false));
  };
  // The back button of the device returns to the list first, and only then closes the sheet.
  useBackToClose(picked !== null, () => setPicked(null));
  const eyebrow = `Week van ${formatDateNL(weekStart)}`;

  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="rounded-b-none border-b-0 pb-8">
            {picked ? (
              <>
                <div className="-mt-2"><SheetHeader eyebrow={eyebrow} title={picked.name} onBack={() => setPicked(null)} onClose={requestClose} /></div>
                <div className="mt-4 flex flex-col gap-3">
                  <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{capitalize(picked.what)}</p>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{picked.reason}</p>
                  <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{decidedLine(picked)}</p>
                  {picked.reentry && picked.reentry.until >= todayISO() && (
                    <>
                      <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{bodyText.reentry.undoFrom(formatWeekdayDateNL(picked.reentry.from > todayISO() ? picked.reentry.from : todayISO()))}</p>
                      <SecondaryButton disabled={busy} onClick={() => undoNow(picked.reentry!.from)}>{busy ? 'Bezig…' : 'Ongedaan maken'}</SecondaryButton>
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="-mt-2"><SheetHeader eyebrow={eyebrow} title={TITLE} onClose={requestClose} /></div>
                {note && <p className="mt-3 text-sm" role="status" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>}
                <div className="mt-4">
                  <SheetRows label={TITLE}>
                    {adjustments.map((a) => <SheetRow key={a.sessionId} title={a.name} sub={a.what} onClick={() => setPicked(a)} />)}
                  </SheetRows>
                </div>
              </>
            )}
          </Card>
        </div>
      </div>
    </Portal>
  );
}
