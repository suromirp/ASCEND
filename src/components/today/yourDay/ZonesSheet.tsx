import { useState } from 'react';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Portal } from '../../core/Portal';
import { SheetHeader } from '../../core/SheetHeader';
import { InfoButton, SheetGrip } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { EFFORT_COLOR } from '../../core/effortColor';
import { ZONE_GUIDE_TEXT, type ZoneGuide } from '../../../engine/body/zoneGuide';
import { ZONE_SENTENCE } from './zone';
import { capitalize } from '../../../utils/capitalize';

// Your own heart rate and pace per zone, only where the app has them. Without an own heart rate the way to the
// settings is at the bottom.
// `note`: where the pace of today comes from.
export function ZonesSheet({ eyebrow, guide, note, onSettings, onClose }: { eyebrow: string; guide: ZoneGuide; note?: string; onSettings: () => void; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const [why, setWhy] = useState(false);
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div
          ref={sheetRef}
          role="dialog"
          aria-label={ZONE_GUIDE_TEXT.title}
          className={`relative flex max-h-[90vh] w-full max-w-md flex-col rounded-t-2xl border border-b-0 ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`}
          style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <SheetGrip />
          <div className="shrink-0 px-4 pt-3">
            <SheetHeader eyebrow={eyebrow} title={ZONE_GUIDE_TEXT.title} info={<InfoButton label={ZONE_GUIDE_TEXT.info} onClick={() => setWhy((w) => !w)} />} onClose={requestClose} />
          </div>
          <div className="flex-1 overflow-y-auto px-4 pb-8 pt-3">
            {why && (
              <div className="mb-3 flex flex-col gap-1" role="note">
                {guide.source.map((line) => <p key={line} className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>)}
              </div>
            )}
            {note && <p className="mb-3 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{note}</p>}
            <ul className="flex flex-col gap-1">
              {guide.rows.map((row) => (
                <li
                  key={row.zone}
                  aria-current={row.today ? 'true' : undefined}
                  className="flex gap-3 rounded-xl border px-3 py-2.5"
                  style={{ background: row.today ? 'var(--color-surface)' : 'transparent', borderColor: row.today ? 'var(--color-card-border)' : 'transparent' }}
                >
                  <span aria-hidden="true" className="w-1 shrink-0 rounded-full" style={{ background: EFFORT_COLOR[row.zone] }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>Zone {row.zone}</span>
                      {(row.bpm || row.pace) && (
                        <span className="text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{[row.bpm, row.pace].filter(Boolean).join(' · ')}</span>
                      )}
                    </div>
                    <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{ZONE_SENTENCE[row.zone]}</p>
                    {row.today && guide.todayBpm && guide.todayBpm !== row.bpm && <p className="mt-0.5 text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink)' }}>{`${capitalize(guide.todayBpm)}.`}</p>}
                  </div>
                </li>
              ))}
            </ul>
            {!guide.ownHr && (
              <div className="mt-3">
                <TextButton tone="dim" icon="verder" onClick={onSettings}>{ZONE_GUIDE_TEXT.toSettings}</TextButton>
              </div>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}
