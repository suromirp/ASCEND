// ASCEND: opslaan vanuit het blad Krachtblok met een tijdsgrens en een eerlijke uitkomst
// (docs/onderhoud/2026-12-04-krachtblok-fix-ontwerp.md, E9). Alleen een echt "opgeslagen" brengt het blad naar de
// stap Opgeslagen; weigert de motor het voorstel of duurt het te lang, dan blijft het blad staan met een regel.
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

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
