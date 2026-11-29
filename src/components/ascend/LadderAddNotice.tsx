// Het voorstel op de kaart Calisthenics algemeen: zet de eerste passende stap in één krachttraining
// (engine/ladderAddProposal.ts, useLadderAddProposal.ts). Alleen weergave. Zolang het open is een rij Voorstel als
// eerste rij van de kaart (LadderAddRow); die opent het blad met Liever niet links en Akkoord rechts (LadderAddSheet).
// Na Akkoord sluit het blad en staat Ongedaan maken onder de kaart (LadderAddNotice). Verschijnt met mx-row-in: in
// Rustig en Uit meteen op de eindstand. Besluit: docs/beslissingen/2026-11-26-calisthenics-voorstel-benen-en-romp.md.

import { useEffect, useRef } from 'react';
import type { ladderAddText } from '../../engine/ladderAddProposal';
import { Icon } from '../icons';
import { TextButton } from '../TextButton';
import { SecondaryButton } from '../ui';
import { Sheet } from '../settings/Sheet';
import type { LadderAddState } from './useLadderAddProposal';

export interface LadderAddProps {
  text: ReturnType<typeof ladderAddText>;
  state: LadderAddState;
  onAccept: () => void;
  onDecline: () => void;
  onUndo: () => void;
}

export function LadderAddRow({ text, onOpen }: { text: LadderAddProps['text']; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} data-sheet-from data-testid="algemeen-ladder-voorstel" className="mx-row-in flex min-h-[56px] w-full items-center justify-between gap-3 border-b py-2 text-left" style={{ borderColor: 'var(--color-card-border)' }}>
      <span className="shrink-0 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Voorstel</span>
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate text-sm" style={{ color: 'var(--color-ink)' }}>{text.short}</span>
        <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
      </span>
    </button>
  );
}

export function LadderAddSheet({ text, state, onAccept, onDecline, onClose }: LadderAddProps & { onClose: () => void }) {
  const declining = useRef(false);
  return (
    <Sheet eyebrow="Voorstel" title={text.question} onClose={() => { onClose(); if (declining.current) onDecline(); }}>
      {(close) => <ProposalBody text={text} state={state} onAccept={onAccept} onDecline={() => { declining.current = true; close(); }} close={close} />}
    </Sheet>
  );
}

function ProposalBody({ text, state, onAccept, onDecline, close }: { text: LadderAddProps['text']; state: LadderAddState; onAccept: () => void; onDecline: () => void; close: () => void }) {
  // Na Akkoord sluit het blad; de bevestiging met Ongedaan maken staat onder de kaart.
  useEffect(() => { if (state === 'done') close(); }, [state, close]);
  const warn = { color: 'var(--color-warning)' };
  return (
    <div className="flex flex-col gap-3" role="group" aria-label="Voorstel voor je training">
      <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{text.dose}</p>
      {state === 'failed' && <p role="status" className="text-xs" style={warn}>Opslaan lukte niet op tijd. Probeer het nog eens; je plan is niet veranderd.</p>}
      <div className="mt-1 flex gap-3">
        <SecondaryButton disabled={state === 'busy'} onClick={onDecline}>Liever niet</SecondaryButton>
        <SecondaryButton disabled={state === 'busy'} onClick={onAccept} className="bg-action-soft">Akkoord</SecondaryButton>
      </div>
    </div>
  );
}

// Na Akkoord: de bevestiging en Ongedaan maken, onder de kaart.
export function LadderAddNotice({ text, state, onUndo }: LadderAddProps) {
  const ink = { color: 'var(--color-ink)' };
  const warn = { color: 'var(--color-warning)' };
  return (
    <div className="mx-row-in -mt-1 flex flex-col gap-1.5 px-1" role="group" aria-label="Voorstel voor je training">
      {state === 'undone' ? (
        <p role="status" className="text-sm leading-relaxed" style={ink}>{text.undone}</p>
      ) : (
        <>
          <p role="status" className="text-sm leading-relaxed" style={ink}>{text.done}</p>
          {state === 'undoFailed' && <p role="status" className="text-xs" style={warn}>Ongedaan maken lukte niet op tijd. Probeer het nog eens.</p>}
          <div className="-mb-1">
            <TextButton tone="dim" disabled={state === 'undoing'} onClick={onUndo}>Ongedaan maken</TextButton>
          </div>
        </>
      )}
    </div>
  );
}
