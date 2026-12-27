import { useMemo } from 'react';
import { useSheetClose } from '../../utils/useSheetClose';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { Card, Eyebrow, SheetGrip } from '../core/ui';
import type { AerobicTrend } from '../../engine/running/aerobicTrend';
import { zone2Chart, zone2Explanation } from '../../engine/running/zone2Chart';
import { zone2RunsText } from '../../text/zone2Runs';
import { formatShortDayNL } from '../../utils/dates';
import { Zone2RunChart } from '../goals/standing/Zone2RunChart';

const LEFT_OUT_ROWS = 6;

/** Behind the i of Tempo bij zone 2: the chart per run and the explanation; reads the same trend as the card.
 * `criteria`: what counts (zone2Criteria). `notes`: what heading and dots are and the whole verdict. */
export function Zone2InfoSheet({ trend, pieces, zones, today, criteria, notes = [], onClose }: { trend: AerobicTrend; pieces: boolean; zones: boolean; today: string; criteria: string; notes?: string[]; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const chart = useMemo(() => zone2Chart(trend, today), [trend, today]);
  const text = zone2Explanation(chart, trend.statement, { pieces, zones, referenceHr: trend.referenceHr });
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-4 rounded-b-none border-b-0 pb-8">
            <div className="-mt-2"><SheetHeader eyebrow="Tempo bij zone 2" title="Wat dit getal zegt" onClose={requestClose} /></div>
            {notes.map((p) => (
              <p key={p} className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{p}</p>
            ))}
            <Zone2RunChart chart={chart} band />
            {trend.leftOut.length > 0 && (
              <div className="flex flex-col gap-2" data-zone2-left-out>
                <Eyebrow>{zone2RunsText.leftOutTitle}</Eyebrow>
                <ul className="flex flex-col gap-1.5 text-sm">
                  {trend.leftOut.slice(0, LEFT_OUT_ROWS).map((r) => (
                    <li key={r.logId} className="flex gap-3">
                      <span className="w-20 shrink-0 tabular-nums" style={{ color: 'var(--color-ink)' }}>{formatShortDayNL(r.date)}</span>
                      <span style={{ color: 'var(--color-ink-dim)' }}>{zone2RunsText.reasons[r.reason]}</span>
                    </li>
                  ))}
                </ul>
                {trend.leftOut.length > LEFT_OUT_ROWS && <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{zone2RunsText.more(trend.leftOut.length - LEFT_OUT_ROWS)}</p>}
              </div>
            )}
            {text.map((p) => (
              <p key={p} className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{p}</p>
            ))}
            <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{criteria}</p>
          </Card>
        </div>
      </div>
    </Portal>
  );
}
