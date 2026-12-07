// ASCEND: het voorstel "Je bent sterker geworden" op Forge (Krachtblok-wizard fase 4, E4.11). Een rij verschijnt alleen
// als je mijlpalen een hoger niveau rechtvaardigen. Akkoord schrijft één regel met bron voorstel; Liever niet schrijft
// niets aan het niveau en zet alleen de dag van het antwoord vast, zodat het niet terugkomt op dezelfde mijlpalen.
// Het plant niets: een hoger niveau geldt vanaf je volgende blok.
import { useMemo, useState } from 'react';
import { levelProposalView, LEVEL_SAVE_MS, proposalMilestoneLine, PROPOSAL_ROW_TITLE, PROPOSAL_SAVE_FAILED } from '../../engine/levelSheet';
import { resolveFigure } from '../../engine/figureSettings';
import { acceptLevelProposal, declineLevelProposal } from '../../engine/strengthLevel';
import { milestoneFigure } from '../../engine/strengthMilestones';
import { useAppData } from '../../state/AppDataContext';
import { formatDateNL, todayISO } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';
import { AskButtons } from '../krachtblok/AskButtons';
import { SheetRow, SheetRows } from '../SheetRows';
import { Sheet } from '../settings/Sheet';
import { useStrengthMilestones } from './useStrengthMilestones';

export function LevelProposalEntry() {
  const { settings, sessionLogs, updateSettings } = useAppData();
  const { state } = useStrengthMilestones();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const today = todayISO();
  const rows = state.phase === 'ready' ? state.rows : undefined;
  const view = useMemo(
    () => (rows ? levelProposalView({ settings: settings.strengthModel, logs: sessionLogs, rows, figure: milestoneFigure(resolveFigure(settings)), today }) : undefined),
    [rows, settings, sessionLogs, today],
  );
  if (!view) return null;
  const { proposal, text } = view;

  async function answer(yes: boolean, close: () => void) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const next = yes ? acceptLevelProposal(settings.strengthModel, proposal, todayISO()) : declineLevelProposal(settings.strengthModel, proposal, todayISO());
      await withTimeout(updateSettings({ strengthModel: next }), LEVEL_SAVE_MS);
      close();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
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
              <p className="st-hint">{proposalMilestoneLine(text, formatDateNL)}</p>
              <p className="st-hint">{text.question}</p>
              <ul className="st-hint list-disc pl-5">
                {text.changes.map((c) => <li key={c}>{c}</li>)}
              </ul>
              <p className="st-hint">{text.when}</p>
              {busy && <p className="st-hint" role="status">Even opslaan…</p>}
              {failed && <p className="st-hint warn" role="alert">{PROPOSAL_SAVE_FAILED}</p>}
              <AskButtons onNo={() => void answer(false, close)} onYes={() => void answer(true, close)} busy={busy} />
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
