// ASCEND: Opbouw starten en Vastzetten in een lopend Krachtblok (I-430 stap 2). Een rij op Forge opent het blad met
// Akkoord en Liever niet; na Akkoord staat de stand er met één tik terug (Opbouw stoppen of Opbouw hervatten). Dit
// rekent niets zelf (engine/rampProposal.ts, useRampProposal.ts). Nooit naast het voorstel aan het blokeinde of de
// lichte week: ForgeBlockRows toont dit alleen zonder dat voorstel.
import { useState } from 'react';
import { RAMP_DECLINE_LINE, rampProposalText, type RampProposal } from '../../engine/rampProposal';
import { AskButtons } from '../krachtblok/AskButtons';
import { SheetRow, SheetRows } from '../SheetRows';
import { Sheet } from '../settings/Sheet';
import { TextButton } from '../TextButton';
import { useRampProposal, type RampProposalState } from './useRampProposal';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const WARN = { color: 'var(--color-warning)' };

export function RampProposalEntry() {
  const ramp = useRampProposal();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | undefined>(undefined);
  const { proposal, status } = ramp;
  if (proposal) {
    const text = rampProposalText(proposal);
    return (
      <>
        <SheetRows>
          <SheetRow title={text.title} sub={text.row} onClick={() => setOpen(true)} sheetFrom />
        </SheetRows>
        {open && <RampProposalSheet proposal={proposal} ramp={ramp} onClose={() => setOpen(false)} />}
      </>
    );
  }
  if (!status) return null;
  async function undo() {
    if (ramp.busy) return;
    setNote(undefined);
    const out = await ramp.undo();
    if (!out.done) setNote(out.note);
  }
  return (
    <div className="flex flex-col gap-1 px-1">
      <p className="text-sm leading-snug" style={DIM}>{status.line}</p>
      <div className="flex"><TextButton tone="ink" onClick={() => void undo()} disabled={ramp.busy}>{ramp.busy ? 'Bezig…' : status.button}</TextButton></div>
      {note && <p className="text-sm leading-snug" style={WARN} role="alert">{note}</p>}
    </div>
  );
}

function RampProposalSheet({ proposal, ramp, onClose }: { proposal: RampProposal; ramp: RampProposalState; onClose: () => void }) {
  const [note, setNote] = useState<string | undefined>(undefined);
  const text = rampProposalText(proposal);

  async function answer(yes: boolean, close: () => void) {
    if (ramp.busy) return;
    setNote(undefined);
    const out = yes ? await ramp.accept() : await ramp.decline();
    if (out.done) close();
    else setNote(out.note);
  }

  return (
    <Sheet eyebrow="Krachtblok" title={text.title} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            {text.lines.map((l) => <p key={l} className="text-sm leading-snug" style={INK}>{l}</p>)}
          </div>
          {note && <p className="text-sm leading-snug" style={WARN} role="alert">{note}</p>}
          <AskButtons onNo={() => void answer(false, close)} onYes={() => void answer(true, close)} busy={ramp.busy} />
          <p className="text-sm leading-snug" style={DIM}>{RAMP_DECLINE_LINE}</p>
        </div>
      )}
    </Sheet>
  );
}
