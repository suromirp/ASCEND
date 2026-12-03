import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { PRIORITY_NAME } from '../../engine/goalLabels';
import { landingIndex, moveGoal, type MoveResult } from '../../engine/goalList';
import type { NextKeySession } from '../../engine/keySession';
import { useVerticalDrag } from '../useVerticalDrag';
import { GoalCard } from './GoalCard';
import type { GoalView } from './useGoalViews';

// De doelen onder elkaar (de hartkaart, dan de andere als rijen), met slepen om de volgorde te kiezen. De greep pakt een doel op; waar je
// loslaat komt het te staan, en het label volgt die plek (moveGoal). Een ander label is een
// voorstel met Akkoord: dat regelt de pagina in `onMove`. Met het toetsenbord: greep focussen,
// spatie pakt op, pijltjes verplaatsen, spatie laat los, Escape annuleert. Zonder slepen kan het
// ook met Hoger en Lager in het blad van het doel.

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
  // Een verplaatsing die niet kon (het hoofddoel onder een doel dat geen Top is): de pagina zegt waarom.
  onBlocked: (id: string) => void;
  // Afsluiten bij een doel dat voorbij is (engine/goalClosing.ts).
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
  // Alleen de plek die bij loslaten echt komt: het hoofddoel kan niet onder een doel dat geen Top is.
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
    // Het oppakken, scrollen aan de randen en opruimen zit in de gedeelde hook; hier alleen wat een plek is.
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
  // De sleeplijn: tussen de kaarten, of in de lijstkaart tussen de rijen (dan met de binnenrand van de kaart).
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

  // Het eerste doel is de hartkaart; de andere staan als rijen in één lijstkaart eronder. De lijstkaart knipt
  // niets af, zodat een rij die je sleept boven de andere kan zweven.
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
