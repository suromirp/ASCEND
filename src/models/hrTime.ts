// ASCEND: de tijd per hartslag van een training, voor de zonebalk als uitslag (spoor 9,
// engine/hrTime.ts, docs/beslissingen/2026-11-29-tijd-per-zone.md).
//
// Zonder zones: welke slag in welke zone valt, wordt pas bij het lezen bepaald, zodat een nieuwe
// drempel geen herberekening vraagt. Uit de volledige reeks bewaard op het log als
// `SessionLog.hrTime`, zoals `runDetail`: afgeleid, optioneel, één keer toegevoegd en gebonden aan
// de totalen waarvoor het gelezen is. Een gemeten getal verandert nooit.

export interface HrTime {
  version: 1;
  // De totalen van het log waarvoor het gelezen is (de vingerafdruk).
  wholeKm: number;
  wholeMinutes: number;
  builtAt: string;
  // [bpm, seconden], oplopend naar bpm, hele slagen, elke bpm één keer.
  bins: [number, number][];
  // Hoe lang één meetpunt hoogstens telde (instelling Gat in je hartslag); afwezig is 10 s.
  maxStepSec?: number;
}
