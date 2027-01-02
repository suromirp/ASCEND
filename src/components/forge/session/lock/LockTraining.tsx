// "Je training" at the bottom of the lock screen: closed the exercise that comes next, pulled up all of them. A tap
// on an exercise makes it the large one, for when a machine is busy.

import { useLayoutEffect, useState } from 'react';
import { exerciseAfter, exerciseLine, setDots, type LockSet } from '../../../../engine/forge/session/lockScreen';
import { exerciseComplete } from '../../../../engine/forge/session/forgeInput';
import type { WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import { forgeLockText } from '../../../../text/forgeLock';
import { usePullSheet } from '../../../../utils/usePullSheet';
import { Icon } from '../../../core/icons';
import { ArtBox } from './LockParts';

const ROW = 62;

export function LockTraining({ workout, now, open, onOpen, above, onChoose, onUnlock }: {
  workout: WorkoutExercise[];
  now: LockSet | undefined;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** What stays free between the head of the screen and the open sheet. */
  above: number;
  onChoose: (slot: string) => void;
  onUnlock: () => void;
}) {
  const next = exerciseAfter(workout, now?.ex.slot) ?? now?.ex;
  const [size, setSize] = useState({ closed: 0, row: ROW, full: ROW });
  const { sheet, pull } = usePullSheet({ open, travel: size.full - size.row, onToggle: onOpen });
  useLayoutEffect(() => {
    const measure = () => {
      const el = sheet.current;
      const head = el?.closest('[role="dialog"]')?.querySelector('[data-lock-head]');
      const body = el?.querySelector<HTMLElement>('[data-lock-body]');
      if (!el || !head || !body) return;
      const frame = el.offsetHeight - body.offsetHeight;
      // Large letters of the phone need more than the row of the design.
      // With every set done there is no next exercise, and only the edge stays.
      const row = next ? Math.max(ROW, body.querySelector<HTMLElement>('[data-lock-next]')?.offsetHeight ?? 0) : 0;
      setSize({ closed: frame + row, row, full: Math.max(row, window.innerHeight - head.getBoundingClientRect().bottom - above - frame) });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [sheet, above, next]);

  return (
    <div className="shrink-0" style={{ height: size.closed || undefined }}>
      <div ref={sheet} {...pull} className="pull-sheet absolute inset-x-0 bottom-0 mx-auto max-w-md rounded-t-3xl border-t px-5" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)', touchAction: 'none', paddingBottom: 'max(var(--edge-bottom), 8px)' }}>
        <button type="button" aria-expanded={open} aria-label={open ? forgeLockText.closeTraining : forgeLockText.openTraining} onClick={() => onOpen(!open)} className="flex h-11 w-full flex-col items-center pt-2">
          <span className="h-1 w-10 rounded-full" style={{ background: 'var(--color-control-border)' }} />
          <span className="mt-1.5 self-start text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{forgeLockText.training}</span>
        </button>
        <div data-lock-body className="pull-size relative overflow-hidden" style={{ height: `calc(${size.row}px + var(--p) * ${size.full - size.row}px)` }}>
          {next && (
            <div data-lock-next className="absolute inset-x-0 top-0" style={{ opacity: 'calc(1 - var(--p) * 3)' }} aria-hidden={open} onClick={() => onOpen(true)}>
              <Line ex={next} line={next === now?.ex ? exerciseLine(next, now) : `${forgeLockText.next} · ${exerciseLine(next, now)}`} />
            </div>
          )}
          <div className={`absolute inset-0 overflow-y-auto overscroll-contain ${open ? '' : 'pointer-events-none'}`} style={{ opacity: 'var(--p)', touchAction: 'pan-y' }} inert={!open} data-still={open || undefined}>
            {workout.map((ex) => (
              <button key={ex.slot} type="button" disabled={exerciseComplete(ex)} onClick={() => onChoose(ex.slot)} aria-current={ex.slot === now?.ex.slot ? 'true' : undefined} className="block w-full border-t text-left" style={{ borderColor: 'var(--color-card-border)' }}>
                <Line ex={ex} line={exerciseLine(ex, now)} strong={ex.slot === now?.ex.slot} />
              </button>
            ))}
            <button type="button" onClick={onUnlock} className="flex min-h-[52px] w-full items-center justify-center gap-2 border-t text-[13px]" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink-dim)' }}>
              <Icon name="slot" size={16} />{forgeLockText.code}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Line({ ex, line, strong = false }: { ex: WorkoutExercise; line: string; strong?: boolean }) {
  return (
    <span className="flex items-center gap-3 py-1" style={{ minHeight: ROW }}>
      <ArtBox exerciseId={ex.exerciseId} size={44} />
      <span className="min-w-0 flex-1">
        <span className={`line-clamp-2 text-[15px] leading-tight ${strong ? 'font-bold' : 'font-medium'}`}>{ex.name}</span>
        <span className="block truncate text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</span>
      </span>
      <span className="flex shrink-0 gap-1" aria-hidden="true">
        {setDots(ex).map((done, i) => <span key={i} className="h-[9px] w-[9px] rounded-full border" style={done ? { background: 'var(--color-progress)', borderColor: 'var(--color-progress)' } : { borderColor: 'var(--color-control-border)' }} />)}
      </span>
    </span>
  );
}
