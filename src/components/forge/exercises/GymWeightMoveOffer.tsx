import type { MachineMove } from '../../../engine/forge/exercises/gymWeightMove';
import { gymWeightsText as text } from '../../../text/gymWeights';
import { joinNL } from '../../../utils/joinNL';
import { formatNumberNL } from '../../../utils/number';
import { TextButton } from '../../core/TextButton';
import { Card, SecondaryButton } from '../../core/ui';
import type { GymWeightMoveView } from './useGymWeightMove';

const kgList = (kg: number[]): string => joinNL(kg.map((w) => formatNumberNL(w, 2)));
const movedKg = (m: MachineMove): number[] => [...new Set([...m.remove.flatMap((r) => r.kg), ...m.add])].sort((a, b) => a - b);

export function GymWeightMoveOffer({ move: { move, step, busy, failed, nameOf, accept, leave, takeBack }, className = '' }: { move: GymWeightMoveView; className?: string }) {
  const to = nameOf(move.toId);
  const leaving = [...new Set(move.machines.flatMap((m) => m.remove.map((r) => r.profileId)))];
  const staying = [...new Set(move.machines.flatMap((m) => m.stays.map((s) => s.profileId)))];
  const from = joinNL((leaving.length > 0 ? leaving : staying).map(nameOf));
  const ink = { color: 'var(--color-ink)' };
  const dim = { color: 'var(--color-ink-dim)' };
  return (
    <Card className={`mx-row-in flex flex-col gap-2 ${className}`} role="group" aria-label={text.title} data-testid="standen-verhuizen">
      {step === 'undone' && <p role="status" className="text-sm leading-snug" style={ink}>{text.undone}</p>}
      {step === 'moved' && (
        <div>
          <p role="status" className="text-sm leading-snug" style={ink}>{text.moved(to)}</p>
          <TextButton tone="dim" disabled={busy} onClick={takeBack}>{text.undo}</TextButton>
        </div>
      )}
      {step === 'open' && (
        <>
          <p className="text-base font-medium leading-snug" style={ink}>{text.question(to)}</p>
          <ul className="flex flex-col gap-1">
            {move.machines.map((m) => (
              <li key={m.exerciseId} className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm leading-snug" style={ink}>
                <span className="min-w-0 flex-1">{m.name}</span>
                <span className="shrink-0 font-medium tabular-nums">{text.kg(kgList(movedKg(m)))}</span>
                {(leaving.length > 0 || staying.length > 1) && m.stays.map((s) => <span key={s.profileId} className="basis-full text-xs leading-snug" style={dim}>{text.stays(kgList(s.kg), nameOf(s.profileId))}</span>)}
              </li>
            ))}
          </ul>
          <p className="text-xs leading-snug" style={dim}>{leaving.length > 0 ? text.effect(from, staying.some((id) => leaving.includes(id))) : staying.length > 1 ? text.effectAddOnlyPerGym : text.effectAddOnly(from)}</p>
          <div className="flex gap-3">
            <SecondaryButton disabled={busy} onClick={leave}>{text.decline}</SecondaryButton>
            <SecondaryButton disabled={busy} onClick={accept} className="bg-action-soft">{text.agree}</SecondaryButton>
          </div>
        </>
      )}
      {failed && <p role="alert" className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>{step === 'moved' ? text.undoFailed : text.failed}</p>}
    </Card>
  );
}
