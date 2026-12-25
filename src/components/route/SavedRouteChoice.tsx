// The saved route at the proposed place as one tap row under the advice line: line shape and
// numbers, the name only in the aria-label. A tap picks it for this training without a search.

import type { SavedRoute } from '../../models/place';
import { routeFactsLine } from '../../engine/route/placeRoutes';
import { Icon } from '../core/icons';
import { RouteShape } from './RouteShape';

export function SavedRouteChoice({ route, disabled, onChoose }: { route: SavedRoute; disabled?: boolean; onChoose: () => void }) {
  return (
    <button
      type="button"
      data-saved-route-choice=""
      disabled={disabled}
      onClick={onChoose}
      aria-label={`${route.name} kiezen voor deze training`}
      className="mt-2 flex min-h-11 w-full items-center gap-3 rounded-xl border p-2 text-left"
      style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-card)' }}
    >
      <RouteShape points={route.points} />
      <span className="min-w-0 flex-1 text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{routeFactsLine(route)}</span>
      <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }} aria-hidden><Icon name="verder" size={16} /></span>
    </button>
  );
}
