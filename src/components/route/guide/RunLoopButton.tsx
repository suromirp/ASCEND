import { routeCues } from '../../../integrations/routeCues';
import type { RoutePoint } from '../../../models/route';
import { openGuidedRun } from '../../../state/guidedRun';
import { guideText } from '../../../text/guide';
import { SecondaryButton } from '../../core/ui';
import { TextLink } from '../../core/TextButton';

/** Only in the Android app. With `telling` an app from before this part says where the new one is; one place is enough. */
export function RunLoopButton({ points, templateId, hold, telling = false }: { points: readonly RoutePoint[]; templateId?: string; hold?: () => void; telling?: boolean }) {
  const cues = routeCues();
  if (cues === null || points.length < 2) return null;
  if (cues === 'missing') return !telling ? null : <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{guideText.needsApp} {__RELEASES_URL__ && <TextLink href={__RELEASES_URL__}>{guideText.getApp}</TextLink>}</p>;
  return <SecondaryButton className="w-full" onClick={() => { hold?.(); openGuidedRun(points, templateId); }}>{guideText.open}</SecondaryButton>;
}
