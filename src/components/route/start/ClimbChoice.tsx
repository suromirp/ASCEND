// The climb the loop cannot give, as option tiles of the same look as the place cards, each one tap: here with less
// climbing (the existing proposal, the tap is its Akkoord; after it the tile is chosen and takes it back), a place that
// does have the climb, and a quiet "Niet nu" at the end of the line above. What stands there is decided in
// engine/route/climbTiles.ts.

import type { ReactNode } from 'react';
import { placesShown, type ClimbTiles } from '../../../engine/route/climbTiles';
import type { LoopPriority } from '../../../engine/route/planner/planInput';
import type { LoopChoiceRow } from '../../../engine/route/routeClimbPlan';
import type { StartPlaceCard } from '../../../engine/route/startPlaces';
import { formatNumberNL } from '../../../utils/number';
import { routeStartText as text } from '../../../text/routeStart';
import { Icon } from '../../core/icons';
import { TextButton } from '../../core/TextButton';
import { TRAVEL_ICON } from './useStartPlaces';

const ink = { color: 'var(--color-ink)' };
const dim = { color: 'var(--color-ink-dim)' };
const metres = (m: number) => formatNumberNL(Math.round(m / 10) * 10, 0);

// One option: a title and what it gives.
export function Tile({ title, chosen = false, wide = false, onClick, children }: { title: string; chosen?: boolean; wide?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={chosen} onClick={onClick} data-climb-tile="" className={`${wide ? 'col-span-2 ' : ''}flex min-h-[64px] min-w-0 flex-col justify-between gap-1 rounded-xl border px-3 py-2 text-left [@media(max-height:700px)]:min-h-[52px] [@media(max-height:700px)]:py-1`} style={{ borderColor: chosen ? 'var(--color-ink)' : 'var(--color-card-border)' }}>
      <span className="flex items-start justify-between gap-1">
        <span className="min-w-0 break-words text-sm font-medium leading-tight" style={ink}>{title}</span>
        {chosen && <span className="shrink-0" style={ink}><Icon name="vinkje" size={16} /></span>}
      </span>
      <span className="text-xs leading-tight tabular-nums" style={dim}>{children}</span>
    </button>
  );
}

// `onAccept`, `onUndo` and `onLater` answer the proposal; `onPlace` chooses the place like its card in the row does.
// `open`: the panel is fully open, so every place has its tile.
export function ClimbChoice({ tiles, open, onAccept, onUndo, onLater, onPlace }: { tiles: ClimbTiles; open: boolean; onAccept: () => void; onUndo: () => void; onLater: () => void; onPlace: (card: StartPlaceCard) => void }) {
  const { line, here, later } = tiles;
  const places = placesShown(tiles, open);
  return (
    <div className="flex flex-col gap-1" data-climb-ask="">
      <div className="flex items-center justify-between gap-2">
        <p role="status" className="min-w-0 text-sm leading-snug" style={ink}>
          {line.kind === 'short' ? (Math.round(line.got) > 0 ? text.climbGives(formatNumberNL(line.got, 0), formatNumberNL(line.asked, 0)) : text.climbNone(formatNumberNL(line.asked, 0))) : text.climbLowered(metres(line.to), metres(line.from))}
        </p>
        {/* 44 px to tap, lower to the eye: the card keeps its buttons above the main button. */}
        {later && <span className="-my-2 flex shrink-0"><TextButton tone="dim" onClick={onLater}>{text.later}</TextButton></span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {here && (
          <Tile title={text.climbHere} chosen={here.chosen} wide={here.chosen} onClick={here.chosen ? onUndo : onAccept}>
            {here.chosen ? text.undo : text.climbInstead(metres(here.to))}
          </Tile>
        )}
        {places.map((c) => (
          <Tile key={c.key} title={c.name} onClick={() => onPlace(c)}>
            {c.travel && <span className="flex items-center gap-1"><Icon name={TRAVEL_ICON[c.travel.mode]} size={14} />{text.climbWay(c.travel.minutes, c.travel.mode)}</span>}
            <span className="block">{c.fit ? text.climbTimes(c.fit.times, metres(c.fit.ascentM)) : text.climbHill(metres(c.climbM ?? 0))}</span>
          </Tile>
        ))}
      </div>
    </div>
  );
}

// Climbing or distance, when the two loops differ: two tiles with what each gives. It stays after it solved what asked
// for it, so the other one is never gone.
export function LoopChoiceTiles({ rows, onPick }: { rows: LoopChoiceRow[]; onPick: (p: LoopPriority) => void }) {
  if (rows.length === 0) return null;
  return (
    <div role="group" aria-label={text.climbOrDistance} className="grid grid-cols-2 gap-2">
      {rows.map((r) => (
        <Tile key={r.priority} title={r.label} chosen={r.picked} onClick={() => onPick(r.priority)}>{r.sum}</Tile>
      ))}
    </div>
  );
}
