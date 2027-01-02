// How you go over the hill at the start. Your last choice is kept and shows first next time.
import { useState } from 'react';
import { resolveHillKind } from '../../../engine/route/hillChoice';
import type { HillKind } from '../../../models/route';
import { useAppData } from '../../../state/AppDataContext';

export function useHillKind(): { hillKind: HillKind; takeHill: (kind: HillKind) => void } {
  const { settings, updateSettings } = useAppData();
  const [picked, setPicked] = useState<HillKind | undefined>();
  const takeHill = (kind: HillKind) => {
    setPicked(kind);
    void updateSettings({ routeHillKind: kind }).catch(() => undefined);
  };
  return { hillKind: picked ?? resolveHillKind(settings.routeHillKind), takeHill };
}
