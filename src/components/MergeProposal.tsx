// ASCEND: samenvoegen vanuit Week (I-382 stap 4). Het blad van een gemiste krachttraining krijgt de rij Samenvoegen als
// er deze week een gastheer is (engine/mergeSessions.ts#bestMerge); die rij opent het voorstel in het bestaande blad
// Zo ziet je week eruit, met Akkoord en Liever niet. Akkoord gaat door commitPlanChange, dus Ongedaan maken werkt zoals
// bij elk voorstel. Alleen tonen en doorgeven: de regels staan in engine/.

import type { Advice } from '../engine/adviceShared';
import { useAppData } from '../state/AppDataContext';
import { ProposalSheet } from './ProposalSheet';

// Het blad toont het feit, de tijdwinst en de prijs (summary) en waarom het kan (notes), niet alleen de titel (Lookout).
// Ook voor bijvullen (I-387): hetzelfde blad met een eigen kop en een eigen melding als het schrijven mislukt.
export function MergeProposalSheet({ advice, onClose, eyebrow = 'Samenvoegen', failed = 'Niet samengevoegd.' }: { advice: Advice; onClose: () => void; eyebrow?: string; failed?: string }) {
  const { commitPlanChange, showFailure } = useAppData();
  return (
    <ProposalSheet
      advice={advice}
      eyebrow={eyebrow}
      summary={advice.effect}
      notes={[advice.why]}
      notesTitle="Waarom kan dit?"
      onClose={onClose}
      onRespond={async (response) => {
        // Gelukt: de melding met Ongedaan maken. Niet gelukt (de week veranderde intussen): dat zeggen, niets geschreven.
        if (response === 'accepted' && advice.proposal && !(await commitPlanChange(advice.proposal, advice.title))) {
          showFailure(failed, 'Je week is intussen veranderd. Kijk wat er nu staat.');
        }
      }}
    />
  );
}
