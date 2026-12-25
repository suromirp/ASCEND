// Only a really stored block brings the sheet to Opgeslagen. When the engine refuses the proposal or saving takes too
// long, the sheet stays with a line that says so.
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';

export const SAVE_TIMEOUT_MS = 15000;

export const saveFailed = (err: unknown) => (err instanceof TimeoutError
  ? 'Dit duurt langer dan verwacht. Kijk zo of het gelukt is. Zo niet, probeer het nog eens.'
  : 'Dat lukte niet. Er is niets veranderd. Probeer het zo nog eens.');

export type SaveOutcome = { saved: true } | { saved: false; note: string };

export async function saveBlock(save: () => Promise<boolean>, timeoutMs: number = SAVE_TIMEOUT_MS): Promise<SaveOutcome> {
  try {
    const ok = await withTimeout(save(), timeoutMs);
    return ok ? { saved: true } : { saved: false, note: saveFailed(undefined) };
  } catch (err) {
    return { saved: false, note: saveFailed(err) };
  }
}
