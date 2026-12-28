// Before there is a map to look at: no place known yet, the first question, or storage still being read. The panel says
// it where the route stands. Behind it is a plain ground and no map, so no tile is asked for before you answered.

import { useState } from 'react';
import { NO_PLACE_LINE } from '../../../engine/route/routeSheet';
import type { FoundPlace } from '../../../engine/route/placeSearch';
import { useAppData } from '../../../state/AppDataContext';
import { routeStartText as text } from '../../../text/routeStart';
import { routeWayText } from '../../../text/routeWay';
import { withTimeout } from '../../../utils/withTimeout';
import { SecondaryButton } from '../../core/ui';
import { NewPlaceSheet } from '../NewPlaceSheet';
import { Icon } from '../../core/icons';
import { FirstQuestion } from './FirstQuestion';
import type { RouteSearchModel } from '../search/routeSearchModel';

const SAVE_LIMIT_MS = 4000;

export function Ground() {
  return (
    <div className="flex h-full items-start justify-center bg-bg pt-16" data-map-ground="" aria-hidden="true">
      <span style={{ color: 'var(--color-control-border)' }}><Icon name="locatie" size={40} /></span>
    </div>
  );
}

export function PreStartCard({ model, onDecline, onWithout }: { model: RouteSearchModel; onDecline: () => void; onWithout?: () => void }) {
  const { updateSettings } = useAppData();
  // The place you live, the same one the weather uses: set right here, without leaving the screen.
  const [choosing, setChoosing] = useState(false);
  const [failed, setFailed] = useState(false);
  async function set(found: FoundPlace) {
    setFailed(false);
    const ok = await withTimeout(updateSettings({ homeLocation: { name: found.name, lat: found.lat, lon: found.lon } }), SAVE_LIMIT_MS).then(() => true, () => false);
    setFailed(!ok);
  }
  if (model.stage === 'reading') return <p role="status" className="min-h-[150px]" />;
  return (
    <div className="flex min-h-[150px] shrink-0 flex-col justify-center rounded-xl border px-3 py-2" data-route-card="" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-raised)' }}>
      {model.stage === 'first-question'
        ? <FirstQuestion model={model} onDecline={onDecline} {...(onWithout ? { onWithout } : {})} />
        : (
          <div className="flex flex-col gap-2">
            <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{NO_PLACE_LINE}</p>
            <div className="flex"><SecondaryButton tone="ink" onClick={() => setChoosing(true)}>{text.choosePlace}</SecondaryButton></div>
            {failed && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{routeWayText.map.keepFailed}</p>}
            {choosing && <NewPlaceSheet onPick={(found) => void set(found)} onClose={() => setChoosing(false)} />}
          </div>
        )}
    </div>
  );
}
