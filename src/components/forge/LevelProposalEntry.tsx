// ASCEND: het voorstel "Je bent sterker geworden" op Forge (Krachtblok-wizard fase 4, E4.11). Een rij verschijnt alleen
// als je mijlpalen een hoger niveau rechtvaardigen. Akkoord schrijft één regel met bron voorstel; Liever niet schrijft
// niets aan het niveau en zet alleen de dag van het antwoord vast, zodat het niet terugkomt op dezelfde mijlpalen.
// Het plant niets: een hoger niveau geldt vanaf je volgende blok.
import { useMemo, useState } from 'react';
import { levelProposalView, LEVEL_SAVE_SLOW, proposalMilestoneLine, PROPOSAL_ROW_TITLE, PROPOSAL_SAVE_FAILED } from '../../engine/levelSheet';
import { resolveFigure } from '../../engine/figureSettings';
import { acceptLevelProposal, declineLevelProposal } from '../../engine/strengthLevel';
import { milestoneFigure } from '../../engine/strengthMilestones';
import { useAppData } from '../../state/AppDataContext';
import { formatDateNL, todayISO } from '../../utils/dates';
import { AskButtons } from '../krachtblok/AskButtons';
import { SheetRow, SheetRows } from '../SheetRows';
import { Sheet } from '../settings/Sheet';
import { useLevelWrite } from './useLevelWrite';
import { useStrengthMilestones } from './useStrengthMilestones';

export function LevelProposalEntry() {
  const { settings, sessionLogs } = useAppData();
  const { state } = useStrengthMilestones();
  const [open, setOpen] = useState(false);
  const { busy, problem, write } = useLevelWrite();
  const today = todayISO();
  const rows = state.phase === 'ready' ? state.rows : undefined;
  const view = useMemo(
    () => (rows ? levelProposalView({ settings: settings.strengthModel, logs: sessionLogs, rows, figure: milestoneFigure(resolveFigure(settings)), today }) : undefined),
    [rows, settings, sessionLogs, today],
  );
  if (!view) return null;
  const { proposal, text } = view;

  // Vers gelezen en alleen erbij (storage/strengthLevelWrite.ts): Akkoord een regel, Liever niet een dag in levelAsked.
  function answer(yes: boolean, close: () => void) {
    if (busy) return;
    const day = todayISO();
    void write((model) => (yes ? acceptLevelProposal(model, proposal, day) : declineLevelProposal(model, proposal, day)), close);
  }

  return (
    <>
      <SheetRows>
        <SheetRow title={PROPOSAL_ROW_TITLE} sub={text.fact ?? text.milestone} onClick={() => setOpen(true)} sheetFrom />
      </SheetRows>
      {open && (
        <Sheet eyebrow={text.eyebrow} title={text.title} line={text.fact} onClose={() => setOpen(false)}>
          {(close) => (
            <>
              <p className="st-hint st-hint-note">{proposalMilestoneLine(text, formatDateNL)}</p>
              <p className="st-hint">{text.question}</p>
              <ul className="st-hint list-disc pl-5">
                {text.changes.map((c) => <li key={c}>{c}</li>)}
              </ul>
              <p className="st-hint">{text.when}</p>
              {busy && <p className="st-hint" role="status">Even opslaan…</p>}
              {problem === 'failed' && <p className="st-hint warn" role="alert">{PROPOSAL_SAVE_FAILED}</p>}
              {problem === 'slow' && <p className="st-hint" role="status">{LEVEL_SAVE_SLOW}</p>}
              <div className="mt-4"><AskButtons onNo={() => answer(false, close)} onYes={() => answer(true, close)} busy={busy} /></div>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
