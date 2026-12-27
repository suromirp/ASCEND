// After "Andere route" the search can answer with the loop you already keep. The other kind of route then shows when it
// is already there; else one line says this is the route you kept. No search runs that you did not tap.

import { useEffect, useRef } from 'react';
import { sameAsKept } from '../../../engine/route/sessionRoute';
import type { RouteSearchModel } from '../search/routeSearchModel';
import type { KeptUi } from './KeptRoute';

export function useAnotherThanKept(model: RouteSearchModel, kept: KeptUi | undefined): boolean {
  const moved = useRef(false);
  const shown = model.pickedOutcome?.ok ? model.pickedOutcome.proposal : undefined;
  const same = !!kept?.changing && model.stage === 'plans' && !model.more && !!shown && sameAsKept(shown, kept.route);
  const next = same ? model.okStyles.find((s) => s !== model.picked) : undefined;
  useEffect(() => {
    if (!kept?.changing) moved.current = false;
    // Once per "Andere route": after that the choice is yours.
    else if (!moved.current && next) {
      moved.current = true;
      model.setChosen(next);
    }
  });
  return same && !next;
}
