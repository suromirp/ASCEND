// ASCEND: de gekozen verlagingen van de hoogtemeters (storage/ascentAsk.ts), gelezen en gevolgd, voor het blad
// Route, de Briefing en De avond ervoor (I-399, I-402). Zonder lezing: afwezig, dan telt de training zelf.
import { useEffect, useState } from 'react';
import { peekAscentAsks, readAscentAsks, subscribeAscentAsks } from '../storage/ascentAsk';
import type { AscentAsks } from '../engine/ascentAsk';
import { withTimeout } from '../utils/withTimeout';

const READ_LIMIT_MS = 4000;

export function useAscentAsks(): AscentAsks | undefined {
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
  return asks;
}
