// Whether back leads to the training after a jump to the settings. Only the back button (POP) after a visit to the
// Forge settings opens it, once; every other way out of the settings clears it.

export interface ReturnInput {
  /** There is a way back and it has not expired. */
  pending: boolean;
  /** The Forge page in the settings was visited since the way back exists. */
  seen: boolean;
  onSettings: boolean;
  type: 'POP' | 'PUSH' | 'REPLACE';
}

export function decideReturn(i: ReturnInput): { seen: boolean; action: 'openen' | 'wissen' | 'niets' } {
  if (!i.pending) return { seen: false, action: 'niets' };
  if (i.onSettings) return { seen: true, action: 'niets' };
  if (!i.seen) return { seen: false, action: 'niets' };
  return { seen: false, action: i.type === 'POP' ? 'openen' : 'wissen' };
}
