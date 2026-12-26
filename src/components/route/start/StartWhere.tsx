// The row "where do you do this training" of the start screen: the places a route can start at and the other ways to
// train, as one row of tiles. It renders what the engine says (startPlaces.ts, startWays.ts).

import { useLayoutEffect, useRef } from 'react';
import { Icon } from '../../core/icons';
import { useMotionMode } from '../../core/motion';
import type { StartPlaceCard } from '../../../engine/route/startPlaces';
import { TRAVEL_ICON } from './useStartPlaces';
import type { StartFailure } from '../../../engine/route/routeStart';
import type { StartWay } from '../../../engine/route/startWays';
import { pickTransition } from '../../../engine/route/routeSheet';
import { formatNumberNL } from '../../../utils/number';
import { routeStartText as text } from '../../../text/routeStart';

const dim = { color: 'var(--color-ink-dim)' };


// Where you do this training, in one row: where you are and a few places that give it something (a tap moves the
// start of the route there), then the other ways to do it. The star is the advice; the border is what is chosen.
export function WhereRow({ cards, onPick, failed, ways, onWay, onSearch }: { cards: StartPlaceCard[]; onPick: (card: StartPlaceCard) => void;
  // Why the phone gave no position: the first card says what to do.
  failed?: StartFailure; ways: StartWay[]; onWay: (key: string) => void;
  // "Andere plek": look for a place by name. Absent where no start is chosen.
  onSearch?: () => void }) {
  const motion = useMotionMode();
  // What you chose is in sight, also when it is far down the row: at once, so no tile slides through another.
  const box = useRef<HTMLDivElement>(null);
  const chosenKey = ways.find((w) => w.chosen)?.key ?? cards.find((c) => c.chosen)?.key;
  // Before the paint, and only the row itself: scrollIntoView would also move what is around it. A tile that is
  // already in sight stays where it is.
  useLayoutEffect(() => {
    const row = box.current;
    // The first way is the plain one: then the place counts, so "Vanaf hier" is not scrolled away.
    const way = row?.querySelector<HTMLElement>('[data-way][aria-pressed="true"]');
    const place = row?.querySelector<HTMLElement>('[aria-pressed="true"]:not([data-way])');
    const tile = way && way !== row?.querySelector('[data-way]') ? way : place ?? way;
    if (!row || !tile) return;
    // A card that asks you for something is the first one, and stays in sight.
    if (failed) {
      row.scrollLeft = 0;
      return;
    }
    const frame = row.getBoundingClientRect();
    const at = tile.getBoundingClientRect();
    if (at.left >= frame.left && at.right <= frame.right) return;
    row.scrollLeft += at.left - frame.left - (frame.width - at.width) / 2;
  }, [chosenKey, cards.length, ways.length, failed]);
  return (
    <div ref={box} role="group" aria-label={text.where} data-no-sheet-drag="" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {cards.map((c) => {
        const off = c.locate && failed ? (failed === 'timeout' || failed === 'coarse' ? text.locationLate : text.locationOff) : undefined;
        return (
        <button
          key={c.key}
          type="button"
          aria-pressed={c.chosen}
          aria-label={off ? `${c.name}. ${off} ${text.again}` : text.placeLabel(c.name, c.travel ? text.travel[c.travel.mode](c.travel.minutes) : undefined, c.advised)}
          onClick={() => onPick(c)}
          className={`flex min-h-[64px] shrink-0 flex-col justify-between gap-1 rounded-xl border px-3 py-2 text-left ${off ? 'w-[208px]' : 'w-[148px]'}`}
          style={{ borderColor: c.chosen ? 'var(--color-ink)' : 'var(--color-card-border)', background: c.chosen ? 'var(--color-raised)' : 'transparent', transition: pickTransition(motion) }}
        >
          <span className="flex items-start justify-between gap-1">
            <span className="line-clamp-2 min-h-[2.5em] min-w-0 break-words text-sm font-medium leading-tight" style={{ color: 'var(--color-ink)' }}>{c.name}</span>
            {c.advised && <span className="shrink-0" style={{ color: 'var(--color-ink)' }}><Icon name="ster" size={16} /></span>}
          </span>
          {off && <span className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>{off}</span>}
          <span className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums" style={dim}>
            {off && <span className="whitespace-nowrap font-semibold" style={{ color: 'var(--color-ink)' }}>{text.again}</span>}
            {!off && (c.origin || c.home) && <Icon name={c.home ? 'huis' : 'locatie'} size={16} />}
            {c.travel && <span className="flex items-center gap-1 whitespace-nowrap"><Icon name={TRAVEL_ICON[c.travel.mode]} size={16} />{text.minutesShort(c.travel.minutes)}</span>}
            {c.climbM !== undefined && <span className="flex items-center gap-1 whitespace-nowrap"><Icon name="omhoog" size={14} />{`${formatNumberNL(c.climbM, 0)} m`}</span>}
          </span>
        </button>
      );
      })}
      {onSearch && (
        <button type="button" onClick={onSearch} data-sheet-from="" className="flex min-h-[64px] min-w-[104px] shrink-0 flex-col justify-between gap-1 rounded-xl border px-3 py-2 text-left" style={{ borderColor: 'var(--color-card-border)' }}>
          <span className="min-h-[2.5em] whitespace-nowrap text-sm font-medium leading-tight" style={{ color: 'var(--color-ink)' }}>{text.otherPlace}</span>
          <span style={dim}><Icon name="verder" size={16} /></span>
        </button>
      )}
      {/* The other ways to do this training: the same tile, with the kind of place where a place has its travel time.
          A thin line sets them apart from the places. */}
      {cards.length > 0 && ways.length > 0 && <span aria-hidden className="my-2 w-px shrink-0" style={{ background: 'var(--color-card-border)' }} />}
      {ways.map((w) => ({ ...w, name: text.wayName[w.key] || w.name, label: text.wayName[w.key] || w.label })).map((w) => (
        <button
          key={w.key}
          type="button"
          aria-pressed={w.chosen}
          aria-label={text.placeLabel(w.label, text.waySub[w.key] ?? text.wayKind[w.kind], w.advised)}
          data-way={w.label}
          onClick={() => !w.chosen && onWay(w.key)}
          className="flex min-h-[64px] min-w-[104px] shrink-0 flex-col justify-between gap-1 rounded-xl border px-3 py-2 text-left"
          style={{ borderColor: w.chosen ? 'var(--color-ink)' : 'var(--color-card-border)', background: w.chosen ? 'var(--color-raised)' : 'transparent', transition: pickTransition(motion) }}
        >
          <span className="flex items-start justify-between gap-1">
            <span className="min-h-[2.5em] whitespace-nowrap text-sm font-medium leading-tight" style={{ color: 'var(--color-ink)' }}>{w.name}</span>
            {w.advised && <span className="shrink-0" style={{ color: 'var(--color-ink)' }}><Icon name="ster" size={16} /></span>}
          </span>
          <span className="whitespace-nowrap text-xs" style={dim}>{text.waySub[w.key] ?? text.wayKind[w.kind]}</span>
        </button>
      ))}
    </div>
  );
}
