// The way to a place you travel to, as the main button: getting there comes first, in the maps app of the phone. The
// start screen and the Briefing draw the same one.

import { Icon } from '../../core/icons';
import { routeStartText as text } from '../../../text/routeStart';
import type { useStartPlaces } from './useStartPlaces';
import { TRAVEL_ICON } from './useStartPlaces';

export function AwayLink({ away }: { away: NonNullable<ReturnType<typeof useStartPlaces>['away']> }) {
  return (
    <a href={away.url} target="_blank" rel="noopener noreferrer" className="mx-primary flex min-h-[52px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-3 text-base font-semibold active:opacity-80" style={{ background: 'var(--color-action-fill)', color: 'var(--color-on-action)' }}>
      <Icon name={TRAVEL_ICON[away.mode]} size={20} />{text.go[away.mode]}
    </a>
  );
}
