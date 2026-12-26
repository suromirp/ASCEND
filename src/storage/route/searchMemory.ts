// The loops of this visit (engine/route/searchMemory.ts). Memory only: they carry exact points, so closing the app
// forgets them, and wiping the start point does too.

import { recallSearch, rememberSearch, worthRemembering, type RememberedSearch } from '../../engine/route/searchMemory';
import type { RoutePlans } from '../../engine/route/planner/planInput';
import type { RoutePoint } from '../../models/route';

let list: RememberedSearch[] = [];

export const rememberedPlans = (question: string, at: RoutePoint): RoutePlans | undefined => recallSearch(list, question, at);

export function keepSearch(question: string, at: RoutePoint, plans: RoutePlans): void {
  if (worthRemembering(plans)) list = rememberSearch(list, { question, at, plans });
}

export function forgetSearches(): void {
  list = [];
}
