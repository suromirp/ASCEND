import type { TrekShelter } from '../../../engine/route/trekShelter';

// What a tap on the shelter question does. "Klopt" stores the answer at once; "Tent" and "Beide"
// only start the proposal and store when the outcome is in (Akkoord or "Liever niet"). If the
// proposal fails or goes stale the question stays. The goal itself only changes through the
// accepted proposal.
export interface ShelterCheckDeps {
  recordAsked: () => void;
  choose: (shelter: TrekShelter, outcome: { onStored: () => void; onDeclined: () => void }) => Promise<void> | void;
}

export function answerShelterCheck(answer: TrekShelter | 'klopt', deps: ShelterCheckDeps): void {
  if (answer === 'klopt') {
    deps.recordAsked();
    return;
  }
  void deps.choose(answer, { onStored: deps.recordAsked, onDeclined: deps.recordAsked });
}
