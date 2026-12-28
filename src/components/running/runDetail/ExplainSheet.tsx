// The explanation behind an InfoButton of "Run in detail". It goes through useSheetClose, so back and swipe close only
// the sheet.

import { useSheetClose } from '../../../utils/useSheetClose';
import { Portal } from '../../core/Portal';
import { SheetHeader } from '../../core/SheetHeader';
import { Card, SecondaryButton, SheetGrip } from '../../core/ui';

export function ExplainSheet({ eyebrow, title, points, onClose }: { eyebrow: string; title: string; points: { head: string; text: string }[]; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  return (
    <Portal>
      <div className={`fixed inset-0 z-[80] flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div
          ref={sheetRef}
          role="dialog"
          aria-label={title}
          className={`relative max-h-[85vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <SheetGrip />
          <Card className="rounded-b-none border-b-0 pb-8">
            <div className="-mt-2"><SheetHeader eyebrow={eyebrow} title={title} onClose={requestClose} /></div>
            <div className="mt-3 flex flex-col gap-3">
              {points.map((p) => (
                <div key={p.head}>
                  <p className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>{p.head}</p>
                  <p className="mt-0.5 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{p.text}</p>
                </div>
              ))}
              <SecondaryButton onClick={requestClose}>Begrepen</SecondaryButton>
            </div>
          </Card>
        </div>
      </div>
    </Portal>
  );
}
