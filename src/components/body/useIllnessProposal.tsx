import { useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import type { IllnessChange, IllnessPlan } from '../../engine/body/illness';
import type { Advice } from '../../engine/today/adviceEngine';
import { ProposalSheet } from '../planning/ProposalSheet';
import { withTimeout } from '../../utils/withTimeout';
import { coachText } from '../../text/coach';
import { feverTraining, type FeverTraining } from '../../engine/body/feverMove';
import { todayISO } from '../../utils/dates';
import { FeverWhy } from './FeverWhy';

const SAVE_LIMIT_MS = 15_000;
// Two weeks of days, not just the three nearest.
const ALL_DAYS = 14;

// Beside what the proposal names nothing moves (engine/planning/yourMoves.ts), so the days show just that.
const asNamed = <T,>(sessions: T): T => sessions;

// Reporting sick and being better are a proposal with Akkoord. When the planning does not change, the period is saved
// at once; otherwise the proposal comes first, and Liever niet leaves everything as it was.
export function useIllnessProposal() {
  const { planIllness, applyIllness, plannedSessions, templateById, sessionLogs, suggestMoves } = useAppData();
  const [plan, setPlan] = useState<IllnessPlan | null>(null);
  // With a fever: where your training goes.
  const [training, setTraining] = useState<FeverTraining | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = async (change: IllnessChange) => {
    if (busy) return;
    setError(null);
    const goes = change.action === 'report' ? feverTraining({ kind: change.kind, sessions: plannedSessions, templateById, logs: sessionLogs, today: todayISO(), suggest: (id) => suggestMoves(id, ALL_DAYS) }) : undefined;
    const next = planIllness(goes?.kind === 'move' && change.action === 'report' ? { ...change, move: { sessionId: goes.sessionId, to: goes.to } } : change);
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
    setTraining(goes);
    setPlan(next);
  };
  const fever = plan?.change.action === 'report' && plan.change.kind !== 'above_neck';
  // Letting it go is the other answer: the same proposal without the move.
  const letGo = () => {
    if (plan?.change.action !== 'report') return;
    const without = planIllness({ action: 'report', kind: plan.change.kind });
    setTraining(undefined);
    setPlan(without ?? null);
  };
  const sheet = plan && (
    <ProposalSheet
      key={training?.kind === 'move' ? 'move' : 'plain'}
      advice={illnessAdvice(plan, fever)}
      eyebrow={plan.change.action === 'recover' ? 'Weer beter' : 'Ziek melden'}
      summary={plan.change.action === 'recover' ? coachText.illness.recover : fever ? undefined : coachText.illness.report}
      picture={fever ? <FeverWhy training={training} plan={plan} /> : undefined}
      alternative={training?.kind === 'move' ? { label: coachText.illness.fever.letGo, onClick: letGo } : undefined}
      trainingsOnly={fever}
      restGoes={fever ? coachText.illness.fever.restGoes : undefined}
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

function illnessAdvice(plan: IllnessPlan, fever: boolean): Advice {
  return {
    id: `illness:${plan.proposal.id}`,
    trigger: 'plan_update',
    ruleId: 'ILLNESS',
    title: fever ? coachText.illness.fever.title : 'Zo ziet je planning eruit',
    effect: plan.preview,
    why: plan.proposal.explanation,
    priority: 0,
    proposal: plan.proposal,
  };
}
