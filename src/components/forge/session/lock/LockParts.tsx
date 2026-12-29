// The pieces of the lock screen of Forge: the large numbers of a set, the rest and the question after a set.

import { lockFields, lockGoal, type LockSet } from '../../../../engine/forge/session/lockScreen';
import type { FieldName } from '../../../../engine/forge/session/forgeInput';
import { QUICK_RIR, quickRirLabel } from '../../../../engine/forge/session/forgeReckon';
import { formatClock } from '../../../../engine/forge/session/forgeWorkout/workoutRest';
import type { WorkoutRow } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import { forgeLockText } from '../../../../text/forgeLock';
import { Icon } from '../../../core/icons';
import { ExerciseArtThumb } from '../../exercises/ExerciseArtButton';

const EDGE = { borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' };

export function LockTiles({ set, onStep }: { set: LockSet; onStep: (field: FieldName, direction: 1 | -1) => void }) {
  const goal = lockGoal(set);
  return (
    <>
      <div className="mt-3.5 flex gap-3">
        {lockFields(set).map(({ field, what, value, fixed }) => (
          <div key={field} role="group" aria-label={what} className="min-w-0 flex-1 rounded-[20px] border px-2 pb-2.5 pt-3 text-center" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
            <p className="text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{what}</p>
            <p aria-live="polite" className={`flex h-[58px] items-center justify-center font-semibold leading-none tabular-nums tracking-tight ${value === undefined ? 'text-lg' : value.length > 4 ? 'text-[40px]' : 'text-[50px]'}`} style={value === undefined ? { color: 'var(--color-ink-dim)' } : undefined}>{value ?? forgeLockText.empty}</p>
            {!fixed && (
              <div className="mt-1 flex justify-between px-1.5">
                {([[-1, 'min', forgeLockText.less], [1, 'plus', forgeLockText.more]] as const).map(([direction, icon, label]) => (
                  <button key={icon} type="button" onClick={() => onStep(field, direction)} aria-label={label(what)} className="flex h-12 w-12 items-center justify-center rounded-full border active:opacity-70" style={EDGE}>
                    <Icon name={icon} size={22} />
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="mt-3 text-center text-sm" style={{ color: 'var(--color-ink-dim)' }}>
        {forgeLockText.goal} <b className="font-semibold" style={{ color: 'var(--color-ink)' }}>{goal.aim}</b>
        {goal.left && <> {forgeLockText.withLeft} <b className="font-semibold" style={{ color: 'var(--color-ink)' }}>{goal.left}</b></>}
      </p>
    </>
  );
}

export function ArtBox({ exerciseId, size }: { exerciseId: string; size: number }) {
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden ${size > 50 ? 'rounded-2xl' : 'rounded-xl'} border empty:hidden`} style={{ width: size, height: size, background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}>
      <ExerciseArtThumb exerciseId={exerciseId} size={size - 4} />
    </span>
  );
}

const RADIUS = 78;
const ROUND = 2 * Math.PI * RADIUS;

/** Ice blue, because a rest is a state and not something to tap. The width in em grows with large letters of the phone. */
export function RestRing({ left, share, total }: { left: number; share: number; total: number }) {
  return (
    <div role="timer" aria-live="off" className="relative mx-auto mt-3 aspect-square text-sm" style={{ width: 'max(clamp(128px, 20.5vh, 168px), 9.2em)' }}>
      <svg viewBox="0 0 168 168" className="h-full w-full -rotate-90" aria-hidden="true" fill="none" strokeWidth={11} strokeLinecap="round">
        <circle cx={84} cy={84} r={RADIUS} stroke="var(--color-track)" />
        <circle cx={84} cy={84} r={RADIUS} stroke="var(--color-status)" strokeDasharray={ROUND} strokeDashoffset={ROUND * (1 - Math.max(0, Math.min(1, share)))} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[46px] font-semibold leading-none tabular-nums tracking-tight">{formatClock(left)}</span>
        <span className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{forgeLockText.restOf(formatClock(total))}</span>
      </div>
    </div>
  );
}

export function RestButtons({ small, onAdd, onSkip }: { small: boolean; onAdd: (seconds: number) => void; onSkip: () => void }) {
  const look = `rounded-2xl border font-semibold tabular-nums active:opacity-70 ${small ? 'min-h-[44px] min-w-[44px] whitespace-nowrap px-1.5 text-sm' : 'min-h-[48px] text-base'}`;
  return (
    <div className={small ? 'flex gap-1.5' : 'mt-3 grid grid-cols-[1fr_1fr_1.6fr] gap-2.5'}>
      <button type="button" onClick={() => onAdd(-15)} aria-label={forgeLockText.shorter} className={look} style={EDGE}>−15</button>
      <button type="button" onClick={() => onAdd(30)} aria-label={forgeLockText.longer} className={look} style={EDGE}>+30</button>
      <button type="button" onClick={onSkip} className={look} style={EDGE}>{forgeLockText.skip}</button>
    </div>
  );
}

/**
 * The plan is filled in by itself, so you never have to answer. What Forge filled in has an outline; what you chose
 * yourself is solid.
 */
export function LeftAsk({ row, onPick }: { row: WorkoutRow; onPick: (left: number) => void }) {
  const at = row.rir === undefined ? undefined : Math.min(5, row.rir);
  const how = row.rirAssumed ? 'plan' : 'yours';
  return (
    <div role="group" aria-label={forgeLockText.ask} className="mt-3.5">
      <p className="text-[15px] font-semibold leading-snug">{forgeLockText.ask}</p>
      <div className="mt-1.5 flex gap-1.5">
        {QUICK_RIR.map((n) => {
          const on = n === at ? how : undefined;
          return (
            <button key={n} type="button" onClick={() => onPick(n)} aria-pressed={on !== undefined} aria-label={forgeLockText.chip(quickRirLabel(n), on)} data-how={on} className="min-h-[46px] min-w-[44px] flex-1 rounded-[14px] border text-[17px] font-semibold tabular-nums"
              style={on === 'yours' ? { background: 'var(--color-ink)', borderColor: 'var(--color-ink)', color: 'var(--color-bg)' } : on === 'plan' ? { background: 'var(--color-raised)', borderColor: 'var(--color-ink)', color: 'var(--color-ink)' } : EDGE}>
              {quickRirLabel(n)}
            </button>
          );
        })}
      </div>
      {at !== undefined && <p className="mt-1 text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{how === 'plan' ? forgeLockText.askAssumed : forgeLockText.askYours}</p>}
    </div>
  );
}
