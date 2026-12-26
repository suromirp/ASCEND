// After "Andere route" the search can answer with the loop you already keep. Then the screen shows another one at once:
// the other kind of route, or else another loop of the same kind. Once per tap.

import { useEffect, useRef } from 'react';
import { sameAsKept } from '../../../engine/route/sessionRoute';
import type { RouteSearchModel } from '../search/routeSearchModel';
import type { KeptUi } from './KeptRoute';

export function useAnotherThanKept(model: RouteSearchModel, kept: KeptUi | undefined) {
  const moved = useRef(false);
  useEffect(() => {
    if (!kept?.changing) {
      moved.current = false;
      return;
    }
    const shown = model.pickedOutcome?.ok ? model.pickedOutcome.proposal : undefined;
    if (moved.current || model.stage !== 'plans' || model.more || !shown) return;
    moved.current = true;
    if (!sameAsKept(shown, kept.route)) return;
    const next = model.okStyles.find((s) => s !== model.picked);
    if (next) model.setChosen(next);
    else if (model.other.available) model.other.pick('otherSide');
  });
}
