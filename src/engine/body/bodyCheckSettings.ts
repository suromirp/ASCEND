/**
 * When the card "Hoe voelt je lijf?" comes: with a reason, also without one on the day of the week review, or never.
 * Apart from bodyCheck.ts, so that the settings do not load the whole list of spots.
 */
export type BodyCheckMode = 'reden' | 'elke-week' | 'uit';

const BODY_CHECK_MODES: BodyCheckMode[] = ['reden', 'elke-week', 'uit'];
const DEFAULT_BODY_CHECK: BodyCheckMode = 'reden';

/** Reads defensively: a backup can come from an older or damaged version. */
export function resolveBodyCheck(raw: { bodyCheck?: unknown } | undefined | null): BodyCheckMode {
  return BODY_CHECK_MODES.find((m) => m === raw?.bodyCheck) ?? DEFAULT_BODY_CHECK;
}
