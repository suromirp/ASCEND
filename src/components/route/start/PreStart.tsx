// Before there is a map to look at: no place known yet, the first question, or storage still being read. The panel says
// it where the route stands. Behind it is a plain ground and no map, so no tile is asked for before you answered.

import { NO_PLACE_LINE } from '../../../engine/route/routeSheet';
import { Icon } from '../../core/icons';
import { RouteFirstQuestion } from '../RoutePanel';
import type { RouteSearchModel } from '../search/routeSearchModel';

export function Ground() {
  return (
    <div className="flex h-full items-start justify-center bg-bg pt-16" data-map-ground="" aria-hidden="true">
      <span style={{ color: 'var(--color-control-border)' }}><Icon name="locatie" size={40} /></span>
    </div>
  );
}

export function PreStartCard({ model, onDecline }: { model: RouteSearchModel; onDecline: () => void }) {
  if (model.stage === 'reading') return <p role="status" className="min-h-[150px]" />;
  return (
    <div className="flex min-h-[150px] shrink-0 flex-col justify-center rounded-xl border px-3 py-2" data-route-card="" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-raised)' }}>
      {model.stage === 'first-question'
        ? <RouteFirstQuestion model={model} onDecline={onDecline} />
        : <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{NO_PLACE_LINE}</p>}
    </div>
  );
}
