// ASCEND: de sportschool wisselen tijdens een lopende krachttraining (I-415). Pure; geen React, geen opslag.
// Besluit: docs/beslissingen/2026-12-13-sportschool-van-een-log-corrigeren.md.
//
// Het veiligste gedrag: wat je deed blijft staan, wat je nog niet deed rekent opnieuw met de nieuwe sportschool.
// Alleen een oefening op een toestel (`gymBound`: kabel, gewichtstapel, machine met schijven) hangt aan de sportschool;
// een stang, dumbbells of eigen gewicht blijven precies zoals ze waren, ook de bijsturing van Forge erin.
//
// Per toestel:
// - Elke set die je afvinkte, zelf aanpaste of zelf toevoegde blijft zoals hij is; de andere sets krijgen de
//   voorgeschreven waarden van nu, mits het plan van nu dezelfde sets heeft (zelfde aantal, zelfde soort). Ze houden
//   hun id, zodat de set die aan de beurt is dezelfde blijft.
// - Heb je sets toegevoegd, weggehaald of de oefening geruild, dan past het plan niet meer op de rijen: die oefening
//   blijft zoals hij is en staat in `kept`, zodat het scherm dat kan zeggen.
//
// De sportschool van het log is niet iets wat hier gebeurt: Afronden leest de actieve sportschool op dat moment.

import { exerciseById } from '../data/exercises';
import { isCalibrationRow } from './calibration';
import { gymBound } from './gymDevice';
import { isOwnRow } from './forgeRows';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout';

// Een set die van jou is: afgevinkt (ooit), zelf aangepast, of zelf toegevoegd (de ijkset van Forge niet).
const mine = (r: WorkoutRow): boolean => r.done || !!r.edited || r.firstDoneAt !== undefined || (isOwnRow(r) && !isCalibrationRow(r));

export interface Regym {
  workout: WorkoutExercise[];
  // De plekken van oefeningen die niet opnieuw rekenden omdat jij er sets aan veranderde.
  kept: string[];
}

export function regymWorkout(current: readonly WorkoutExercise[], fresh: readonly WorkoutExercise[]): Regym {
  const kept: string[] = [];
  const workout = current.map((c) => {
    const f = fresh.find((x) => x.slot === c.slot);
    if (!f || f.exerciseId !== c.exerciseId || !gymBound(exerciseById(c.exerciseId))) return c;
    const sameShape = c.rows.length === f.rows.length && c.rows.every((r, i) => r.kind === f.rows[i].kind);
    if (c.swappedFrom || (c.dropped?.length ?? 0) > 0 || !sameShape) {
      kept.push(c.slot);
      return c;
    }
    // De rijen houden hun id: de set die aan de beurt is en wat open staat blijft dezelfde.
    const rows = c.rows.map((r, i) => (mine(r) ? r : { ...f.rows[i], id: r.id }));
    // Wat het toestel in deze sportschool zegt hoort bij het plan van nu; de rest van de oefening blijft de jouwe.
    return { ...c, rows, usedKg: f.usedKg, reason: f.reason, notice: f.notice, previous: f.previous, trainings: f.trainings, gymLine: f.gymLine, strengthKg: f.strengthKg, fatiguePerSet: f.fatiguePerSet, fatigueAfterHard: f.fatigueAfterHard, raise: undefined };
  });
  return { workout, kept };
}

// De zin die zegt wat een wissel tijdens de training doet. `started`: er is al iets afgevinkt.
export function gymSwitchLine(started: boolean, name?: string): string {
  if (!started) return 'Forge rekent de toestellen met wat je in die sportschool deed.';
  return name
    ? `Je gedane sets blijven staan. Wat je nog niet deed rekent opnieuw met ${name}, en dit log hoort bij ${name}.`
    : 'Je gedane sets blijven staan. Wat je nog niet deed rekent opnieuw met de nieuwe sportschool, en dit log hoort bij die sportschool.';
}
