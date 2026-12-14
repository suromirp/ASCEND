// ASCEND: het voorstel aan het blokeinde, "Je blok is klaar" (Krachtblok-wizard fase 5, ontwerp 7.3), en het losse
// voorstel voor een lichte week als het maximum bereikt is (7.2). Een rij op Forge opent het blad; het blad bestaat
// alleen als er een voorstel is, dus er is geen lege stand. Eén Akkoord, één mint: de schakelaar voor de lichte week en
// een hoger niveau gaan met hetzelfde Akkoord mee. Dit blad rekent niets zelf (engine/blockEnd.ts, useBlockEnd.ts).
// Fase 6: Rustig terug beginnen na een pauze staat op dezelfde plek, als eigen blad of als schakelaar aan het blokeinde.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BLOCK_END_DECLINE_LINE, BLOCK_END_ROW_TITLE, LIGHT_DUE_ROW_TITLE, type BlockEndView } from '../../engine/blockEnd';
import { RESTART_DECLINE_LINE, RESTART_ROW_TITLE } from '../../engine/restartAfterBreak';
import { FIRST_STEP, stepPath, type WizardStep } from '../../engine/krachtblokWizard';
import { NO_CHANGE_LINE } from '../../engine/strengthBlockChange';
import { AskButtons } from '../krachtblok/AskButtons';
import { SheetRow, SheetRows } from '../SheetRows';
import { Sheet } from '../settings/Sheet';
import { TextButton } from '../TextButton';
import { Toggle } from '../ui';
import { KrachtblokEntry } from './KrachtblokEntry';
import { LevelProposalEntry } from './LevelProposalEntry';
import { RampProposalEntry } from './RampProposalEntry';
import { useBlockEnd, type BlockEnd } from './useBlockEnd';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const WARN = { color: 'var(--color-warning)' };

// De rij op Forge. Zonder voorstel niets.
export function BlockEndEntry({ blockEnd }: { blockEnd: BlockEnd }) {
  const [open, setOpen] = useState(false);
  const { view } = blockEnd;
  if (!view) return null;
  return (
    <>
      <SheetRows>
        <SheetRow
          title={view.kind === 'blokeinde' ? BLOCK_END_ROW_TITLE : view.kind === 'herstart' ? RESTART_ROW_TITLE : LIGHT_DUE_ROW_TITLE}
          sub={view.kind === 'blokeinde' ? view.nextLine : view.factLine}
          onClick={() => setOpen(true)}
          sheetFrom
        />
      </SheetRows>
      {open && <BlockEndProposal view={view} blockEnd={blockEnd} onClose={() => setOpen(false)} />}
    </>
  );
}

