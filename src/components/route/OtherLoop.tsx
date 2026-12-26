// The button "Andere lus" under the loop and its sheet of choices. A choice is a one-off
// deviation from the current loop and never changes the loop kind setting. On failure the loop
// stays as it was.

import { useSheetClose } from '../../utils/useSheetClose';
import { LOOP_KINDS, OTHER_LOOP_CHOICES, otherLoopSourcesLine, type OtherLoopChoice } from '../../engine/route/routeOtherLoop';
import { searchLimitLine } from '../../engine/route/routeSearchSteps';
import { PROPOSAL_LIMIT_MS } from '../../storage/route/routeProposal';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { TextButton } from '../core/TextButton';
import { Card, Chip, Eyebrow, SheetGrip } from '../core/ui';
import { useState } from 'react';
import type { RouteSearchModel } from './search/routeSearchModel';

const dim = { color: 'var(--color-ink-dim)' };
const choice = (c: OtherLoopChoice) => OTHER_LOOP_CHOICES.find((x) => x.choice === c)!;
const DIRECTIONS: OtherLoopChoice[] = ['north', 'east', 'south', 'west'];

// The rows of the sheet: "Andersom", the directions, the group "Soort" and "Via een punt".
export function OtherLoopRows({ pick }: { pick: (c: OtherLoopChoice) => void }) {
  const row = (c: OtherLoopChoice) => (
    <button
      key={c}
      type="button"
      onClick={() => pick(c)}
      className="flex min-h-[56px] w-full flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.98]"
      style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}
    >
      <span className="text-sm" style={{ color: 'var(--color-ink)' }}>{choice(c).label}</span>
      <span className="text-sm leading-snug" style={dim}>{choice(c).line}</span>
    </button>
  );
  return (
    <>
            <div className="flex flex-col gap-2">
              {row('reverse')}
              {row('otherSide')}
            </div>
            <div className="flex flex-col gap-1">
              <Eyebrow tone="var(--color-ink-dim)">Richting</Eyebrow>
              <div role="group" aria-label="Richting" className="flex flex-wrap gap-2">
                {DIRECTIONS.map((c) => <span key={c} className="shrink-0 whitespace-nowrap"><Chip tone="quiet" onClick={() => pick(c)}>{choice(c).label}</Chip></span>)}
              </div>
              <p className="text-sm leading-snug" style={dim}>{choice('north').line}</p>
            </div>
            <div className="flex flex-col gap-2">
              <Eyebrow tone="var(--color-ink-dim)">Soort</Eyebrow>
              {LOOP_KINDS.map((k) => row(k))}
            </div>
            {row('via')}
    </>
  );
}

function OtherLoopSheet({ startKind, onPick, onVia, onClose }: { startKind: RouteSearchModel['other']['startKind']; onPick: (c: OtherLoopChoice) => void; onVia: () => void; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const pick = (c: OtherLoopChoice) => {
    if (c === 'via') onVia();
    else onPick(c);
    requestClose();
  };
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative w-full max-w-md ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),32px)]">
            <div className="-mt-2"><SheetHeader eyebrow="Route" title="Andere route" onClose={requestClose} /></div>
            <OtherLoopRows pick={pick} />
            <p className="text-xs leading-snug" style={dim}>{otherLoopSourcesLine(startKind)}</p>
          </Card>
        </div>
      </div>
    </Portal>
  );
}

// The button with its outcome. Nothing without a loop over paths (only out and back). `onFull`
// opens the large map, where "Via een punt" puts the map in pick mode.
export function OtherLoop({ model, onFull }: { model: RouteSearchModel; onFull?: () => void }) {
  const [open, setOpen] = useState(false);
  const { other } = model;
  if (!other.available) return null;
  return (
    <div className="flex flex-col items-start">
      <TextButton tone="dim" icon="verder" disabled={other.busy} onClick={() => setOpen(true)}>Andere route</TextButton>
      {other.viaActive && <TextButton tone="dim" disabled={other.busy} onClick={other.clearVia}>Zonder punt</TextButton>}
      {other.windLine && <p className="text-xs leading-snug" style={dim}>{other.windLine}</p>}
      {other.busy && <p role="status" className="text-xs leading-snug" style={dim}>{`Een andere route zoeken. ${searchLimitLine(undefined, PROPOSAL_LIMIT_MS)}`}</p>}
      {!other.busy && other.failLine && (
        <>
          <p role="status" className="text-xs leading-snug" style={{ color: 'var(--color-ink)' }}>{other.failLine}</p>
          {other.retry && <TextButton tone="dim" onClick={other.retry}>Opnieuw</TextButton>}
        </>
      )}
      {!other.busy && !other.failLine && other.note && <p role="status" className="text-xs leading-snug" style={dim}>{other.note}</p>}
      {open && <OtherLoopSheet startKind={other.startKind} onPick={other.pick} onVia={() => { other.beginVia(); onFull?.(); }} onClose={() => setOpen(false)} />}
    </div>
  );
}
