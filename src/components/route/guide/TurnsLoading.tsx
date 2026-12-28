import type { TurnStep } from '../../../state/routeTurns';
import { guideText } from '../../../text/guide';
import { useMotionMode } from '../../core/motion';
import { useTimedBar } from '../useTimedBar';
import { CueSign } from './CueSign';

// How far the button is filled when a step begins, and at a standstill.
const FLOOR: Record<TurnStep, number> = { turns: 0.08, again: 0.3, roundabouts: 0.6 };
// The usual wait is a few seconds: the filling slows down towards this and never seems finished.
const USUAL_MS = 12_000;

/** On the place of Start while the turns are fetched: the button fills up, and says what it is doing. */
export function TurnsLoading({ step }: { step: TurnStep }) {
  const timed = useMotionMode() === 'full';
  const bar = useTimedBar(timed, USUAL_MS, FLOOR[step]);
  return (
    <div role="status" className="relative flex min-h-[52px] items-center justify-center gap-2.5 overflow-hidden rounded-xl border px-4 py-3 text-base font-semibold" style={{ borderColor: 'var(--color-status)', background: 'var(--color-card)', color: 'var(--color-ink)' }}>
      <div ref={bar} aria-hidden="true" className="absolute inset-y-0 left-0" style={{ width: timed ? '0%' : `${FLOOR[step] * 100}%`, background: 'color-mix(in srgb, var(--color-status) 32%, transparent)' }} />
      <span className="relative"><CueSign sign="right" size={22} /></span>
      <span className="relative">{guideText.loading[step]}</span>
    </div>
  );
}
