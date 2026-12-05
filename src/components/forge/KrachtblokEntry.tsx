// ASCEND: de ingang van het blad Krachtblok op Forge (docs/beslissingen/2026-12-03-krachtblok-een-plek.md): één rij met
// de feitregel van het blok. Het blad groeit uit de rij (`data-sheet-from`). Staat er een concept van de Krachtblok-
// pagina, dan zegt de rij eronder dat je bezig was, met Verder gaan (Pathfinder fase 3).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BUSY_LINE, FIRST_STEP, stepPath } from '../../engine/krachtblokWizard';
import { NO_BLOCK_LINE, strengthTrainingOn } from '../../engine/strengthTraining';
import { useAppData } from '../../state/AppDataContext';
import { conceptBase, hasConcept } from '../../utils/krachtblokConcept';
import { SheetRow, SheetRows } from '../SheetRows';
import { TextButton } from '../TextButton';
import { KrachtblokSheet } from './KrachtblokSheet';
import { useStrengthBlock } from './useStrengthBlock';

export function KrachtblokEntry() {
  const [open, setOpen] = useState(false);
  const view = useStrengthBlock();
  const { settings } = useAppData();
  const navigate = useNavigate();
  // Gelezen bij elke tekening: na Weggooien in het blad (dat sluit) staat de regel er niet meer.
  const busy = strengthTrainingOn(settings) && hasConcept(conceptBase(view.strategyId));
  return (
    <>
      <SheetRows>
        <SheetRow title="Krachtblok" sub={view.factLine ?? NO_BLOCK_LINE} onClick={() => setOpen(true)} sheetFrom />
      </SheetRows>
      {busy && !open && (
        <div className="flex items-center justify-between gap-3 px-1">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{BUSY_LINE}</p>
          <TextButton tone="ink" onClick={() => navigate(stepPath(FIRST_STEP))}>Verder gaan</TextButton>
        </div>
      )}
      {open && <KrachtblokSheet onClose={() => setOpen(false)} />}
    </>
  );
}
