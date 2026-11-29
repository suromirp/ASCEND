// ASCEND: onder de adviesregel van de Briefing de bewaarde route bij de voorgestelde plek, als één tikrij: de
// lijnvorm, de naam en de getallen. Een tik kiest hem voor deze training (geen zoektocht); daarna staat het
// Route-blok met de bewaarde route en de knop naar Garmin Connect. Rendert alleen.

import type { SavedRoute } from '../models/place';
import { routeAscentText } from '../engine/placeRoutes';
import { Icon } from './icons';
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
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm" style={{ color: 'var(--color-ink)' }}>{route.name}</span>
        <span className="block text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{routeAscentText(route)}</span>
      </span>
      <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }} aria-hidden><Icon name="verder" size={16} /></span>
    </button>
  );
}
