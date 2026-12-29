// The bar from the side with the plates of one end, heaviest inside. Only a plate that changes slides in or out.

import { gymWeightsText } from '../../../text/gymWeights';
import { plural } from '../../../text/plural';
import { useEffect, useMemo, useRef, useState } from 'react';
import { plateHeight, plateTone } from '../../../engine/forge/session/forgeInput';

interface Item {
  id: string;
  kg: number;
  index: number;
}

const WIDTH = 150;
const HEIGHT = 56;
const PLATE_W = 8;
const PLATE_GAP = 1.5;
const FIRST_X = 30;

// The id is the weight and its rank among equals, so "2 x 5" keeps its plates after a change and only the new one
// slides in.
function toItems(perSide: number[]): Item[] {
  const seen = new Map<number, number>();
  return perSide.map((kg, index) => {
    const n = (seen.get(kg) ?? 0) + 1;
    seen.set(kg, n);
    return { id: `${kg}#${n}`, kg, index };
  });
}

/** `oneTotal`: a machine where the side does not matter, so these are all the plates. */
export function PlateBar({ perSide, oneTotal = false }: { perSide: number[]; oneTotal?: boolean }) {
  const key = perSide.join('|');
  const items = useMemo(() => toItems(key === '' ? [] : key.split('|').map(Number)), [key]);
  const previous = useRef<Item[]>(items);
  const [ghosts, setGhosts] = useState<Item[]>([]);
  // Plates that are there at opening do not slide in.
  const [initial] = useState(() => new Set(items.map((i) => i.id)));

  useEffect(() => {
    const ids = new Set(items.map((i) => i.id));
    const gone = previous.current.filter((i) => !ids.has(i.id));
    previous.current = items;
    for (const g of gone) initial.delete(g.id);
    if (gone.length === 0) return;
    setGhosts(gone);
    const t = window.setTimeout(() => setGhosts([]), 200);
    return () => window.clearTimeout(t);
  }, [items, initial]);

  // All plates in one row can be more than one side ever holds; then they stand closer, so none falls off the drawing.
  const pitch = Math.min(PLATE_W + PLATE_GAP, (WIDTH - FIRST_X) / Math.max(1, items.length));
  const x = (index: number) => FIRST_X + index * pitch;
  const plate = (item: Item, leaving: boolean) => {
    const h = Math.round(HEIGHT * plateHeight(item.kg));
    return (
      <g key={`${leaving ? 'out-' : ''}${item.id}`} className="forge-plate-slot" style={{ transform: `translateX(${x(item.index)}px)` }}>
        <rect
          className={leaving ? 'forge-plate-out' : initial.has(item.id) ? undefined : 'forge-plate-in'}
          x={0}
          y={(HEIGHT - h) / 2}
          width={Math.min(PLATE_W, pitch - 1)}
          height={h}
          rx={2}
          fill={plateTone(item.kg)}
        />
      </g>
    );
  };

  const label = oneTotal
    ? (perSide.length > 0 ? gymWeightsText.loading.drawing(perSide.length) : gymWeightsText.loading.noPlates)
    : (perSide.length > 0 ? `Stang met ${perSide.length} ${plural(perSide.length, 'schijf', 'schijven')} per kant` : 'Stang zonder schijven');
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width={WIDTH} height={HEIGHT} role="img" aria-label={label} className="block shrink-0">
      <rect x={0} y={HEIGHT / 2 - 2} width={WIDTH} height={4} rx={2} fill="var(--color-ink-dim)" opacity={0.55} />
      <rect x={FIRST_X - 8} y={HEIGHT / 2 - 9} width={5} height={18} rx={1.5} fill="var(--color-ink-dim)" />
      {ghosts.map((g) => plate(g, true))}
      {items.map((i) => plate(i, false))}
    </svg>
  );
}