export function BlockEndProposal({ view, blockEnd, onClose }: { view: BlockEndView; blockEnd: BlockEnd; onClose: () => void }) {
  const navigate = useNavigate();
  const [light, setLight] = useState(view.lightDefault);
  const [note, setNote] = useState<string | undefined>(undefined);
  const { level, effect, busy } = blockEnd;
  const go = (step: WizardStep) => navigate(stepPath(step));
  const end = view.kind === 'blokeinde';
  const restart = view.kind === 'herstart';
  const rt = view.restartText;

  async function answer(yes: boolean, close: () => void) {
    if (busy) return;
    setNote(undefined);
    const out = yes ? await blockEnd.accept(light) : await blockEnd.decline();
    if (out.done) close();
    else setNote(out.note);
  }

  return (
    <Sheet eyebrow={view.eyebrow} title={view.title} {...(view.factLine ? { line: view.factLine } : {})} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-4">
          {view.milestoneLine && <p className="text-sm leading-snug" style={INK}>{view.milestoneLine}</p>}
          {view.nextLine && <p className="font-display text-xl leading-snug" style={INK}>{view.nextLine}</p>}
          {view.focusLine && (
            <div className="flex flex-col gap-1">
              <p className="text-sm leading-snug" style={INK}>{view.focusLine}</p>
              <div className="flex"><TextButton tone="ink" onClick={() => go('nadruk')}>Nadruk wisselen</TextButton></div>
            </div>
          )}
          {end && level && (
            <div className="flex flex-col gap-1">
              <p className="text-sm leading-snug" style={INK}>{level.text.title}.</p>
              {level.text.changes.map((c) => <p key={c} className="text-sm leading-snug" style={DIM}>{c}</p>)}
            </div>
          )}
          {view.lightOffered && end && (
            <div className="flex flex-col gap-1">
              {rt && <p className="text-sm leading-snug" style={INK}>{rt.fact}</p>}
              <div className="flex min-h-11 items-center justify-between gap-3">
                <span className="text-sm leading-snug" style={INK}>{view.lightToggle}</span>
                <Toggle checked={light} onChange={setLight} label={view.lightToggle} />
              </div>
              {light && <p className="text-sm leading-snug" style={DIM}>{view.lightLine}</p>}
              {light && rt?.example && <p className="text-sm leading-snug" style={DIM}>{rt.example}</p>}
              {light && rt && <p className="text-sm leading-snug" style={DIM}>{rt.weightLine}</p>}
              {light && view.runRestLine && <p className="text-sm leading-snug" style={DIM}>{view.runRestLine}</p>}
            </div>
          )}
          {restart && rt && (
            <div className="flex flex-col gap-1">
              <p className="text-sm leading-snug" style={INK}>{rt.planLine}</p>
              {rt.example && <p className="text-sm leading-snug" style={DIM}>{rt.example}</p>}
              <p className="text-sm leading-snug" style={DIM}>{rt.weightLine}</p>
              {rt.lines.map((l) => <p key={l} className="text-sm leading-snug" style={DIM}>{l}</p>)}
            </div>
          )}
          {!end && !restart && (
            <div className="flex flex-col gap-1">
              <p className="text-sm leading-snug" style={INK}>{view.lightLine}</p>
              {view.runRestLine && <p className="text-sm leading-snug" style={DIM}>{view.runRestLine}</p>}
            </div>
          )}
          {end && effect && (
            <div className="flex flex-col gap-1">
              {effect.headline && <p className="text-sm leading-snug" style={INK}>{effect.headline}</p>}
              <p className="text-sm leading-snug" style={DIM}>{effect.where === NO_CHANGE_LINE ? NO_CHANGE_LINE : effect.where}</p>
              {effect.firstWeek.map((l, i) => <p key={i} className="text-sm leading-snug" style={DIM}>{l}</p>)}
              {effect.warning && <p className="text-sm leading-snug" style={WARN}>{effect.warning}</p>}
            </div>
          )}
          {note && <p className="text-sm leading-snug" style={WARN} role="alert">{note}</p>}
          <AskButtons onNo={() => void answer(false, close)} onYes={() => void answer(true, close)} busy={busy} />
          {end && <p className="text-sm leading-snug" style={DIM}>{BLOCK_END_DECLINE_LINE}</p>}
          {restart && <p className="text-sm leading-snug" style={DIM}>{RESTART_DECLINE_LINE}</p>}
          {end && <div className="flex"><TextButton tone="ink" onClick={() => go(FIRST_STEP)}>Zelf samenstellen</TextButton></div>}
        </div>
      )}
    </Sheet>
  );
}

// De rijen van het blok op Forge: eerst het voorstel aan het blokeinde (als dat er is), dan het Krachtblok, dan het
// losse voorstel voor een hoger niveau. Staat het blokeinde open, dan gaat het niveau daar mee en blijft de losse rij weg.
// Opbouw starten of Vastzetten (I-430 stap 2) staat onder het Krachtblok, alleen zonder ander voorstel over het blok.
export function ForgeBlockRows() {
  const blockEnd = useBlockEnd();
  return (
    <>
      <BlockEndEntry blockEnd={blockEnd} />
      <KrachtblokEntry />
      {!blockEnd.view && <RampProposalEntry />}
      {blockEnd.view?.kind !== 'blokeinde' && <LevelProposalEntry />}
    </>
  );
}
