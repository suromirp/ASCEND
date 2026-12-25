import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { PRIORITY_NAME } from '../../../engine/goals/goalLabels';
import { landingIndex, moveGoal, type MoveResult } from '../../../engine/goals/goalList';
import type { NextKeySession } from '../../../engine/planning/keySession';
import { useVerticalDrag } from '../../core/useVerticalDrag';
import { GoalCard } from './GoalCard';
import type { GoalView } from './useGoalViews';

// The label follows the place where you let go (moveGoal). Another label is a proposal with Akkoord, which the page
// handles in `onMove`. Keyboard: space picks up, the arrows move, space lets go, Escape cancels. Without dragging,
// Hoger and Lager in the menu of the goal do the same.

interface Drag {
  id: string;
  mode: 'pointer' | 'key';
  target: number;
  dy: number;
}

export function GoalList({
  views, next, onDetails, onLabel, onMove, onBlocked, onClosing,
}: {
  views: GoalView[];
  next?: NextKeySession;
  onDetails: (id: string) => void;
  onLabel: (id: string) => void;
  onMove: (id: string, result: MoveResult) => void;
  /** A move that is not possible: the main goal below a goal that is not Top. The page says why. */
  onBlocked: (id: string) => void;
  /** For a goal that is past. */
  onClosing?: (id: string) => void;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [announce, setAnnounce] = useState('');
  const cards = useRef(new Map<string, HTMLDivElement>());
  const live = useRef({ views, onMove, drag });
  const onBlockedRef = useRef(onBlocked);
  useEffect(() => { live.current = { views, onMove, drag }; onBlockedRef.current = onBlocked; });
  const dragger = useVerticalDrag();

  const listed = views.map((v) => v.item);
  // Only the place where it really lands: the main goal cannot go below a goal that is not Top.
  const say = (id: string, wanted: number) => {
    const at = landingIndex(listed, id, wanted);
    const r = moveGoal(listed, id, at);
    const stays = at !== wanted ? ', het hoofddoel blijft bij de Top-doelen' : '';
    setAnnounce(`Plek ${at + 1} van ${views.length}, label ${PRIORITY_NAME[r.priority]}${stays}`);
  };

  function targetAt(id: string, y: number): number {
    let idx = 0;
    for (const v of live.current.views) {
      if (v.item.goal.id === id) continue;
      const el = cards.current.get(v.item.goal.id);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (y > r.top + r.height / 2) idx++;
    }
    return idx;
  }

  function startPointer(id: string, e: PointerEvent<HTMLButtonElement>) {
    // The shared hook does the picking up, the scrolling at the edges and the cleaning up. Here is only what counts
    // as a place.
    dragger.start<number>(e, {
      locate: (y) => targetAt(id, y),
      onChange: (wanted, dy) => setDrag({ id, mode: 'pointer', target: landingIndex(live.current.views.map((v) => v.item), id, wanted), dy }),
      onDrop: (wanted) => {
        const items = live.current.views.map((v) => v.item);
        setDrag(null);
        const result = moveGoal(items, id, wanted);
        if (result.changed) live.current.onMove(id, result);
        else if (landingIndex(items, id, wanted) !== wanted) onBlockedRef.current(id);
      },
      onCancel: () => setDrag(null),
    });
  }

  function keyDown(id: string, index: number, e: KeyboardEvent<HTMLButtonElement>) {
    const d = drag?.id === id && drag.mode === 'key' ? drag : null;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!d) { setDrag({ id, mode: 'key', target: index, dy: 0 }); say(id, index); return; }
      setDrag(null);
      const result = moveGoal(listed, id, d.target);
      if (result.changed) onMove(id, result);
      else {
        const blocked = landingIndex(listed, id, d.target) !== d.target;
        setAnnounce(blocked ? 'Op dezelfde plek gelaten, het hoofddoel blijft bij de Top-doelen' : 'Op dezelfde plek gelaten');
        if (blocked) onBlocked(id);
      }
    } else if (d && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const wanted = Math.max(0, Math.min(views.length - 1, d.target + (e.key === 'ArrowUp' ? -1 : 1)));
      const target = landingIndex(listed, id, wanted);
      setDrag({ ...d, target });
      say(id, wanted);
    } else if (d && (e.key === 'Escape' || e.key === 'Tab')) {
      if (e.key === 'Escape') e.preventDefault();
      setDrag(null);
      setAnnounce('Niet verplaatst');
    }
  }

  const preview = drag ? moveGoal(listed, drag.id, drag.target) : null;
  const others = drag ? views.filter((v) => v.item.goal.id !== drag.id) : views;
  // Between the cards, or between the rows inside the list card, with the inner margin of that card.
  const line = (key: string, inList = false) => (
    <div key={key} className={`relative flex items-center gap-2 ${inList ? '-my-[1.5px] px-4' : '-my-1'}`} aria-hidden="true">
      <span className="h-[3px] flex-1 rounded-full" style={{ background: 'var(--color-action)' }} />
      {preview?.changesLabel && <span className="text-xs font-semibold" style={{ color: 'var(--color-action)' }}>Wordt {PRIORITY_NAME[preview.priority]}</span>}
    </div>
  );

  const renderCard = (v: GoalView, index: number) => {
    const id = v.item.goal.id;
    const isDrag = drag?.id === id;
    return (
      <GoalCard
        key={id}
        ref={(el) => { if (el) cards.current.set(id, el); else cards.current.delete(id); }}
        view={v}
        first={index === 0}
        next={index === 0 ? next : undefined}
        dragging={isDrag}
        dragStyle={isDrag && drag.mode === 'pointer' ? { transform: `translateY(${drag.dy}px)`, pointerEvents: 'none' } : isDrag ? { borderColor: 'var(--color-action)' } : undefined}
        handle={{ active: isDrag, onPointerDown: (e) => startPointer(id, e), onKeyDown: (e) => keyDown(id, index, e) }}
        onDetails={() => onDetails(id)}
        onLabel={() => onLabel(id)}
        onClosing={onClosing ? () => onClosing(id) : undefined}
      />
    );
  };

  // The list card clips nothing, so that a row you drag can float above the others.
  let k = 0;
  const items = views.map((v, index) => {
    const id = v.item.goal.id;
    const isDrag = drag?.id === id;
    const before = drag && !isDrag && drag.target === k ? line(`line-${k}`, index > 0) : null;
    if (!isDrag) k++;
    return (
      <Fragment key={id}>
        {before}
        {renderCard(v, index)}
      </Fragment>
    );
  });
  const end = drag && drag.target === others.length ? line('line-end', views.length > 1) : null;
  return (
    <div className="flex flex-col gap-3">
      {items[0]}
      {views.length > 1 ? (
        <div className="flex flex-col rounded-2xl border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
          {items.slice(1)}
          {end}
        </div>
      ) : end}
      <p className="sr-only" aria-live="polite">{announce}</p>
    </div>
  );
}
