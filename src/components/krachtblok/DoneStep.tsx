// ASCEND: Klaar, je Krachtblok staat. De feitregel, wat er gebeurde en, als deze en volgende week anders zijn dan het
// nieuwe blok, een voorstel met Akkoord om ook die aan te passen (bevestigde weken veranderen nooit stil).
import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ISSUE_NOT_ALL_PLACED } from '../../engine/proposalIssues';
import { changeLines } from '../../engine/strengthBlockChange';
import { NO_BLOCK_LINE } from '../../engine/strengthTraining';
import { computeStrengthPlacementPlanForCommittedRange } from '../../engine/strengthScheduling';
import { useAppData } from '../../state/AppDataContext';
import { withTimeout } from '../../utils/withTimeout';
import { todayISO } from '../../utils/dates';
import { PrimaryButton, SecondaryButton } from '../ui';
import { TextButton } from '../TextButton';
import { SAVE_TIMEOUT_MS, saveFailed } from '../forge/krachtblokSave';
import { AskButtons } from './AskButtons';
import { StepFrame } from './StepFrame';
import type { Wizard } from './useWizard';

const DIM = { color: 'var(--color-ink-dim)' };
const MAX_LINES = 6;

type Phase = 'idle' | 'ask' | 'busy' | 'applied' | 'none';

export function DoneStep({ w }: { w: Wizard }) {
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as { newBlock?: boolean; weeksChanged?: number };
  const { templates, plannedSessions, sessionLogs, goalEngineConfig, goalOverviews, program, applyStrengthPlacementToCommittedRange } = useAppData();
  const strategy = w.strategy;
  const [phase, setPhase] = useState<Phase>('idle');
  const [note, setNote] = useState<string | null>(null);
  const committed = useMemo(
    () => (strategy ? computeStrengthPlacementPlanForCommittedRange(strategy, plannedSessions, templates, goalEngineConfig.availability, sessionLogs, todayISO(), goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference) : undefined),
    [strategy, plannedSessions, templates, goalEngineConfig.availability, goalEngineConfig.strategy.sameDayPairingPreference, sessionLogs, goalOverviews, program],
  );
  const nothing = !committed || committed.changes.length === 0;
  const blocked = nothing && committed?.issue === ISSUE_NOT_ALL_PLACED;

  async function apply() {
    if (!strategy) return;
    setPhase('busy');
    setNote(null);
    try {
      const done = await withTimeout(applyStrengthPlacementToCommittedRange(strategy), SAVE_TIMEOUT_MS);
      setPhase(done ? 'applied' : 'none');
    } catch (err) {
      setNote(saveFailed(err));
      setPhase('ask');
    }
  }

  const what = state.weeksChanged !== undefined
    ? state.weeksChanged === 0
      ? 'Je planning klopte hier al mee.'
      : `${state.weeksChanged} ${state.weeksChanged === 1 ? 'week bijgewerkt' : 'weken bijgewerkt'}. Deze en volgende week zijn niet veranderd.`
    : 'Deze en volgende week zijn niet veranderd.';

  if (phase === 'ask' || phase === 'busy') {
    return (
      <StepFrame step="klaar">
        <p className="text-sm leading-snug" style={DIM}>Dit past je aan voor deze en volgende week. Wat je al deed blijft staan.</p>
        {committed && (
          <div className="flex flex-col gap-1 text-sm leading-snug" style={DIM}>
            {changeLines(committed.changes, plannedSessions, templates).slice(0, MAX_LINES).map((l, i) => <p key={i}>{l}</p>)}
          </div>
        )}
        {note && <p className="text-sm" role="status" style={{ color: 'var(--color-warning)' }}>{note}</p>}
        <AskButtons onNo={() => setPhase('idle')} onYes={() => void apply()} busy={phase === 'busy'} />
      </StepFrame>
    );
  }

  return (
    <StepFrame step="klaar">
      <p className="font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{w.view.factLine ?? NO_BLOCK_LINE}</p>
      <p className="text-sm leading-snug" style={DIM}>
        {phase === 'applied' ? (blocked ? 'Wat kon is aangepast. Dit past nog niet:' : 'Deze en volgende week zijn aangepast.') : phase === 'none' ? (blocked ? 'Dit past nog niet:' : 'Deze en volgende week hoeven niet meer te veranderen.') : what}
      </p>
      {blocked && committed && <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{committed.consequences}</p>}
      {phase === 'idle' && !nothing && <div className="flex"><SecondaryButton onClick={() => setPhase('ask')}>Ook deze en volgende week</SecondaryButton></div>}
      <div className="flex flex-col items-start gap-2">
        <PrimaryButton onClick={() => navigate('/forge')}>Naar Forge</PrimaryButton>
        <TextButton tone="ink" onClick={() => navigate('/week')}>Bekijk je week</TextButton>
      </div>
    </StepFrame>
  );
}
