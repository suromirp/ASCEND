// Your choice to do this kind of training without a route: shown at once and stored behind it. When storing fails the
// choice holds for this Briefing and one line says that it will not be remembered, with `retry` to store it again.

import { useState } from 'react';
import { isWithoutRoute, setWithoutRoute } from '../../../engine/route/withoutRoute';
import { useAppData } from '../../../state/AppDataContext';
import { briefingText as text } from '../../../text/briefing';
import { withTimeout } from '../../../utils/withTimeout';

const SAVE_LIMIT_MS = 5000;

export function useWithoutRoute(templateId: string) {
  const { settings, updateSettings } = useAppData();
  const [now, setNow] = useState<{ templateId: string; on: boolean }>();
  const [failed, setFailed] = useState<string>();
  const on = now?.templateId === templateId ? now.on : isWithoutRoute(settings.withoutRoute, templateId);

  function choose(next: boolean) {
    // Against what the screen shows and not what is stored: a first tap may still be on its way there. After a failure
    // the same choice is stored again.
    if (next === on && failed !== templateId) return;
    setNow({ templateId, on: next });
    setFailed(undefined);
    void withTimeout(updateSettings({ withoutRoute: setWithoutRoute(settings.withoutRoute, templateId, next) }), SAVE_LIMIT_MS).catch(() => setFailed(templateId));
  }

  return { on, choose, retry: () => choose(on), failLine: failed === templateId ? text.without.notKept : undefined };
}
