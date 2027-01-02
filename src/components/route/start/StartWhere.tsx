// The two choices of the start screen, each with its own fixed spot: the switch with the ways to do this training and
// under it the row of places a route can start at, with the search for an address fixed before it. It renders what the engine says (startPlaces.ts, startWays.ts).

import { useLayoutEffect, useRef } from 'react';
import { Icon } from '../../core/icons';
import { useMotionMode } from '../../core/motion';
import { Segmented } from '../../core/ui';
import type { StartPlaceCard } from '../../../engine/route/startPlaces';
import { TRAVEL_ICON } from './useStartPlaces';
import type { StartWay } from '../../../engine/route/startWays';
import { rowScroll } from '../../../engine/route/startTray';
import { pickTransition } from '../../../engine/route/routeSheet';
import { ownPlaceIcon } from '../ownPlaceIcon';
import { routeWayText } from '../../../text/routeWay';
import { formatNumberNL } from '../../../utils/number';
import { routeStartText as text } from '../../../text/routeStart';

const dim = { color: 'var(--color-ink-dim)' };
// The space the row keeps at its sides (px-4).
const PAD = 16;
const PAD_BESIDE_SEARCH = 8;
// On a short screen the cards are lower, so the route card below them keeps its buttons above the main button.
const SHORT_CARD = '[@media(max-height:700px)]:min-h-[52px] [@media(max-height:700px)]:py-1';
const SHORT_NAME = '[@media(max-height:700px)]:line-clamp-1 [@media(max-height:700px)]:min-h-[1.25em]';
// Two whole cards, and of the third only its left padding (12 px): a word is never cut. In CSS, so it follows the phone.
const CARD_WIDTH = 'w-[calc((100%-12px)/2)] shrink-0 snap-start';

// The ways as one segmented switch, of the same family as "Heen en weer / Rondje" and as quiet: the mint is the button
// below. The star is the advice.
export function WaySwitch({ ways, onWay }: { ways: StartWay[]; onWay: (key: string) => void }) {
  if (ways.length === 0) return null;
  return (
    <div className="quiet-form" data-ways="">
      <Segmented tall label={text.how} value={ways.find((w) => w.chosen)?.key} onChange={(key) => { if (!ways.find((w) => w.key === key)?.chosen) onWay(key); }}
        options={ways.map((w) => {
          const name = text.wayName[w.key] || w.name;
          return {
            value: w.key,
            aria: text.placeLabel(text.wayName[w.key] || w.label, undefined, w.advised),
            label: <span className="flex min-w-0 items-center justify-center gap-1"><span className="truncate">{name}</span>{w.advised && <span className="shrink-0"><Icon name="ster" size={12} /></span>}</span>,
          };
        })} />
    </div>
  );
}

// Where you start, in one row: where you are and a few places that give the training something (a tap moves the start
// of the route there). The search stands before the row and does not scroll away. The star is the advice; the border is
// what is chosen.
// `hillTimes`: how often the route on the map goes up the hill of the chosen card.
export function WhereRow({ cards, hillTimes, onPick, onSearch }: { cards: StartPlaceCard[]; hillTimes?: number; onPick: (card: StartPlaceCard) => void;
  // Look for an address or a place. Absent where no start is chosen.
  onSearch?: () => void }) {
  const motion = useMotionMode();
  const searches = !!onSearch;
  // What you chose is in sight, at once and with a whole card at the left edge (rowScroll).
  const box = useRef<HTMLDivElement>(null);
  const tail = useRef<HTMLSpanElement>(null);
  const chosenKey = cards.find((c) => c.chosen)?.key;
  useLayoutEffect(() => {
    const row = box.current;
    const chosen = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chosen) return;
    const zero = row.getBoundingClientRect().left - row.scrollLeft;
    const edge = (el: HTMLElement) => el.getBoundingClientRect().left - zero;
    const starts = [...row.querySelectorAll<HTMLElement>('button')].map(edge);
    const to = rowScroll(starts, { start: edge(chosen), end: edge(chosen) + chosen.offsetWidth }, row.scrollLeft, row.clientWidth, searches ? PAD_BESIDE_SEARCH : PAD);
    // Room behind the last card when the row would otherwise stop halfway through one.
    if (tail.current) tail.current.style.width = `${Math.max(0, to - (row.scrollWidth - tail.current.offsetWidth - row.clientWidth))}px`;
    row.scrollLeft = to;
  }, [chosenKey, cards.length, searches]);
  return (
    <div className="-mx-4 flex items-stretch pl-4">
    {onSearch && (
      <button type="button" onClick={onSearch} data-sheet-from="" aria-label={routeWayText.place.search} title={routeWayText.place.search} className="mb-1 flex min-h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border" style={{ borderColor: 'var(--color-control-border)', background: 'var(--color-charcoal)', color: 'var(--color-ink)' }}><Icon name="zoeken" size={22} /></button>
    )}
    <div ref={box} role="group" aria-label={text.where} data-no-sheet-drag="" className={`flex min-w-0 flex-1 snap-x snap-mandatory gap-2 overflow-x-auto pb-1 pr-4 ${onSearch ? 'scroll-px-2 pl-2' : 'scroll-px-4'}`}>
      {cards.map((c) => (
        <button
          key={c.key}
          type="button"
          aria-pressed={c.chosen}
          aria-label={text.placeLabel(c.name, c.travel ? text.travel[c.travel.mode](c.travel.minutes) : undefined, c.advised)}
          onClick={() => onPick(c)}
          className={`flex min-h-[64px] ${SHORT_CARD} ${CARD_WIDTH} flex-col justify-between gap-1 rounded-xl border px-3 py-2 text-left`}
          style={{ borderColor: c.chosen ? 'var(--color-ink)' : 'var(--color-card-border)', background: c.chosen ? 'var(--color-raised)' : 'transparent', transition: pickTransition(motion) }}
        >
          <span className="flex items-start justify-between gap-1">
            <span className={`line-clamp-2 min-h-[2.5em] min-w-0 break-words text-sm font-medium leading-tight ${SHORT_NAME}`} style={{ color: 'var(--color-ink)' }}>{c.name}</span>
            {c.advised && <span className="shrink-0" style={{ color: 'var(--color-ink)' }}><Icon name="ster" size={16} /></span>}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums" style={dim}>
            {/* The times up take the place of the pin: both do not fit on one line of the smallest card. */}
            {(c.origin || c.home) && !(c.chosen && hillTimes !== undefined) && <Icon name={c.home ? 'huis' : 'locatie'} size={16} />}
            {c.placeId && <Icon name={ownPlaceIcon(c.name)} size={16} />}
            {c.travel && <span className="flex items-center gap-1 whitespace-nowrap"><Icon name={TRAVEL_ICON[c.travel.mode]} size={16} />{text.minutesShort(c.travel.minutes)}</span>}
            {c.climbM !== undefined && <span className="flex items-center gap-1 whitespace-nowrap"><Icon name="omhoog" size={14} />{`${formatNumberNL(c.climbM, 0)} m`}</span>}
            {c.chosen && hillTimes !== undefined && <span className="whitespace-nowrap">{text.timesShort(hillTimes)}</span>}
          </span>
        </button>
      ))}
      <span ref={tail} aria-hidden className="-ml-2 shrink-0" />
    </div>
    </div>
  );
}
