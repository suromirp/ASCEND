// The climb the loop cannot give, under the amber climb figure of the route card: the same proposal as before as one
// line with an accept and a later button (undo at the same spot after accepting), the choice between climb and
// distance, and the climbing you can add elsewhere. Only accepting changes the training.

import { MIN_ASCENT_TARGET_M, askedAscent } from '../../../engine/route/planner/planInput';
import { trayFacts } from '../../../engine/route/startTray';
import type { StartPlaceCard } from '../../../engine/route/startPlaces';
import type { RouteProposal, RouteStyle } from '../../../models/route';
import { formatNumberNL } from '../../../utils/number';
import { routeStartText as text } from '../../../text/routeStart';
import { TextButton } from '../../core/TextButton';
import { Chip } from '../../core/ui';
import type { RouteSearchModel } from '../search/routeSearchModel';

const ink = { color: 'var(--color-ink)' };
const metres = (m: number) => formatNumberNL(Math.round(m / 10) * 10, 0);

// `hills`: real hills further away that do have the climb asked, the second answer beside less climb. A tap chooses the
// place like its card in the row does.
export function ClimbChoice({ model, style, proposal, onPlus, hills, onPlace }: { model: RouteSearchModel; style?: RouteStyle; proposal?: RouteProposal; onPlus: () => void; hills?: (askedM: number) => StartPlaceCard[]; onPlace?: (card: StartPlaceCard) => void }) {
  const { ascent, loopChoice } = model;
  const view = ascent?.view;
  // Only while the climb is short: then there is something to choose.
  const short = proposal ? !!trayFacts(proposal, model.target).climb?.short : askedAscent(model.target) >= MIN_ASCENT_TARGET_M;
  const rows = short && style ? loopChoice?.rows ?? [] : [];
  const plus = short ? model.plus : undefined;
  const places = view?.kind === 'offer' && onPlace ? hills?.(view.from) ?? [] : [];
  if (!view && rows.length === 0 && !plus) return null;
  return (
    <div className="flex flex-col gap-1" data-climb-ask="">
      {ascent && view?.kind === 'offer' && (
        <>
          <p className="text-sm leading-snug" style={ink}>{text.climbAsk(metres(view.to), metres(view.from))}</p>
          <div className="flex gap-4">
            <TextButton tone="ink" onClick={ascent.accept}>{text.accept}</TextButton>
            <TextButton tone="dim" onClick={ascent.later}>{text.later}</TextButton>
          </div>
          {places.length > 0 && (
            <div className="flex flex-col" data-climb-places="">
              <p className="text-sm leading-snug" style={ink}>{text.climbElsewhere}</p>
              {places.map((c) => (
                <div key={c.key}>
                  <TextButton tone="ink" icon="verder" className="justify-start text-left" onClick={() => onPlace?.(c)}>{text.climbPlace(c.name, formatNumberNL(c.climbM ?? 0, 0), formatNumberNL(c.travel?.minutes ?? 0, 0), c.travel?.mode ?? 'drive')}</TextButton>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {ascent && view?.kind === 'lowered' && (
        <div className="flex items-center justify-between gap-2">
          <p role="status" className="min-w-0 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.climbLowered(metres(view.to), metres(view.from))}</p>
          <TextButton tone="ink" className="shrink-0" onClick={ascent.undo}>{text.undo}</TextButton>
        </div>
      )}
      {rows.length > 0 && (
        <div role="group" aria-label={text.climbOrDistance} className="flex flex-wrap gap-2">
          {rows.map((r) => (
            // The choice is about "Heen en weer", so a tap shows that loop.
            <span key={r.priority} className="shrink-0 whitespace-nowrap"><Chip tone="quiet" selected={r.picked && style === 'simple'} label={`${r.label}: ${r.sum}`} onClick={() => { loopChoice?.pick(r.priority); if (style !== 'simple') model.setChosen('simple'); }}>{r.label}</Chip></span>
          ))}
        </div>
      )}
      {plus && <div><TextButton tone="ink" icon="verder" onClick={onPlus}>{plus.title}</TextButton></div>}
    </div>
  );
}
