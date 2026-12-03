// ASCEND: de ingang van het blad Krachtblok op Forge (docs/beslissingen/2026-12-03-krachtblok-een-plek.md): één rij met
// de feitregel van het blok. Het blad groeit uit de rij (`data-sheet-from`).
import { useState } from 'react';
import { NO_BLOCK_LINE } from '../../engine/strengthTraining';
import { SheetRow, SheetRows } from '../SheetRows';
import { KrachtblokSheet } from './KrachtblokSheet';
import { useStrengthBlock } from './useStrengthBlock';

export function KrachtblokEntry() {
  const [open, setOpen] = useState(false);
  const view = useStrengthBlock();
  return (
    <>
      <SheetRows>
        <SheetRow title="Krachtblok" sub={view.factLine ?? NO_BLOCK_LINE} onClick={() => setOpen(true)} sheetFrom />
      </SheetRows>
      {open && <KrachtblokSheet onClose={() => setOpen(false)} />}
    </>
  );
}
