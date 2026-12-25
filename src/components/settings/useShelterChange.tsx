import type { ReactNode } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useHorizonChange } from '../goals/useHorizonChange';
import { journeyTrekGoal, shelterShort, withShelter, type TrekShelter } from '../../engine/route/trekShelter';
import { todayISO } from '../../utils/dates';
import { PROPOSAL_LINE } from '../../data/proposalLine';

// Another choice for Slapen onderweg changes the kind of your trek and so the build-up, so it goes as a proposal with
// Akkoord. `outcome` runs when the proposal has an outcome: stored, or Liever niet. When it fails or is outdated
// neither runs, and `note` says what happened.
export function useShelterChange(): {
  choose: (shelter: TrekShelter, outcome?: { onStored?: () => void; onDeclined?: () => void }) => Promise<void>;
  note: string | null;
  busy: boolean;
  sheet: ReactNode;
} {
  const { trainingGoals, goalMilestones, planHorizonChange } = useAppData();
  const horizon = useHorizonChange();

  async function choose(shelter: TrekShelter, outcome: { onStored?: () => void; onDeclined?: () => void } = {}) {
    const pick = journeyTrekGoal(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), todayISO());
    if (!pick) return;
    const next = withShelter(pick.goal, shelter, new Date().toISOString());
    await horizon.propose(
      () => planHorizonChange({
        title: `Slapen onderweg: ${shelterShort(shelter).toLowerCase()}`,
        why: 'Volgt je keuze voor slapen onderweg.',
        explanation: `Hutten of tent verandert de soort van je tocht en daarmee de afbouw. De paklijst en de Reisplanner volgen je keuze. Je rugzakgewicht blijft wat bij je doel staat. ${PROPOSAL_LINE}`,
        trigger: 'goal_changed',
        goals: [next],
      }),
      { eyebrow: 'Slapen onderweg', ask: 'always', alwaysAsk: true, declined: 'Je doel en je planning blijven zoals ze waren.', ...(outcome.onStored ? { onStored: outcome.onStored } : {}), ...(outcome.onDeclined ? { onDeclined: outcome.onDeclined } : {}) },
    );
  }

  return { choose, note: horizon.note, busy: horizon.busy, sheet: horizon.sheet };
}
