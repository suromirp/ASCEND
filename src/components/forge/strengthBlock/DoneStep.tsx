// Klaar. When this week and the next differ from the new block, a proposal with Akkoord adjusts those too, because
// confirmed weeks never change in silence.
import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { changeLines } from '../../../engine/forge/program/strengthBlockChange';
import { NO_BLOCK_LINE } from '../../../engine/forge/program/strengthTraining';
import { formatDateNL } from '../../../utils/dates';
import { useAppData } from '../../../state/AppDataContext';
import { layerOpened } from '../../../utils/openLayers';
import { strengthBlockText } from '../../../text/strengthBlock';
import { withTimeout } from '../../../utils/withTimeout';
import { HeroCard } from '../../core/stage/HeroCard';
import { Stage } from '../../core/stage/Stage';
import { StageBar } from '../../core/stage/StageBar';
import { ListTile, NoteTile } from '../../core/stage/tiles';
import { SAVE_TIMEOUT_MS, saveFailed } from '../program/strengthBlockSave';
import { useCommittedRange } from './useCommittedRange';
import type { Wizard } from './useWizard';
import { leaveScreen } from './leaveScreen';
import { PROPOSAL_LINE } from '../../../data/proposalLine';

const INK = { color: 'var(--color-ink)' };
const MAX_LINES = 8;

type Phase = 'idle' | 'ask' | 'busy' | 'applied' | 'none';

/** The question before Akkoord: when the block starts, every change, and what does not fit. */
export function AskTiles({ startsNow, noDay, lines }: { startsNow?: string; noDay?: string; lines: readonly string[] }) {
  return (
    <>
      {startsNow && <NoteTile>{startsNow}</NoteTile>}
      {lines.length > 0 && (
        <ListTile>
          {lines.slice(0, MAX_LINES).map((l, i) => <p key={i} className="border-t py-3 pr-4 text-sm first:border-t-0" style={{ ...INK, borderColor: 'var(--color-card-border)' }}>{l}</p>)}
          {lines.length > MAX_LINES && <p className="py-3 pr-4 text-sm" style={INK}>{strengthBlockText.screen.more(lines.length - MAX_LINES)}</p>}
        </ListTile>
      )}
      {noDay && <NoteTile warn>{noDay}</NoteTile>}
    </>
  );
}

export function DoneStep({ w }: { w: Wizard }) {
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as { newBlock?: boolean; weeksChanged?: number; merged?: boolean; stamp?: string };
  const { applyStrengthPlacementToCommittedRange, reportStorageError } = useAppData();
  // The page after Akkoord follows on the screen before it, so the notice with Ongedaan maken stands above it.
  useEffect(() => layerOpened(true), []);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const strategy = w.strategy;
  const [phase, setPhase] = useState<Phase>('idle');
  const [note, setNote] = useState<string | null>(null);
  const { weeks, committed, nothing, blocked, noDay, startsNow, plannedSessions, templates } = useCommittedRange(strategy);
  const text = strengthBlockText.screen;

  async function apply() {
    if (!strategy) return;
    setPhase('busy');
    setNote(null);
    try {
      const done = await withTimeout(applyStrengthPlacementToCommittedRange(strategy, true), SAVE_TIMEOUT_MS);
      setPhase(done ? 'applied' : 'none');
    } catch (err) {
      if (!alive.current) reportStorageError(Object.assign(new Error(saveFailed(err)), { name: 'ShownSaveNote' }));
      setNote(saveFailed(err));
      setPhase('ask');
    }
  }

  // Taken back from the notice: the page then speaks about the block that is there now.
  // A later Akkoord is newer than this one, so it does not count.
  const undone = state.stamp !== undefined && !(strategy && strategy.updatedAt >= state.stamp);
  const asking = phase === 'ask' || phase === 'busy';

  const what = state.weeksChanged !== undefined
    ? state.weeksChanged === 0 ? text.planFine : text.planUpdated(state.weeksChanged)
    : text.planSameNow;
  const result = undone ? strengthBlockText.notice.undone
    : phase === 'applied' ? (blocked ? text.appliedSome : strengthBlockText.startNow.adjusted[weeks])
      : phase === 'none' ? (blocked ? text.stillNot : text.noNeed)
        : what;

  return (
    <Stage
      eyebrow={text.eyebrow}
      title={undone ? strengthBlockText.notice.undoneTitle : text.done}
      closing={false}
      onClose={() => leaveScreen(navigate)}
      busy={phase === 'busy'}
      hero={<HeroCard
        label={state.newBlock && !undone ? text.newLabel : text.current}
        value={{ sentence: !strategy ? NO_BLOCK_LINE : strategy.plannedEndDate ? text.until(formatDateNL(strategy.plannedEndDate)) : text.noEnd }}
        {...(strategy ? { caption: w.view.factLine ?? NO_BLOCK_LINE } : {})}
      />}
      screen={asking ? 'ask' : 'done'}
      bar={(
        <StageBar
          {...(asking ? { line: `${PROPOSAL_LINE} ${text.didDone}` } : {})}
          {...(asking && note ? { alert: note } : {})}
          main={asking
            ? { label: phase === 'busy' ? text.saving : text.agree, onClick: () => void apply(), disabled: phase === 'busy' }
            : { label: text.toForge, onClick: () => void navigate('/forge', { replace: true }) }}
          other={asking
            ? { label: text.no, onClick: () => setPhase('idle'), disabled: phase === 'busy' }
            : { label: text.toWeek, onClick: () => void navigate('/week', { replace: true }) }}
        />
      )}
    >
      {asking ? (
        <AskTiles startsNow={startsNow} noDay={noDay} lines={committed ? changeLines(committed.changes, plannedSessions, templates) : []} />
      ) : (
        <>
          {state.merged && !undone && <NoteTile>{text.merged}</NoteTile>}
          <NoteTile>{result}</NoteTile>
          {blocked && committed && !undone && <NoteTile warn>{committed.consequences}</NoteTile>}
          {noDay && !blocked && !undone && <NoteTile warn>{noDay}</NoteTile>}
          {phase === 'idle' && !nothing && !undone && (
            <ListTile>
              <button type="button" onClick={() => setPhase('ask')} className="flex min-h-14 w-full items-center py-3 pr-4 text-left text-base font-medium" style={{ color: 'var(--color-action)' }}>{text.applyNow}</button>
            </ListTile>
          )}
        </>
      )}
    </Stage>
  );
}
