// What else you can want of the loop, as quiet chips in the open panel: along water, more green, more unpaved, a
// direction (the four fold behind "Richting") and the same loop the other way round ("Andersom", no new search). Never
// more than two rows: the way back from a point you put it past stands under them, not among them. "Andere route" of
// the card searches another loop.

import { useState } from 'react';
import { LOOP_KINDS } from '../../../engine/route/routeOtherLoop';
import { routeStartText as text } from '../../../text/routeStart';
import { routeWayText } from '../../../text/routeWay';
import { Chip } from '../../core/ui';
import type { RouteSearchModel } from '../search/routeSearchModel';

const DIRECTIONS = ['north', 'east', 'south', 'west'] as const;

export function WishChips({ model }: { model: RouteSearchModel }) {
  const { other } = model;
  const [direction, setDirection] = useState(false);
  const chip = (key: string, label: string, onClick: () => void, selected?: boolean) => <span key={key} className="shrink-0 whitespace-nowrap"><Chip tone="quiet" {...(selected === undefined ? {} : { selected })} onClick={onClick}>{label}</Chip></span>;
  // Slimmer chips, and "Richting" before the longest word: five of them fit in two rows on the narrowest phone.
  return (
    <div role="group" aria-label={text.wishes} className="flex flex-wrap gap-2 empty:hidden [&_.st-chip]:!px-3">
      {other.available && !direction && LOOP_KINDS.slice(0, 2).map((k) => chip(k, text.wish[k], () => other.pick(k)))}
      {other.available && chip('direction', text.wish.direction, () => setDirection((open) => !open), direction)}
      {other.available && !direction && LOOP_KINDS.slice(2).map((k) => chip(k, text.wish[k], () => other.pick(k)))}
      {other.available && direction && DIRECTIONS.map((d) => chip(d, routeWayText.other[d], () => other.pick(d)))}
      {model.canReverse && !model.more && chip('reverse', text.wish.reverse, model.reverse)}
    </div>
  );
}
