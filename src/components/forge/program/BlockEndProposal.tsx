// The block on Forge: the row that opens the story at the end of a block, and the small proposals for a light week and
// for an easy restart after a break. One Akkoord with one mint button.
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BLOCK_END_ROW_TITLE, LIGHT_DUE_ROW_TITLE, type BlockEndView } from '../../../engine/planning/blockEnd';
import { RESTART_DECLINE_LINE, RESTART_ROW_TITLE } from '../../../engine/forge/program/restartAfterBreak';
import { blockReviewText } from '../../../text/blockReview';
import { AskButtons } from '../strengthBlock/AskButtons';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { Sheet } from '../../settings/Sheet';
import { BlockEndStory } from './BlockEndStory';
import { StrengthBlockEntry } from './StrengthBlockEntry';
import { LevelProposalEntry } from './LevelProposalEntry';
import { RampProposalEntry } from './RampProposalEntry';
import { useBlockEnd, type BlockEnd } from './useBlockEnd';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const WARN = { color: 'var(--color-warning)' };

function BlockEndEntry({ blockEnd }: { blockEnd: BlockEnd }) {
  // What was opened stays, because after Akkoord there is no block end any more and the story still says how it went.
  const [opened, setOpened] = useState<BlockEndView | undefined>(undefined);
  const { view } = blockEnd;
  const close = () => setOpened(undefined);
  // Vandaag and the sheet Krachtblok open the story here. The state goes first, or a reload would open it again.
  const navigate = useNavigate();
  const { state, pathname } = useLocation();
  const asked = (state as { blockEnd?: unknown } | null)?.blockEnd === true && view;
  useEffect(() => {
    if (!asked) return;
    navigate(pathname, { replace: true, state: null });
    // Only after the history is clean: the open story puts its own step on top of it for the back button.
    if (asked.kind === 'blokeinde') void Promise.resolve().then(() => setOpened(asked));
  }, [asked, navigate, pathname]);
  return (
    <>
      {view && (
        <SheetRows>
          <SheetRow
            title={view.kind === 'blokeinde' ? BLOCK_END_ROW_TITLE : view.kind === 'herstart' ? RESTART_ROW_TITLE : view.withPlanLine ? view.title : LIGHT_DUE_ROW_TITLE}
            sub={view.kind === 'blokeinde' ? blockReviewText.openRow : view.factLine}
            onClick={() => setOpened(view)}
            sheetFrom
          />
        </SheetRows>
      )}
      {opened && (opened.kind === 'blokeinde'
        ? <BlockEndStory view={opened} blockEnd={blockEnd} onClose={close} />
        : <LightWeekProposal view={opened} blockEnd={blockEnd} onClose={close} />)}
    </>
  );
}

export function LightWeekProposal({ view, blockEnd, onClose }: { view: BlockEndView; blockEnd: BlockEnd; onClose: () => void }) {
  const [note, setNote] = useState<string | undefined>(undefined);
  const { busy } = blockEnd;
  const rt = view.restartText;

  async function answer(yes: boolean, close: () => void) {
    if (busy) return;
    setNote(undefined);
    const out = yes ? await blockEnd.accept(true) : await blockEnd.decline();
    if (out.done) close();
    else setNote(out.note);
  }

  return (
    <Sheet eyebrow={view.eyebrow} title={view.title} {...(view.factLine ? { line: view.factLine } : {})} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-4">
          {rt ? (
            <div className="flex flex-col gap-1">
              <p className="text-sm leading-snug" style={INK}>{rt.planLine}</p>
              {rt.example && <p className="text-sm leading-snug" style={DIM}>{rt.example}</p>}
              <p className="text-sm leading-snug" style={DIM}>{rt.weightLine}</p>
              {rt.lines.map((l) => <p key={l} className="text-sm leading-snug" style={DIM}>{l}</p>)}
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <p className="text-sm leading-snug" style={INK}>{view.lightLine}</p>
              {view.withPlanLine && <p className="text-sm leading-snug" style={DIM}>{view.withPlanLine}</p>}
              {view.runRestLine && <p className="text-sm leading-snug" style={DIM}>{view.runRestLine}</p>}
            </div>
          )}
          {note && <p className="text-sm leading-snug" style={WARN} role="alert">{note}</p>}
          <AskButtons onNo={() => void answer(false, close)} onYes={() => void answer(true, close)} busy={busy} />
          {rt && <p className="text-sm leading-snug" style={DIM}>{RESTART_DECLINE_LINE}</p>}
        </div>
      )}
    </Sheet>
  );
}

/**
 * The rows of the block on Forge. While the end of a block is open the level goes along with it and its separate row
 * stays away. Opbouw starten or Vastzetten comes only when no other proposal about the block is there.
 */
export function ForgeBlockRows() {
  const blockEnd = useBlockEnd();
  return (
    <>
      <BlockEndEntry blockEnd={blockEnd} />
      <StrengthBlockEntry />
      {!blockEnd.view && <RampProposalEntry />}
      {blockEnd.view?.kind !== 'blokeinde' && <LevelProposalEntry />}
    </>
  );
}
