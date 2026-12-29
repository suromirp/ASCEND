// The number of a set on the lock screen, as a wheel you swipe, with less and more under it. The phone itself scrolls,
// and the training hears the number only once the wheel stands still, because each change reckons the whole training.

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { forgeLockText } from '../../../../text/forgeLock';
import { haptics } from '../../../../utils/haptics';
import { reducedMotion } from '../../../../utils/motion';
import { Icon } from '../../../core/icons';

const STILL_MS = 140;
const TAPPED_MS = 350;
const HOLD_MS = 400;
const REPEAT_MS = 110;

/** The wheels that still have to say their number; a tap anywhere else lets them say it first. */
export type Unsaid = Map<Element, () => void>;

export function LockWheel({ what, value, around, show, onSet, unsaid }: {
  what: string;
  value: number;
  /** The numbers on the wheel around a number. */
  around: (value: number) => number[];
  show: (value: number) => string;
  onSet: (value: number) => void;
  unsaid: RefObject<Unsaid>;
}) {
  const [list, setList] = useState(() => around(value));
  if (!list.includes(value)) setList(around(value));
  const tile = useRef<HTMLDivElement>(null);
  const wheel = useRef<HTMLDivElement>(null);
  // Where the wheel stands, and where it is rolling to by itself; a finger on the wheel ends that.
  const at = useRef(list.indexOf(value));
  const goal = useRef<number | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const placed = useRef<number[] | undefined>(undefined);

  const rowPx = () => wheel.current?.firstElementChild?.getBoundingClientRect().height || 1;
  const say = () => {
    if (timer.current === undefined) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const next = list[goal.current ?? at.current];
    if (next !== undefined && next !== value) onSet(next);
  };
  const sayRef = useRef(say);
  useEffect(() => {
    sayRef.current = say;
  });
  const sayAfter = (ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => sayRef.current(), ms);
  };
  const rollTo = (index: number, smooth: boolean) => {
    goal.current = index;
    wheel.current?.scrollTo({ top: index * rowPx(), behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    const el = tile.current;
    const waiting = unsaid.current;
    if (!el) return;
    waiting.set(el, () => sayRef.current());
    return () => {
      waiting.delete(el);
      sayRef.current();
    };
  }, [unsaid]);

  // The number changed elsewhere, such as the reps after another weight.
  useLayoutEffect(() => {
    const index = list.indexOf(value);
    const fresh = placed.current !== list;
    placed.current = list;
    if (index < 0 || (!fresh && (timer.current !== undefined || index === (goal.current ?? at.current)))) return;
    rollTo(index, !fresh);
    if (fresh) at.current = index;
  }, [list, value]);

  const step = (direction: 1 | -1) => {
    const from = goal.current ?? at.current;
    const to = Math.min(list.length - 1, Math.max(0, from + direction));
    if (to === from) return;
    haptics.tap();
    rollTo(to, true);
    sayAfter(TAPPED_MS);
  };

  const longest = Math.max(...list.map((v) => show(v).length));
  return (
    <div ref={tile}>
      <div
        ref={wheel}
        role="spinbutton"
        tabIndex={0}
        aria-label={what}
        aria-valuenow={value}
        aria-valuetext={show(value)}
        onKeyDown={(e) => {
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
          if (index !== at.current) {
            at.current = index;
            haptics.tap();
          }
          sayAfter(STILL_MS);
        }}
        className="lock-tall lock-wheel text-[40px] font-semibold leading-none tabular-nums tracking-tight"
      >
        {list.map((v) => <div key={v} aria-hidden="true"><span className={longest > 5 ? 'text-[32px]' : undefined}>{show(v)}</span></div>)}
      </div>
      <div className="mt-1 flex justify-between px-1.5">
        <StepButton icon="min" label={forgeLockText.less(what)} onStep={() => step(-1)} />
        <StepButton icon="plus" label={forgeLockText.more(what)} onStep={() => step(1)} />
      </div>
    </div>
  );
}

/** Steps as your finger lands, and goes on while you hold it. */
export function StepButton({ icon, label, onStep }: { icon: 'min' | 'plus'; label: string; onStep: () => void }) {
  const stepRef = useRef(onStep);
  useEffect(() => {
    stepRef.current = onStep;
  });
  const timer = useRef<number | undefined>(undefined);
  const upAt = useRef(-Infinity);
  const stop = () => {
    window.clearTimeout(timer.current);
    upAt.current = performance.now();
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const again = () => {
    stepRef.current();
    timer.current = window.setTimeout(again, REPEAT_MS);
  };
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={() => {
        stepRef.current();
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(again, HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      // A keyboard or a screen reader gives only a click; after a finger it is the same tap.
      onClick={() => { if (performance.now() - upAt.current > HOLD_MS) stepRef.current(); }}
      className="flex h-[48px] w-[48px] touch-none items-center justify-center rounded-full border active:bg-[var(--color-raised)]"
      style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
    >
      <Icon name={icon} size={22} />
    </button>
  );
}
