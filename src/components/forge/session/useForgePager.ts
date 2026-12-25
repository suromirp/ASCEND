// One exercise per screen, with CSS scroll-snap. The page follows the scroll position, and only another page gives a
// render.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { activeRow, exerciseComplete, type RowRef } from '../../../engine/forge/session/forgeInput';
import { supersetTurn } from '../../../engine/forge/session/superset';
import { pageAt } from '../../../engine/forge/session/forgeLayout';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { haptics } from '../../../utils/haptics';
import { reducedMotion } from '../../../utils/motion';

/** Timers that end with the screen. */
export function useLater() {
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const list = timers.current;
    return () => list.forEach((t) => window.clearTimeout(t));
  }, []);
  return (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
}

export function useForgePager(layoutPaged: boolean, workout: WorkoutExercise[], activeRef: RowRef | undefined, later: (fn: () => void, ms: number) => void) {
  const paged = layoutPaged && workout.length > 0;
  const pagerEl = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(() => Math.max(0, workout.findIndex((e) => e.slot === activeRef?.slot)));
  const pageRef = useRef(page);
  // On opening, and when it is switched on, at once at the exercise that is next, without sliding.
  const activeIndex = Math.max(0, workout.findIndex((e) => e.slot === activeRef?.slot));
  const activeIndexRef = useRef(activeIndex);
  useLayoutEffect(() => {
    activeIndexRef.current = activeIndex;
  });
  useLayoutEffect(() => {
    const el = pagerEl.current;
    if (!paged || !el) return;
    pageRef.current = activeIndexRef.current;
    setPage(activeIndexRef.current);
    el.scrollLeft = pageRef.current * el.clientWidth;
  }, [paged]);
  const onPagerScroll = useCallback(() => {
    const el = pagerEl.current;
    if (!el) return;
    const p = pageAt(el.scrollLeft, el.clientWidth, el.childElementCount);
    if (p === pageRef.current) return;
    pageRef.current = p;
    setPage(p);
  }, []);
  // With motion off without sliding.
  const jumpTo = useCallback((i: number) => {
    const el = pagerEl.current;
    if (!el) return;
    haptics.tap();
    const off = reducedMotion() || document.documentElement.dataset.motion === 'off';
    el.scrollTo({ left: i * el.clientWidth, behavior: off ? 'auto' : 'smooth' });
  }, []);
  // When an exercise is done, on to the first one that is still open, an earlier one first, after the folding. When
  // all are done it stays.
  const pageToOpen = (list: WorkoutExercise[], delay: number) => {
    if (!paged) return;
    const i = list.findIndex((e) => !exerciseComplete(e));
    if (i < 0 || i === pageRef.current) return;
    later(() => {
      const el = pagerEl.current;
      if (!el) return;
      const off = reducedMotion() || document.documentElement.dataset.motion === 'off';
      el.scrollTo({ left: i * el.clientWidth, behavior: off ? 'auto' : 'smooth' });
    }, delay);
  };
  // In a superset the page goes along with the turn. Says whether it moves.
  const pageToSlot = (list: WorkoutExercise[], slot: string): boolean => {
    const i = list.findIndex((e) => e.slot === slot);
    const el = pagerEl.current;
    if (!paged || !el || i < 0 || i === pageRef.current) return false;
    const off = reducedMotion() || document.documentElement.dataset.motion === 'off';
    el.scrollTo({ left: i * el.clientWidth, behavior: off ? 'auto' : 'smooth' });
    return true;
  };
  return { paged, pageToSlot, pagerEl, page, pageRef, onPagerScroll, jumpTo, pageToOpen };
}

/**
 * The name at the rest and in the notice: the exercise of the set that comes next. After the last set of an exercise
 * that is the next exercise, and in a superset the one whose turn it is.
 */
export function restNameAfter(list: WorkoutExercise[], slot: string, fallback: string): string {
  const done = list.find((e) => e.slot === slot);
  const turn = supersetTurn(list, done);
  if (turn) return list.find((e) => e.slot === turn.slot)?.name ?? fallback;
  if (done && !exerciseComplete(done)) return fallback;
  const next = activeRow(list);
  return list.find((e) => e.slot === next?.slot)?.name ?? fallback;
}
