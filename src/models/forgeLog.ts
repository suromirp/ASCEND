// The course of a training in Forge as it is stored; the rules are in engine/forge/session/forgeLog/.

export const FORGE_EVENT_KINDS = ['bijgestuurd', 'doorgevoerd', 'eigen', 'onder', 'past-niet', 'spotter', 'toegevoegd', 'weggehaald', 'meegerekend'] as const;
export type ForgeEventKind = (typeof FORGE_EVENT_KINDS)[number];

/** `rir` is reps in reserve. */
export interface ForgeSetState {
  kg?: number;
  reps?: number;
  rir?: number;
}

export interface ForgeEvent {
  id: string;
  /** Milliseconds since 1970. */
  at: number;
  exerciseId: string;
  /** The name as it stood on the screen at that moment. */
  exercise: string;
  rowId: string;
  /** "1" or "2" for a work set, "W1" for a warm-up set, "1 tot 3" for a whole prescription. */
  set: string;
  kind: ForgeEventKind;
  from?: ForgeSetState;
  to?: ForgeSetState;
  /** One short sentence with the fact ("Geen gewicht van dit toestel past bij 8 tot 10 herhalingen."). */
  fact?: string;
  /** For 'doorgevoerd' the set your change came from, for 'meegerekend' the set Forge counted. */
  via?: string;
}
