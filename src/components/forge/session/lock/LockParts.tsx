// The pieces of the lock screen of Forge: the large numbers of a set, the rest and the question after a set.

import { useEffect, useRef, type RefObject } from 'react';
import { lockFields, lockGoal, lockNumber, type LockSet } from '../../../../engine/forge/session/lockScreen';
import type { FieldName } from '../../../../engine/forge/session/forgeInput';
import { QUICK_RIR, quickRirLabel } from '../../../../engine/forge/session/forgeReckon';
import { formatClock } from '../../../../engine/forge/session/forgeWorkout/workoutRest';
import type { WorkoutRow } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import { forgeLockText } from '../../../../text/forgeLock';
import { animateEl } from '../../../../utils/motion';
import { Icon } from '../../../core/icons';
import { ExerciseArtThumb } from '../../exercises/ExerciseArtButton';
import { clock, type Rest } from '../forgeWorkoutHelpers';
import { useSecondsLeft, useSecondsSince } from '../useNow';
import { LockWheel, type Unsaid } from './LockWheel';
import { noMotion } from './noMotion';

const EDGE = { borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' };

export function LockTiles({ set, around, onSet, onStep, onType, typing, unsaid }: {
  set: LockSet;
  /** The numbers less and more reach from a number. */
  around: (field: FieldName, value: number) => number[];
  onSet: (field: FieldName, value: number) => void;
  /** For a field that is still empty. */
  onStep: (field: FieldName, direction: 1 | -1) => void;
  onType: (field: FieldName) => void;
  /** The field the number pad is open for. */
  typing: FieldName | undefined;
  unsaid: RefObject<Unsaid>;
}) {
  const goal = lockGoal(set);
  return (
    <>
      <div className="mt-3.5 flex gap-3">
        {lockFields(set).map(({ field, what, value, fixed }) => (
          <div key={`${set.row.id}:${field}`} role="group" aria-label={what} className="min-w-0 flex-1 rounded-[20px] border px-2 pb-2.5 pt-3 text-center" style={{ background: 'var(--color-card)', borderColor: typing === field ? 'var(--color-ink)' : 'var(--color-card-border)' }}>
            {fixed ? <p className="text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{what}</p> : (
              <button type="button" data-dock-keep="" aria-label={forgeLockText.type(what)} onClick={() => onType(field)} className="relative z-[1] -mb-3.5 -mt-3 flex h-11 w-full items-start justify-center gap-1.5 pt-3 text-[13px] leading-snug active:opacity-70" style={{ color: 'var(--color-ink-dim)' }}>
                {what}<Icon name="potlood" size={14} />
              </button>
            )}
            {fixed && value !== undefined ? (
              <p className="lock-tall flex items-center justify-center font-semibold leading-none tabular-nums">{lockNumber(value)}</p>
            ) : (
              <LockWheel what={what} value={value} around={(v) => around(field, v)} show={lockNumber} onSet={(v) => onSet(field, v)} onStep={(direction) => onStep(field, direction)} onType={() => onType(field)} typing={typing === field} unsaid={unsaid} />
            )}
          </div>
        ))}
      </div>
      <p className="mt-2.5 text-center text-sm" style={{ color: 'var(--color-ink-dim)' }}>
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

export function RestClock({ endsAt }: { endsAt: number }) {
  return <>{formatClock(useSecondsLeft(endsAt))}</>;
}

/** After your rest the clock counts on, in the place of the drawing, which stands in the row above too. */
export function OverTime({ endsAt }: { endsAt: number }) {
  return (
    <span role="timer" aria-live="off" aria-label={forgeLockText.restOver} className="flex h-[60px] min-w-[84px] shrink-0 flex-col items-center justify-center rounded-2xl border px-1.5" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-status)' }}>
      <span className="text-[24px] font-semibold leading-none tabular-nums tracking-tight" style={{ color: 'var(--color-status)' }}>+{formatClock(useSecondsSince(endsAt))}</span>
      <span className="mt-1 text-[12px] leading-none" style={{ color: 'var(--color-ink-dim)' }}>{forgeLockText.overTime}</span>
    </span>
  );
}

/** Ice blue, because a rest is a state and not something to tap. The width in em grows with large letters of the phone. */
export function RestRing({ rest }: { rest: Rest }) {
  const { endsAt } = rest;
  const total = Math.max(1, rest.total) * 1000;
  const left = useSecondsLeft(endsAt);
  const ring = useRef<SVGCircleElement>(null);
  const moving = useRef<Animation | undefined>(undefined);
  // One single movement to the end time, without ticks.
  useEffect(() => {
    const a = noMotion() ? undefined : animateEl(ring.current, [{ strokeDashoffset: 0 }, { strokeDashoffset: ROUND }], { duration: total, easing: 'linear', fill: 'both' });
    moving.current = a;
    return () => a?.cancel();
  }, [total]);
  // The movement stands still while the phone sleeps, so each second it is put right when it is off.
  useEffect(() => {
    const a = moving.current;
    const gone = total - (endsAt - clock());
    if (a && Math.abs(Number(a.currentTime ?? 0) - gone) > 250) a.currentTime = Math.max(0, gone);
  }, [left, endsAt, total]);
  return (
    <div role="timer" aria-live="off" className="relative mx-auto mt-3 aspect-square text-sm" style={{ width: 'max(clamp(128px, 20.5vh, 168px), 9.2em)' }}>
      <svg viewBox="0 0 168 168" className="h-full w-full -rotate-90" aria-hidden="true" fill="none" strokeWidth={11} strokeLinecap="round">
        <circle cx={84} cy={84} r={RADIUS} stroke="var(--color-track)" />
        <circle ref={ring} cx={84} cy={84} r={RADIUS} stroke="var(--color-status)" strokeDasharray={ROUND} strokeDashoffset={ROUND * (1 - Math.min(1, (left * 1000) / total))} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[46px] font-semibold leading-none tabular-nums tracking-tight">{formatClock(left)}</span>
        <span className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{forgeLockText.restOf(formatClock(rest.total))}</span>
      </div>
    </div>
  );
}

export function RestButtons({ small, onAdd, onSkip }: { small: boolean; onAdd: (seconds: number) => void; onSkip: () => void }) {
  const look = `rounded-2xl border font-semibold tabular-nums active:opacity-70 ${small ? 'min-h-[44px] min-w-[44px] whitespace-nowrap px-1.5 text-[14px]' : 'min-h-[48px] text-base'}`;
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
