// Your choice to do this kind of training without a route: shown at once and stored behind it. When storing fails the
// choice holds for this Briefing and one line says that it will not be remembered.

import { useState } from 'react';
import { isWithoutRoute, setWithoutRoute } from '../../../engine/route/withoutRoute';
import { useAppData } from '../../../state/AppDataContext';
import { briefingText as text } from '../../../text/briefing';
import { withTimeout } from '../../../utils/withTimeout';

const SAVE_LIMIT_MS = 5000;

export function useWithoutRoute(templateId: string) {
  const { settings, updateSettings } = useAppData();
  const stored = isWithoutRoute(settings.withoutRoute, templateId);
  const [now, setNow] = useState<{ templateId: string; on: boolean }>();
  const [failLine, setFailLine] = useState<string>();
  const on = now?.templateId === templateId ? now.on : stored;

  function choose(next: boolean) {
    setNow({ templateId, on: next });
    setFailLine(undefined);
    if (next === stored) return;
    void withTimeout(updateSettings({ withoutRoute: setWithoutRoute(settings.withoutRoute, templateId, next) }), SAVE_LIMIT_MS).catch(() => setFailLine(text.without.notKept));
  }

  /** Only on this screen, as long as you look at the map; `choose` or `lookedAround` ends it. */
  const lookAround = () => setNow({ templateId, on: false });
  const lookedAround = () => setNow(undefined);

  return { on, stored, failLine, choose, lookAround, lookedAround };
}
