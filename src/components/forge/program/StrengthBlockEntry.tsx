// The row Krachtblok on Forge with the fact line of the block. When a draft of the Krachtblok page is kept, a row
// below it says that you were busy.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BUSY_LINE } from '../../../engine/forge/program/strengthBlockWizard/wizardConcept';
import { FIRST_STEP, stepPath } from '../../../engine/forge/program/strengthBlockWizard/wizardSteps';
import { NO_BLOCK_LINE, strengthTrainingOn } from '../../../engine/forge/program/strengthTraining';
import { useAppData } from '../../../state/AppDataContext';
import { conceptBase, hasConcept } from '../../../utils/strengthBlockConcept';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { TextButton } from '../../core/TextButton';
import { StrengthBlockSheet } from './StrengthBlockSheet';
import { useStrengthBlock } from './useStrengthBlock';

export function StrengthBlockEntry() {
  const [open, setOpen] = useState(false);
  const view = useStrengthBlock();
  const { settings } = useAppData();
  const navigate = useNavigate();
  // Read at every render: after Weggooien in the sheet the line is gone.
  const busy = strengthTrainingOn(settings) && hasConcept(conceptBase(view.strategyId));
  // Without a block there is only one thing to do here, so the row goes straight to it. Week per spier stands on Forge
  // itself and Slim or Vast in Instellingen.
  const toWizard = strengthTrainingOn(settings) && !view.hasBlock;
  return (
    <>
      <SheetRows>
        <SheetRow title="Krachtblok" sub={view.factLine ?? NO_BLOCK_LINE} onClick={() => (toWizard ? navigate(stepPath(FIRST_STEP)) : setOpen(true))} sheetFrom={!toWizard} />
      </SheetRows>
      {busy && !open && (
        <div className="flex items-center justify-between gap-3 px-1">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{BUSY_LINE}</p>
          <TextButton tone="ink" onClick={() => navigate(stepPath(FIRST_STEP))}>Verder gaan</TextButton>
        </div>
      )}
      {open && <StrengthBlockSheet onClose={() => setOpen(false)} />}
    </>
  );
}
