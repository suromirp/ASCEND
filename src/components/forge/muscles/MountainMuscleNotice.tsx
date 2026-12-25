// The one quiet notice about muscles for the mountain or a second leg moment, with a proposal to add one exercise. Nothing changes before
// Akkoord; "Liever niet" leaves the muscle alone for eight weeks.

import { useMountainMuscleProposal } from './useMountainMuscleProposal';
import { Eyebrow, SecondaryButton } from '../../core/ui';

/** In Forge (`onlyFor`) only in the training that would get the exercise. */
export function MountainMuscleNotice({ onlyFor, className = 'mt-5' }: { onlyFor?: string; className?: string }) {
  const { proposal, text, state, accept, decline } = useMountainMuscleProposal({ onlyFor });
  if (!proposal || !text) return null;

  return (
    <div className={className} role="group" aria-label={text.heading}>
      <Eyebrow>{text.heading}</Eyebrow>
      <div className="mt-2 flex flex-col gap-1.5">
        <p className="text-sm font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{text.name}</p>
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.where}</p>
        {text.forgeName && state !== 'done' && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.forgeName}</p>}
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{text.how}</p>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{text.why}</p>
        {text.unknown && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.unknown}</p>}
        {state === 'done' ? (
          <p role="status" className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{text.done}</p>
        ) : (
          <>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{text.after}</p>
            {state === 'failed' && <p role="status" className="text-xs" style={{ color: 'var(--color-warning)' }}>Opslaan lukte niet op tijd. Probeer het nog eens; hij komt er hoogstens één keer in.</p>}
            <div className="mt-1 flex gap-3">
              <SecondaryButton disabled={state === 'busy'} onClick={decline}>Liever niet</SecondaryButton>
              <SecondaryButton disabled={state === 'busy'} onClick={() => void accept()}>Akkoord</SecondaryButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
