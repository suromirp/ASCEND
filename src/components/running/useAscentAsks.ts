// The chosen lowerings of climb, read and followed, for the route sheet, the Briefing, "De avond ervoor" and
// the card on Vandaag. Absent while reading or when the setting is off: then the training counts.
import { useEffect, useState } from 'react';
import { peekAscentAsks, readAscentAsks, subscribeAscentAsks } from '../../storage/running/ascentAsk';
import type { AscentAsks } from '../../engine/running/ascentAsk';
import { useAppData } from '../../state/AppDataContext';
import { withTimeout } from '../../utils/withTimeout';

const READ_LIMIT_MS = 3000;

export function useAscentAsks(): AscentAsks | undefined {
  const { settings } = useAppData();
  const [asks, setAsks] = useState(() => peekAscentAsks());
  useEffect(() => {
    let alive = true;
    void withTimeout(readAscentAsks(), READ_LIMIT_MS).then((m) => alive && setAsks(m), () => undefined);
    const stop = subscribeAscentAsks(() => setAsks(peekAscentAsks()));
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return settings.routeAscentAsk !== false ? asks : undefined;
}
