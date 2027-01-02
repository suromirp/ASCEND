// The screen above the lock: your set with large numbers, then your rest with "Hoeveel had je over?", and at the
// bottom the edge of your whole training. Without the code of the phone you can do your sets; everything else asks.

import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type MouseEvent, type SetStateAction, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import { changesExercise, exerciseShares, justDone, lockSet, openRowOf, setTitle, shownNumber, type LockSet } from '../../../../engine/forge/session/lockScreen';
import type { FieldName, FieldRef, RowRef } from '../../../../engine/forge/session/forgeInput';
import type { Pause } from '../../../../engine/forge/session/forgeSession';
import type { GymProfile } from '../../../../engine/forge/program/strengthSettings/gymProfile';
import { progress, type WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import { partnerOf } from '../../../../engine/forge/session/superset';
import { forgeLockText } from '../../../../text/forgeLock';
import { haptics } from '../../../../utils/haptics';
import { useBackToClose } from '../../../../utils/useBackToClose';
import { Icon } from '../../../core/icons';
import { Portal } from '../../../core/Portal';
import { PrimaryButton } from '../../../core/ui';
import { ForgeStrip } from '../ForgeStrip';
import { ElapsedClock } from '../ForgeTimers';
import { moreRest, type Rest } from '../forgeWorkoutHelpers';
import { useStillToCome } from '../useNow';
import { ArtBox, LeftAsk, LockTiles, RestButtons, RestClock, RestRing, OverTime } from './LockParts';
import { LockTraining } from './LockTraining';
import type { Unsaid } from './LockWheel';
import { leftOnMachine } from '../../../../engine/forge/session/forgeWorkout/plateLoad';
import { NextSet } from './NextSet';
import { useSettled } from './useSettled';

const DOUBLE_TAP_MS = 600;

export interface ForgeLockScreenProps {
  title: string;
  workout: WorkoutExercise[];
  /** The gym you train in, for the plates on the bar. */
  profile: GymProfile;
  activeRef: RowRef | undefined;
  rest: Rest | undefined;
  setRest: Dispatch<SetStateAction<Rest | undefined>>;
  startedAt: number | null;
  pauses: Pause[];
  /** "Hoeveel had je over?" is on in the settings. */
  asks: boolean;
  /** The rest starts by itself after a set. */
  restAuto: boolean;
  onTick: (slot: string, rowId: string) => void;
  /** The numbers less and more reach from a number. */
  around: (at: LockSet, field: FieldName, value: number) => number[];
  onSet: (at: FieldRef, value: number) => void;
  onStep: (at: FieldRef, direction: 1 | -1, shown: number | undefined) => void;
  /** The number pad for a field, and the field it is open for. */
  onType: (at: FieldRef) => void;
  typing: FieldRef | null;
  onTyped: () => void;
  onLeft: (slot: string, rowId: string, left: number) => void;
  onChoose: (at: RowRef) => void;
  onFinish: () => void;
  /** Asks for the code of the phone; false when you do not give it. */
  unlock: () => Promise<boolean>;
  /** When your last rest ran out, as long as you have not gone on. */
  restOver: number | undefined;
  /** Shows the lock screen of the phone itself. */
  aside: () => void;
}

export function ForgeLockScreen({ title, workout, profile, activeRef, rest, setRest, startedAt, pauses, asks, restAuto, onTick, around, onSet, onStep, onType, typing, onTyped, onLeft, onChoose, onFinish, unlock, restOver, aside }: ForgeLockScreenProps) {
  const [open, setOpen] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const tickedAt = useRef(-Infinity);
  const unsaid = useRef<Unsaid>(new Map());
  // Back closes the sheet, and then gives way to the lock screen of the phone. The layer stays, because this screen is
  // back as soon as the phone locks again.
  useBackToClose(true, () => undefined, () => {
    if (open) setOpen(false);
    else aside();
    return false;
  });

  // A pad that was open in Forge belongs to a set that may not be on this screen, and the other way round.
  const typed = useRef(onTyped);
  useEffect(() => {
    typed.current = onTyped;
  });
  useEffect(() => {
    typed.current();
    return () => typed.current();
  }, []);

  // What stands behind this screen asks for the code, so a screen reader may not reach it either.
  useEffect(() => {
    const own = frame.current;
    const behind = [...document.body.children].filter((el) => el !== own && !el.hasAttribute('inert'));
    behind.forEach((el) => el.setAttribute('inert', ''));
    own?.focus();
    return () => behind.forEach((el) => el.removeAttribute('inert'));
  }, []);

  function choose(slot: string) {
    const at = openRowOf(workout, slot);
    if (!at) return;
    haptics.tap();
    setOpen(false);
    // The strip keeps the pad open in Forge, but here it would go on with the exercise you left.
    onTyped();
    onChoose(at);
  }

  const settled = useSettled(unsaid);
  // The training is another one once a wheel has said its number.
  const latest = useRef({ onTick, choose });
  useLayoutEffect(() => {
    latest.current = { onTick, choose };
  });

  // After a tick another button stands under your finger, so a double tap would do a second set or answer the
  // question. Undoing that asks for the code.
  const tick = (at: LockSet) => settled('tick', () => {
    tickedAt.current = performance.now();
    // A pad you opened while it waited would go on changing the set you did.
    onTyped();
    latest.current.onTick(at.ex.slot, at.row.id);
  });
  const stopDouble = (e: MouseEvent) => {
    if (performance.now() - tickedAt.current < DOUBLE_TAP_MS) e.stopPropagation();
  };

  // Plus and minus still roll to their number; a tap anywhere else says it first.
  const sayFirst = (e: SyntheticEvent) => flushSync(() => unsaid.current.forEach((w, wheel) => { if (!w.rolling() && !wheel.contains(e.target as Node)) w.say(); }));

  const { done, total } = progress(workout);
  const set = lockSet(workout, activeRef);
  const last = asks ? justDone(workout) : undefined;
  const resting = useStillToCome(rest?.endsAt) ? rest : undefined;
  // Without a rest the question still needs a place: with the rest clock off, in a superset, and after your last set.
  const askNow = last && (resting || !set || !restAuto || partnerOf(workout, last.ex)) ? last : undefined;
  const add = (seconds: number) => setRest((r) => r && moreRest(r, seconds));
  const buttons = <RestButtons small={open} onAdd={add} onSkip={() => setRest(undefined)} />;

  const ask = askNow && <LeftAsk row={askNow.row} onPick={(n) => onLeft(askNow.ex.slot, askNow.row.id, n)} />;
  return (
    <Portal>
      <div ref={frame} tabIndex={-1} role="dialog" aria-modal="true" aria-label={forgeLockText.screen} data-testid="forge-lock" onPointerDownCapture={sayFirst} onClickCapture={sayFirst} className="fixed inset-0 z-[95] select-none overflow-hidden outline-none" style={{ background: 'var(--color-bg)', color: 'var(--color-ink)' }}>
        <div className="mx-auto flex h-full max-w-md flex-col" style={{ paddingTop: 'calc(var(--edge-top) + 8px)' }}>
          <header className="px-5" data-lock-head>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
                <p className="truncate">{title}</p>
                <p className="tabular-nums"><ElapsedClock startedAt={startedAt} pauses={pauses} /> · <span className="whitespace-nowrap">{forgeLockText.count(done, total)}</span></p>
              </div>
              <button type="button" onClick={() => void unlock()} className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border px-3 text-[14px] font-semibold active:opacity-70" style={{ borderColor: 'var(--color-control-border)' }}>
                <Icon name="slot" size={18} />{forgeLockText.unlock}
              </button>
            </div>
            <div className="mt-2 flex gap-1" aria-hidden="true">
              {exerciseShares(workout).map((share, i) => (
                <span key={workout[i].slot} className="h-[5px] flex-1 overflow-hidden rounded-full" style={{ background: 'var(--color-track)' }}>
                  <span className="block h-full rounded-full" style={{ width: `${share * 100}%`, background: 'var(--color-progress)' }} />
                </span>
              ))}
            </div>
          </header>

          {open && resting ? (
            <div className="mx-5 mt-3 flex min-h-[68px] items-center justify-between gap-2 rounded-2xl border px-2.5" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}>
              <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{forgeLockText.rest}<span className="block text-2xl font-semibold leading-tight tabular-nums" style={{ color: 'var(--color-status)' }}><RestClock endsAt={resting.endsAt} /></span></p>
              {buttons}
            </div>
          ) : (
            <div className="mt-3 px-2">
              <ForgeStrip workout={workout} current={workout.findIndex((e) => e.slot === set?.ex.slot)} readOnly={false} onJump={(i) => settled('choose', () => latest.current.choose(workout[i].slot))} accent="var(--color-ink)" />
            </div>
          )}

          <main key={resting ? 'rest' : 'set'} className={`min-h-0 flex-1 overflow-y-auto px-5 ${resting ? 'flex flex-col [&>*]:shrink-0' : ''}`} inert={open} onClickCapture={stopDouble}>
            {resting ? (
              <>
                <RestRing rest={resting} />
                {!open && buttons}
                {ask}
                {set && <NextSet set={set} named={changesExercise(workout, set)} profile={profile} platesLeft={leftOnMachine(workout, set.ex, profile)} />}
              </>
            ) : set ? (
              <>
                <Hero set={set} title={set.ex.name} sub={setTitle(set)} over={restOver} />
                <LockTiles set={set} unsaid={unsaid} around={(field, value) => around(set, field, value)} onSet={(field, value) => onSet({ slot: set.ex.slot, rowId: set.row.id, field }, value)} onStep={(field, direction) => { haptics.tap(); onStep({ slot: set.ex.slot, rowId: set.row.id, field }, direction, shownNumber(set, field)); }} onType={(field) => onType({ slot: set.ex.slot, rowId: set.row.id, field })} typing={typing?.rowId === set.row.id && typing.slot === set.ex.slot ? typing.field : undefined} />
                <PrimaryButton className="sticky bottom-1.5 mt-2.5 min-h-[68px] rounded-3xl text-xl" onClick={() => tick(set)}>{forgeLockText.done}</PrimaryButton>
                {ask}
              </>
            ) : (
              <>
                <h2 className="mt-8 text-center font-display text-2xl">{forgeLockText.allDone}</h2>
                {ask}
                <button type="button" onClick={() => void unlock().then((good) => good && onFinish())} className="mt-6 flex min-h-[68px] w-full items-center justify-center gap-2 rounded-3xl border text-xl font-semibold" style={{ borderColor: 'var(--color-control-border)' }}>
                  <Icon name="slot" size={20} />{forgeLockText.finish}
                </button>
              </>
            )}
          </main>

          <LockTraining workout={workout} now={set} open={open} onOpen={setOpen} above={resting ? 88 : 72} onChoose={(slot) => settled('choose', () => latest.current.choose(slot))} onUnlock={() => void unlock()} />
        </div>
      </div>
    </Portal>
  );
}

function Hero({ set, title, sub, over }: { set: LockSet; title: string; sub: string; over?: number }) {
  return (
    <div className="mt-4 flex items-center gap-3.5">
      {over === undefined ? <ArtBox exerciseId={set.ex.exerciseId} size={60} /> : <OverTime endsAt={over} />}
      <div className="min-w-0">
        <h2 className="line-clamp-2 font-display text-[22px] leading-tight">{title}</h2>
        <p className="mt-0.5 text-[15px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{sub}</p>
      </div>
    </div>
  );
}
