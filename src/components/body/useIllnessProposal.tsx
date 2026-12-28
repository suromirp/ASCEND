import { useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import type { IllnessChange, IllnessPlan } from '../../engine/body/illness';
import type { Advice } from '../../engine/today/adviceEngine';
import { ProposalSheet } from '../planning/ProposalSheet';
import { withTimeout } from '../../utils/withTimeout';
import { coachText } from '../../text/coach';

const SAVE_LIMIT_MS = 15_000;

// Beside what the proposal names nothing moves (engine/planning/yourMoves.ts), so the days show just that.
const asNamed = <T,>(sessions: T): T => sessions;

// Reporting sick and being better are a proposal with Akkoord. When the planning does not change, the period is saved
// at once; otherwise the proposal comes first, and Liever niet leaves everything as it was.
export function useIllnessProposal() {
  const { planIllness, applyIllness } = useAppData();
  const [plan, setPlan] = useState<IllnessPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = async (change: IllnessChange) => {
    if (busy) return;
    setError(null);
    const next = planIllness(change);
    if (!next) return;
    if (!next.changesPlanning) {
      setBusy(true);
      try {
        await withTimeout(applyIllness(next), SAVE_LIMIT_MS, 'Opslaan');
      } catch {
        setError('Dat lukte nu niet. Probeer het zo nog eens.');
      } finally {
        setBusy(false);
      }
      return;
    }
    setPlan(next);
  };
  const sheet = plan && (
    <ProposalSheet
      advice={illnessAdvice(plan)}
      eyebrow={plan.change.action === 'recover' ? 'Weer beter' : 'Ziek melden'}
      summary={plan.change.action === 'recover' ? coachText.illness.recover : 'Dit gaat van je planning als je je ziek meldt.'}
      emptyText={coachText.illness.nothingGoes}
      extraLines={plan.lengths}
      scope={plan.scope}
      previewPass={asNamed}
      onRespond={async (response) => { if (response === 'accepted') await applyIllness(plan); }}
      onClose={() => setPlan(null)}
    />
  );
  return { request, sheet, busy, error };
}

function illnessAdvice(plan: IllnessPlan): Advice {
  return {
    id: `illness:${plan.proposal.id}`,
    trigger: 'plan_update',
    ruleId: 'ILLNESS',
    title: 'Zo ziet je planning eruit',
    effect: plan.preview,
    why: plan.proposal.explanation,
    priority: 0,
    proposal: plan.proposal,
  };
}
