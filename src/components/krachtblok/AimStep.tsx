// ASCEND: stap 1 van de Krachtblok-pagina, het doel. Vier rijen, de gekozen is stil. Het doel geldt bij Slim en bij
// Vast; het wordt pas na Akkoord opgeslagen (engine/krachtblokDraft.ts#draftStrengthModel).
import { CHOICES } from '../../data/settingsChoices';
import { AIM_BOTH_LINE, stepAfter, stepPath } from '../../engine/krachtblokWizard';
import type { StrengthAim } from '../../engine/strengthSettings';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { levelPartsStepLine, partRowsIfOn } from '../../engine/levelParts';
import { levelSheetView, levelStepLine } from '../../engine/levelSheet';
import { todayISO } from '../../utils/dates';
import { useAppData } from '../../state/AppDataContext';
import { LevelSheet } from '../forge/LevelSheet';
import { TextButton } from '../TextButton';
import { ChoiceRow, ChoiceRows } from './ChoiceRow';
import { StepFrame } from './StepFrame';
import type { Wizard } from './useWizard';

const DIM = { color: 'var(--color-ink-dim)' };

export function AimStep({ w }: { w: Wizard }) {
  const navigate = useNavigate();
  const { settings, sessionLogs } = useAppData();
  const [levelOpen, setLevelOpen] = useState(false);
  const draft = w.draft;
  if (!draft) return null;
  // Per onderdeel: de twee niveaus in één regel met de vraag; anders de regel van fase 4, ongewijzigd (E4b.1).
  const parts = partRowsIfOn({ settings: settings.strengthModel, logs: sessionLogs, today: todayISO() });
  const advice = CHOICES.krachtDoel.advice;
  return (
    <StepFrame step="doel" onNext={() => navigate(stepPath(stepAfter('doel') ?? 'trainingen'))}>
      {w.view.factLine && !w.view.overSince && <p className="text-sm leading-snug" style={DIM}>{`Nu: ${w.view.factLine}.`}</p>}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm leading-snug" style={DIM}>{parts ? levelPartsStepLine(parts) : levelStepLine(levelSheetView({ settings: settings.strengthModel, logs: sessionLogs, today: todayISO() }).level)}</p>
        <TextButton tone="ink" onClick={() => setLevelOpen(true)}>Aanpassen</TextButton>
      </div>
      <ChoiceRows label="Waar train je voor">
        {CHOICES.krachtDoel.options.map((o) => (
          <ChoiceRow
            key={o.value}
            title={o.short ?? o.label}
            // De rij van het advies zegt het al in het label ernaast; de zin begint dan niet nog eens met "Het advies".
            sub={o.value === advice ? o.note?.replace(/^Het advies\.\s*/, '') : o.note}
            selected={o.value === draft.aim}
            advice={o.value === advice}
            onClick={() => w.set({ ...draft, aim: o.value as StrengthAim })}
          />
        ))}
      </ChoiceRows>
      <p className="text-sm leading-snug" style={DIM}>{AIM_BOTH_LINE}</p>
      {levelOpen && <LevelSheet onClose={() => setLevelOpen(false)} />}
    </StepFrame>
  );
}
