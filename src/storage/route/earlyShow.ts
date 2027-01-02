// The first loop goes to the screen while the search runs: one that needs nothing more at once, any real loop of about
// the right length once you have waited long enough. Only of the kind that comes first, and only once. After Langer or
// Korter `accept` keeps every loop away that does not make the step. A route over the hill you start at comes first too,
// unless you chose a kind yourself (`own`).

import { SHOW_ANY_AFTER_MS, partialPlans, roughlyRight } from '../../engine/route/earlyLoop';
import type { RoutePlans } from '../../engine/route/planner/planInput';
import type { RouteProposal, RouteStyle, RouteTarget } from '../../models/route';

export function earlyShow(named: RouteStyle | undefined, target: RouteTarget, onPartial: ((plans: RoutePlans) => void) | undefined, stopped: () => boolean, accept?: (proposal: RouteProposal) => boolean, own = false) {
  let shown: { style: RouteStyle; proposal: RouteProposal } | undefined;
  let held: { style: RouteStyle; proposal: RouteProposal } | undefined;
  let hill: RoutePlans['hill'];
  let late = false;
  const partial = (loop: { style: RouteStyle; proposal: RouteProposal }): RoutePlans => ({ ...partialPlans(loop.style, loop.proposal), ...(hill && loop.proposal.hill ? { hill } : {}) });
  let over = false;
  const show = (loop: { style: RouteStyle; proposal: RouteProposal }) => {
    if (shown || over || !named || !onPartial || stopped()) return;
    shown = loop;
    onPartial(partial(loop));
  };
  const timer = onPartial && named ? setTimeout(() => {
    late = true;
    if (held) show(held);
  }, SHOW_ANY_AFTER_MS) : undefined;
  return {
    onLoop(style: RouteStyle, proposal: RouteProposal, fits: boolean) {
      if ((style !== named && (own || !proposal.hill)) || shown || !roughlyRight(proposal, target) || (accept && !accept(proposal))) return;
      held = { style, proposal };
      if (fits || late) show(held);
    },
    // Both routes over the hill, a moment before one of them is heard of.
    onHill(both: NonNullable<RoutePlans['hill']>) {
      hill = both;
    },
    shown: () => shown,
    plans: () => shown && partial(shown),
    done() {
      over = true;
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}
