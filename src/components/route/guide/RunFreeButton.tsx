import { useEffect, useState, type ReactNode } from 'react';
import { routeCues } from '../../../integrations/routeCues';
import { openFreeRun } from '../../../state/guidedRun';
import { guideText } from '../../../text/guide';
import { PrimaryButton } from '../../core/ui';

/** Running without a route, with `beside` next to it. `otherwise` stands there alone outside the Android app, and in an app that cannot do it. */
export function RunFreeButton({ templateId, sessionId, beside, otherwise }: { templateId: string; sessionId?: string; beside: ReactNode; otherwise: ReactNode }) {
  const [can, setCan] = useState(false);
  useEffect(() => {
    const phone = routeCues();
    if (!phone || phone === 'missing') return;
    let gone = false;
    phone.check().then(({ freeRun }) => !gone && setCan(freeRun === true), () => undefined);
    return () => {
      gone = true;
    };
  }, []);
  return can ? <><PrimaryButton fullWidth={false} onClick={() => openFreeRun(templateId, sessionId)}>{guideText.free.open}</PrimaryButton>{beside}</> : otherwise;
}
