// The proposal "Je bent sterker geworden". Akkoord writes one line with source `voorstel`; Liever niet leaves the
// level alone and stores only the day of the answer, so it does not come back on the same milestones. It plans
// nothing: a higher level holds from your next block.
import { useMemo, useState } from 'react';
import { levelProposalView, LEVEL_SAVE_SLOW, proposalMilestoneLine, PROPOSAL_ROW_TITLE, PROPOSAL_SAVE_FAILED } from '../../../engine/forge/program/levelSheet';
import { resolveFigure } from '../../../engine/settings/figureSettings';
import { acceptLevelProposal, declineLevelProposal } from '../../../engine/forge/program/strengthLevel';
import { milestoneFigure } from '../../../engine/forge/program/strengthMilestones';
import { useAppData } from '../../../state/AppDataContext';
import { formatDateNL, todayISO } from '../../../utils/dates';
import { AskButtons } from '../strengthBlock/AskButtons';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { Sheet } from '../../settings/Sheet';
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

  // Read fresh and only added to: a line for Akkoord, a day in levelAsked for Liever niet.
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
