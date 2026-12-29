// The number of a set on the lock screen, as a wheel you swipe, with less and more under it. The phone itself scrolls,
// and the training hears the number only once the wheel stands still, because each change reckons the whole training.

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { forgeLockText } from '../../../../text/forgeLock';
import { haptics } from '../../../../utils/haptics';
import { Icon } from '../../../core/icons';
import { noMotion } from './noMotion';

const STILL_MS = 140;
const TAPPED_MS = 350;
const HOLD_MS = 400;
const REPEAT_MS = 110;
// A finger that moves within this time and distance swipes, and does not tap plus or minus.
const SWIPE_MS = 120;
const SWIPE_PX = 10;
/** So near the end of the row, it starts again around the number. */
const NEAR_END = 20;

/** The wheels that still have to say their number; a tap anywhere else lets them say it first. */
interface Waiting {
  say: () => void;
  /** It still rolls from a swipe, so the number that passes by is not the one it will stop on. */
  rolling: () => boolean;
}
export type Unsaid = Map<Element, Waiting>;

export function LockWheel({ what, value, around, show, onSet, onStep, onType, typing, unsaid }: {
  what: string;
  /** Empty as long as nothing is known; less and more then give the first number. */
  value: number | undefined;
  /** The numbers on the wheel around a number. */
  around: (value: number) => number[];
  show: (value: number) => string;
  onSet: (value: number) => void;
  /** For an empty number. */
  onStep: (direction: 1 | -1) => void;
  /** A tap on the number: the number pad, for a number that is not on the wheel. */
  onType: () => void;
  /** The number pad is open for this number. */
  typing: boolean;
  unsaid: RefObject<Unsaid>;
}) {
  const [list, setList] = useState(() => (value === undefined ? [] : around(value)));
  const place = value === undefined ? -1 : list.indexOf(value);
  const low = place < NEAR_END;
  const high = place > list.length - 1 - NEAR_END;
  if (value !== undefined && (low || high)) {
    const fresh = around(value);
    if (place < 0 || (low && fresh[0] !== list[0]) || (high && fresh.at(-1) !== list.at(-1))) setList(fresh);
  }
  const tile = useRef<HTMLDivElement>(null);
  const wheel = useRef<HTMLDivElement>(null);
  // Where the wheel stands, and where it is rolling to by itself; a finger on the wheel ends that.
  const at = useRef(place);
  const goal = useRef<number | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const swiped = useRef(false);
  const placed = useRef<number[] | undefined>(undefined);

  const rowPx = () => wheel.current?.firstElementChild?.getBoundingClientRect().height || 1;
  const say = () => {
    if (timer.current === undefined) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    swiped.current = false;
    const next = list[goal.current ?? at.current];
    if (next !== undefined && next !== value) onSet(next);
  };
  const sayRef = useRef(say);
  useEffect(() => {
    sayRef.current = say;
  });
  const sayAfter = (ms: number) => {
    window.clearTimeout(timer.current);
    // At once, because a set that waits for the wheel is ticked right after it (`useSettled.ts`).
    timer.current = window.setTimeout(() => flushSync(() => sayRef.current()), ms);
  };
  const rollTo = (index: number, smooth: boolean) => {
    const rolls = smooth && !noMotion();
    // A jump is there at once, so a finger that is still on the wheel goes on from there.
    goal.current = rolls ? index : undefined;
    if (!rolls) at.current = index;
    wheel.current?.scrollTo({ top: index * rowPx(), behavior: rolls ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    const el = tile.current;
    const waiting = unsaid.current;
    if (!el) return;
    waiting.set(el, { say: () => sayRef.current(), rolling: () => swiped.current });
    return () => {
      waiting.delete(el);
      sayRef.current();
    };
  }, [unsaid]);

  // The number changed elsewhere, such as the reps after another weight.
  useLayoutEffect(() => {
    if (value === undefined) {
      // The row is gone, and a next one starts at its top.
      placed.current = undefined;
      return;
    }
    if (typing) {
      // The pad says the number now, so what the wheel still had to say is old.
      window.clearTimeout(timer.current);
      timer.current = undefined;
      swiped.current = false;
    }
    const before = placed.current;
    const fresh = before !== list;
    placed.current = list;
    // A row that starts again under a wheel that rolls keeps the number it rolls to.
    const rolling = fresh && timer.current !== undefined ? before?.[goal.current ?? at.current] : undefined;
    const to = rolling !== undefined && list.includes(rolling) ? rolling : value;
    const index = list.indexOf(to);
    if (index < 0 || (!fresh && (timer.current !== undefined || index === (goal.current ?? at.current)))) return;
    rollTo(index, !fresh && !typing);
  }, [list, value, typing]);

  const step = (direction: 1 | -1) => {
    if (value === undefined) {
      onStep(direction);
      return;
    }
    const from = goal.current ?? at.current;
    const to = Math.min(list.length - 1, Math.max(0, from + direction));
    if (to === from) {
      // The end of the row: said now, the row goes on from there.
      say();
      return;
    }
    haptics.tap();
    swiped.current = false;
    rollTo(to, true);
    sayAfter(TAPPED_MS);
  };

  const longest = Math.max(0, ...list.map((v) => show(v).length));
  return (
    <div ref={tile}>
      {value === undefined ? <p data-dock-keep="" onClick={onType} className="lock-tall flex items-center justify-center"><span className="text-lg font-semibold leading-none" style={{ color: 'var(--color-ink-dim)' }}>{forgeLockText.empty}</span></p> : <div
        ref={wheel}
        role="spinbutton"
        data-dock-keep=""
        tabIndex={0}
        aria-label={what}
        aria-valuenow={value}
        aria-valuetext={show(value)}
        onClick={() => {
          say();
          onType();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            say();
            onType();
          }
          const direction = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : undefined;
          if (!direction) return;
          e.preventDefault();
          step(direction);
        }}
        onPointerDown={() => {
          at.current = Math.round((wheel.current?.scrollTop ?? 0) / rowPx());
          goal.current = undefined;
        }}
        onScroll={(e) => {
          const index = Math.min(list.length - 1, Math.max(0, Math.round(e.currentTarget.scrollTop / rowPx())));
          if (goal.current !== undefined) {
            if (index === goal.current) at.current = index;
            return;
          }
          // A row put in its place, or one that settles where it stood, has nothing to say.
          if (index === at.current && timer.current === undefined && list[index] === value) return;
          if (index !== at.current) {
            at.current = index;
            haptics.tap();
          }
          swiped.current = true;
          sayAfter(STILL_MS);
        }}
        className="lock-tall lock-wheel font-semibold leading-none tabular-nums tracking-tight"
      >
        {list.map((v) => <div key={v} aria-hidden="true"><span className={longest > 5 ? 'text-[0.8em]' : undefined}>{show(v)}</span></div>)}
      </div>}
      <div className="mt-1 flex justify-between px-1.5">
        <StepButton icon="min" label={forgeLockText.less(what)} onStep={() => step(-1)} />
        <StepButton icon="plus" label={forgeLockText.more(what)} onStep={() => step(1)} />
      </div>
    </div>
  );
}

