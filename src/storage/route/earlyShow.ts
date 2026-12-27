// The first loop goes to the screen while the search runs: one that needs nothing more at once, any real loop of about
// the right length once you have waited long enough. Only of the kind that comes first, and only once. After Langer or
// Korter `accept` keeps every loop away that does not make the step.

import { SHOW_ANY_AFTER_MS, partialPlans, roughlyRight } from '../../engine/route/earlyLoop';
import type { RoutePlans } from '../../engine/route/planner/planInput';
import type { RouteProposal, RouteStyle, RouteTarget } from '../../models/route';

export function earlyShow(named: RouteStyle | undefined, target: RouteTarget, onPartial: ((plans: RoutePlans) => void) | undefined, stopped: () => boolean, accept?: (proposal: RouteProposal) => boolean) {
  let shown: { style: RouteStyle; proposal: RouteProposal } | undefined;
  let held: RouteProposal | undefined;
  let late = false;
  let over = false;
  const show = (proposal: RouteProposal) => {
    if (shown || over || !named || !onPartial || stopped()) return;
    shown = { style: named, proposal };
    onPartial(partialPlans(named, proposal));
  };
  const timer = onPartial && named ? setTimeout(() => {
    late = true;
    if (held) show(held);
  }, SHOW_ANY_AFTER_MS) : undefined;
  return {
    onLoop(style: RouteStyle, proposal: RouteProposal, fits: boolean) {
      if (style !== named || shown || !roughlyRight(proposal, target) || (accept && !accept(proposal))) return;
      held = proposal;
      if (fits || late) show(proposal);
    },
    shown: () => shown,
    done() {
      over = true;
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}
