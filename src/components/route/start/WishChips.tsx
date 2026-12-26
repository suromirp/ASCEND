// What else you can want of the loop, as quiet chips in the open panel: along water, more green, more unpaved, the
// other way round, a direction, and back from a point you put it past.

import { LOOP_KINDS } from '../../../engine/route/routeOtherLoop';
import { routeStartText as text } from '../../../text/routeStart';
import { routeWayText } from '../../../text/routeWay';
import { Chip } from '../../core/ui';
import type { RouteSearchModel } from '../search/routeSearchModel';

const DIRECTIONS = ['north', 'east', 'south', 'west'] as const;

export function WishChips({ model }: { model: RouteSearchModel }) {
  const { other } = model;
  const chip = (key: string, label: string, onClick: () => void) => <span key={key} className="shrink-0 whitespace-nowrap"><Chip tone="quiet" onClick={onClick}>{label}</Chip></span>;
  return (
    <div role="group" aria-label={text.wishes} className="flex flex-wrap gap-2">
      {other.available && LOOP_KINDS.map((k) => chip(k, text.wish[k], () => other.pick(k)))}
      {model.canReverse && chip('reverse', text.wish.reverse, model.reverse)}
      {other.available && DIRECTIONS.map((d) => chip(d, routeWayText.other[d], () => other.pick(d)))}
      {other.viaActive && chip('noVia', text.noVia, other.clearVia)}
    </div>
  );
}
