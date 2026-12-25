import { routeCues } from '../../../integrations/routeCues';
import { forgetRunningLine } from '../../../state/guidedRun';
import { withTimeout } from '../../../utils/withTimeout';

const STOP_MS = 5_000;

/** False when the phone did not answer: then the cues may still go on, and the line stays kept. */
export async function stopRun(): Promise<boolean> {
  const phone = routeCues();
  try {
    if (phone && phone !== 'missing') await withTimeout(phone.stop(), STOP_MS);
  } catch {
    return false;
  }
  forgetRunningLine();
  return true;
}
