// The + at the bottom of Vandaag: log a training or plan a walk. With "Route voorstellen" off there is nothing to
// choose, so it opens the loose training at once.

import { useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useSheetClose } from '../../utils/useSheetClose';
import { todayISO } from '../../utils/dates';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { SheetRow, SheetRows } from '../core/SheetRows';
import { Card, SecondaryButton, SheetGrip } from '../core/ui';
import { Icon } from '../core/icons';
import { AdHocLogFlow } from './AdHocLogSheet';
import { WalkPlanSheet } from '../route/WalkPlanSheet';

type Open = 'choose' | 'log' | 'walk';

function ChooseSheet({ onPick, onClose }: { onPick: (next: 'log' | 'walk') => void; onClose: () => void }) {
  // A choice first closes this sheet, including its layer of the back button; the next one opens after that.
  const after = useRef<'log' | 'walk' | undefined>(undefined);
  const { closing, requestClose, sheetRef } = useSheetClose(() => {
    const next = after.current;
    if (next) onPick(next);
    else onClose();
  });
  const choose = (next: 'log' | 'walk') => { after.current = next; requestClose(); };
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative w-full max-w-md ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),24px)]">
            <SheetHeader eyebrow="Vandaag" title="Loggen of plannen" onClose={requestClose} />
            <SheetRows label="Loggen of plannen">
              <SheetRow title="Training loggen" sub="Iets gedaan dat niet op de planning stond" onClick={() => choose('log')} />
              <SheetRow title="Wandeling plannen" sub="Een route van een paar kilometer, zonder training" onClick={() => choose('walk')} />
            </SheetRows>
            <SecondaryButton onClick={requestClose}>Annuleren</SecondaryButton>
          </Card>
        </div>
      </div>
    </Portal>
  );
}

export function LogOrPlan() {
  const { settings, templates, program } = useAppData();
  const [open, setOpen] = useState<Open | undefined>();
  const walkOn = settings.routeProposal !== false;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(walkOn ? 'choose' : 'log')}
        className="inline-flex min-h-[44px] items-center gap-2 text-sm"
        style={{ color: 'var(--color-ink-dim)' }}
      >
        <span aria-hidden className="inline-flex h-8 w-8 items-center justify-center rounded-full border" style={{ borderColor: 'var(--color-card-border)' }}>
          <Icon name="plus" size={16} />
        </span>
        {walkOn ? 'Loggen of plannen' : 'Losse training'}
      </button>
      {open === 'choose' && <ChooseSheet onPick={setOpen} onClose={() => setOpen(undefined)} />}
      {open === 'log' && <AdHocLogFlow templates={templates} program={program} date={todayISO()} onClose={() => setOpen(undefined)} />}
      {open === 'walk' && <WalkPlanSheet onClose={() => setOpen(undefined)} />}
    </>
  );
}