/** Steps as soon as your finger rests on it or lifts, and goes on while you hold it. */
function StepButton({ icon, label, onStep }: { icon: 'min' | 'plus'; label: string; onStep: () => void }) {
  const stepRef = useRef(onStep);
  useEffect(() => {
    stepRef.current = onStep;
  });
  const timer = useRef<number | undefined>(undefined);
  const upAt = useRef(-Infinity);
  /** Where the finger landed, as long as it can still be a swipe. */
  const landed = useRef<{ x: number; y: number } | undefined>(undefined);
  const stop = () => {
    window.clearTimeout(timer.current);
    landed.current = undefined;
    upAt.current = performance.now();
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const first = () => {
    landed.current = undefined;
    stepRef.current();
    timer.current = window.setTimeout(again, HOLD_MS);
  };
  const again = () => {
    stepRef.current();
    timer.current = window.setTimeout(again, REPEAT_MS);
  };
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e: PointerEvent) => {
        window.clearTimeout(timer.current);
        landed.current = { x: e.clientX, y: e.clientY };
        timer.current = window.setTimeout(first, SWIPE_MS);
      }}
      onPointerMove={(e: PointerEvent) => {
        const from = landed.current;
        if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > SWIPE_PX) stop();
      }}
      onPointerUp={() => {
        if (landed.current) stepRef.current();
        stop();
      }}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      // A keyboard or a screen reader gives only a click; after a finger it is the same tap.
      onClick={() => { if (performance.now() - upAt.current > HOLD_MS) stepRef.current(); }}
      className="flex h-[48px] w-[48px] touch-pan-y items-center justify-center rounded-full border active:bg-[var(--color-raised)]"
      style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
    >
      <Icon name={icon} size={22} />
    </button>
  );
}
