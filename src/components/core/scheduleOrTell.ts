// A move, swap, skip or Akkoord that cannot be worked out or written says so: a tap never does nothing.

import type { ScheduleProposal } from '../../engine/planning/scheduleProposals';
import { SWAP_STALE } from '../../storage/week/weekSwap';
import { PLAN_CHANGED_MEANWHILE } from '../../storage/week/planChangeWrite';
import { weekText } from '../../text/week';


type Tell = (title: string, line: string) => void;

function tellFailure(tell: Tell, err: unknown, swap: boolean) {
  console.error(swap ? 'Ruilen mislukt:' : 'Aanpassen mislukt:', err);
  const why = err instanceof Error && err.message === SWAP_STALE ? SWAP_STALE : swap ? weekText.stayed : weekText.lookAtWeek;
  tell(swap ? weekText.notSwapped : weekText.failed, why);
}

export const isPlanChangedMeanwhile = (err: unknown): boolean => err instanceof Error && err.message === PLAN_CHANGED_MEANWHILE;

/** Why an Akkoord on a proposal failed: the week changed, or the write went wrong. Nothing was stored. */
export const proposalFailureLine = (err: unknown): string =>
  isPlanChangedMeanwhile(err) ? weekText.changedMeanwhile : weekText.tryAgain;

// `reread` shows what is stored now, which may differ from what the screen still has.
export function applyOrTeller(apply: (proposal: ScheduleProposal) => Promise<void>, tell: Tell, reread: () => Promise<unknown>) {
  return async (proposal: ScheduleProposal): Promise<boolean> => {
    try {
      await apply(proposal);
      return true;
    } catch (err) {
      tellFailure(tell, err, !!proposal.swap);
      await reread().catch(() => undefined);
      return false;
    }
  };
}

// Working out the proposal can fail too. A training that is gone gives no changes and a reason: say that one.
export function proposeOrTell(propose: () => ScheduleProposal, tell: Tell): ScheduleProposal | undefined {
  try {
    const proposal = propose();
    if (!proposal.resolved && proposal.changes.length === 0) {
      tell(weekText.failed, proposal.reason);
      return undefined;
    }
    return proposal;
  } catch (err) {
    tellFailure(tell, err, false);
    return undefined;
  }
}
