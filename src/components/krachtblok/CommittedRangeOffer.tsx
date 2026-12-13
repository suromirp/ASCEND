// ASCEND: in het blad Krachtblok, zichtbaar zolang deze en volgende week anders zijn dan je blok. Een nieuw blok geldt
// vanaf over twee weken (bevestigde weken veranderen nooit stil); hier pas je die twee weken ook aan, met Akkoord.
// Rekent niets zelf: engine/strengthScheduling.ts stelt voor, state/strengthAndReplan.ts past toe.
import { useState } from 'react';
import { changeLines } from '../../engine/strengthBlockChange';
import { activeStrengthStrategy } from '../../engine/strengthProgram';
import { useAppData } from '../../state/AppDataContext';
import { withTimeout } from '../../utils/withTimeout';
import { SecondaryButton } from '../ui';
import { SAVE_TIMEOUT_MS, saveFailed } from '../forge/krachtblokSave';
import { AskButtons } from './AskButtons';
import { useCommittedRange } from './useCommittedRange';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const WARN = { color: 'var(--color-warning)' };
const MAX_LINES = 8;

type Phase = 'idle' | 'ask' | 'busy' | 'applied';

export function CommittedRangeOffer() {
  const { strengthProgramStrategies, applyStrengthPlacementToCommittedRange } = useAppData();
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const { committed, nothing, noDay, plannedSessions, templates } = useCommittedRange(strategy);
  const [phase, setPhase] = useState<Phase>('idle');
  const [note, setNote] = useState<string | null>(null);

  async function apply() {
    if (!strategy) return;
    setPhase('busy');
    setNote(null);
    try {
      const done = await withTimeout(applyStrengthPlacementToCommittedRange(strategy), SAVE_TIMEOUT_MS);
      if (done) setPhase('applied');
      else { setNote('Er was niets meer te veranderen.'); setPhase('idle'); }
    } catch (err) {
      setNote(saveFailed(err));
      setPhase('ask');
    }
  }

  if (phase === 'applied') return <p className="text-sm leading-snug" style={INK} role="status">Je nieuwe blok geldt nu vanaf deze week.</p>;
  if (!strategy || (nothing && !note && !noDay)) return null;

  return (
    <div className="flex flex-col gap-2">
      {!nothing && <p className="text-sm leading-snug" style={INK}>Deze en volgende week wijken af van je blok. Je blok geldt vanaf over twee weken.</p>}
      {noDay && <p className="text-sm leading-snug" style={WARN}>{noDay}</p>}
      {(phase === 'ask' || phase === 'busy') && committed && (
        <div className="flex flex-col gap-1 text-sm leading-snug" style={DIM}>
          <p>Eerst een voorstel, pas na Akkoord verandert er iets. Wat je al deed blijft staan.</p>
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
