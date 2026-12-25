// Merging from Week: the proposal in the existing sheet, with Akkoord and Liever niet. Akkoord goes through
// commitPlanChange, so undo works as for any proposal.

import type { Advice } from '../../engine/today/adviceShared';
import { weekText } from '../../text/week';
import { useAppData } from '../../state/AppDataContext';
import { ProposalSheet } from '../planning/ProposalSheet';

// The sheet shows the fact, the time saved, the cost and why it is possible. Topping up uses it too, with its own
// heading and its own notice when the write fails.
export function MergeProposalSheet({ advice, onClose, eyebrow = 'Samenvoegen', failed = 'Niet samengevoegd.', notesTitle = 'Waarom kan dit?' }: { advice: Advice; onClose: () => void; eyebrow?: string; failed?: string; notesTitle?: string }) {
  const { commitPlanChange, showFailure } = useAppData();
  return (
    <ProposalSheet
      advice={advice}
      eyebrow={eyebrow}
      summary={advice.effect}
      notes={[advice.why]}
      notesTitle={notesTitle}
      onClose={onClose}
      onRespond={async (response) => {
        // A success gives the notice with undo. When the week changed in the meantime or the write failed, nothing was
        // stored, and that is said.
        if (response !== 'accepted' || !advice.proposal) return;
        try {
          if (!(await commitPlanChange(advice.proposal, advice.title))) showFailure(failed, weekText.changedMeanwhile);
        } catch (err) {
          console.error('Voorstel opslaan mislukt:', err);
          showFailure(failed, weekText.tryAgain);
        }
      }}
    />
  );
}
