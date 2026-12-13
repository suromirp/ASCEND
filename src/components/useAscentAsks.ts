// ASCEND: de gekozen verlagingen van de hoogtemeters (storage/ascentAsk.ts), gelezen en gevolgd, voor het blad
// Route, de Briefing, De avond ervoor en de kaart op Vandaag (I-399, I-402). Afwezig zolang hij leest of als de
// instelling Minder hoogtemeters voorstellen uit staat: dan telt de training zelf.
import { useEffect, useState } from 'react';
import { peekAscentAsks, readAscentAsks, subscribeAscentAsks } from '../storage/ascentAsk';
import type { AscentAsks } from '../engine/ascentAsk';
import { useAppData } from '../state/AppDataContext';
import { withTimeout } from '../utils/withTimeout';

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
