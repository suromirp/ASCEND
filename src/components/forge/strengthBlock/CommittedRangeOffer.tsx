// Shown in the sheet Krachtblok while this week and the next differ from your block. A new block holds from two weeks
// ahead, because confirmed weeks never change in silence; here you adjust those two weeks too, with Akkoord.
import { useState } from 'react';
import { changeLines } from '../../../engine/forge/program/strengthBlockChange';
import { activeStrengthStrategy } from '../../../engine/forge/program/strengthProgram';
import { useAppData } from '../../../state/AppDataContext';
import { withTimeout } from '../../../utils/withTimeout';
import { strengthBlockText } from '../../../text/strengthBlock';
import { SecondaryButton } from '../../core/ui';
import { SAVE_TIMEOUT_MS, saveFailed } from '../program/strengthBlockSave';
import { AskButtons } from './AskButtons';
import { useCommittedRange } from './useCommittedRange';
import { PROPOSAL_LINE } from '../../../data/proposalLine';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const WARN = { color: 'var(--color-warning)' };
const MAX_LINES = 8;

type Phase = 'idle' | 'ask' | 'busy';

export function CommittedRangeOffer() {
  const { strengthProgramStrategies, applyStrengthPlacementToCommittedRange } = useAppData();
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const { weeks, committed, nothing, noDay, startsNow, plannedSessions, templates } = useCommittedRange(strategy);
  const [phase, setPhase] = useState<Phase>('idle');
  // The trainings of the block that was put in. After Ongedaan maken the block or the weeks differ, and the line goes.
  const trainings = strategy && [strategy.sessionsPerWeek, ...strategy.sessionTemplateIds].join(' ');
  const [applied, setApplied] = useState<string>();
  const [note, setNote] = useState<string | null>(null);

  async function apply() {
    if (!strategy) return;
    setPhase('busy');
    setNote(null);
    try {
      const done = await withTimeout(applyStrengthPlacementToCommittedRange(strategy, true), SAVE_TIMEOUT_MS);
      if (done) setApplied(trainings);
      else setNote('Er was niets meer te veranderen.');
      setPhase('idle');
    } catch (err) {
      setNote(saveFailed(err));
      setPhase('ask');
    }
  }

  if (nothing && applied !== undefined && applied === trainings) {
    return (
      <div className="flex flex-col gap-2 text-sm leading-snug" role="status">
        <p style={INK}>{strengthBlockText.startNow.holds[weeks]}</p>
        {noDay && <p style={WARN}>{noDay}</p>}
      </div>
    );
  }
  if (!strategy || (nothing && !note && !noDay)) return null;

  return (
    <div className="flex flex-col gap-2">
      {!nothing && <p className="text-sm leading-snug" style={INK}>{strengthBlockText.startNow.differs[weeks]}</p>}
      {noDay && <p className="text-sm leading-snug" style={WARN}>{noDay}</p>}
      {(phase === 'ask' || phase === 'busy') && committed && (
        <div className="flex flex-col gap-1 text-sm leading-snug" style={DIM}>
          <p>{`${PROPOSAL_LINE} Wat je al deed blijft staan.`}</p>
          {startsNow && <p style={INK}>{startsNow}</p>}
          {changeLines(committed.changes, plannedSessions, templates).slice(0, MAX_LINES).map((l, i) => <p key={i}>{l}</p>)}
          {committed.changes.length > MAX_LINES && <p>{`En nog ${committed.changes.length - MAX_LINES}.`}</p>}
        </div>
      )}
      {note && <p className="text-sm leading-snug" style={WARN} role="status">{note}</p>}
      {phase === 'ask' || phase === 'busy'
        ? <AskButtons onNo={() => setPhase('idle')} onYes={() => void apply()} busy={phase === 'busy'} />
        : !nothing && <div className="flex"><SecondaryButton onClick={() => setPhase('ask')}>Nu al laten ingaan</SecondaryButton></div>}
    </div>
  );
}
