// ASCEND: "Dit was eigenlijk", een oefening in een krachtlog die achteraf een andere bleek (I-235, de zesde
// uitzondering op append-only, docs/beslissingen/2026-12-01-dit-was-eigenlijk.md). Puur: geen React, geen opslag.
//
// De correctie is een laag over het log: `strengthData` blijft zoals het was. Elke berekening leest de oefeningen
// van een log via `effectiveStrengthData`; die zet bij een geldige correctie de nieuwe oefening (id en naam uit
// de lijst) op die plek. Zonder geldige correctie geeft hij precies dezelfde array terug (zelfde referentie), zodat
// golden scenario's, memo's en sleutels gelijk blijven.
//
// Een correctie geldt alleen als de vingerafdruk klopt: op `entryIndex` staat nog `wasExerciseId`, en de nieuwe
// oefening staat in de lijst. MacroFactor-overname, Terugzetten of aanvullen kunnen `strengthData` vervangen;
// dan wordt de correctie zonder fout genegeerd en blijft ze terug te zetten.
//
// Bewust rauw (nooit via deze laag): het verloop in Forge (`forgeLog`), de MacroFactor-routes die het bestand
// tegen het log houden, het terugzetten van handwerk (`watchAlign.ts#restoreManual`), de importschoonmaak en de
// gehaalde stappen van het doel Vaardigheid (`skillGoal.ts#newSkillStepProgress`): die worden blijvend bewaard,
// en een correctie mag niets blijvends achterlaten dat Terugzetten niet weghaalt.

import { exerciseById } from '../data/exercises';
import { FAMILY, FAMILY_ONLY } from '../data/exerciseFamilies';
import type { Exercise } from '../models/exercise';
import type { ExerciseCorrection, ExerciseSetLog, SessionLog } from '../models/training';

type Corrected = Pick<SessionLog, 'strengthData' | 'exerciseCorrections'>;

// De correctie die op een plek geldt: vingerafdruk klopt en de nieuwe oefening bestaat.
function validAt(data: readonly ExerciseSetLog[], c: ExerciseCorrection | undefined): Exercise | undefined {
  if (!c || !Number.isInteger(c.entryIndex) || c.entryIndex < 0 || c.entryIndex >= data.length) return undefined;
  const entry = data[c.entryIndex];
  if (!entry || entry.exerciseId !== c.wasExerciseId || c.nowExerciseId === c.wasExerciseId) return undefined;
  return exerciseById(c.nowExerciseId);
}

// De oefeningen van een log zoals ze gelden. Zonder geldige correctie: dezelfde array.
export function effectiveStrengthData<T extends Corrected>(log: T): T['strengthData'] {
  const data = log.strengthData;
  const list = log.exerciseCorrections;
  if (!Array.isArray(data) || !Array.isArray(list) || list.length === 0) return data;
  let out: ExerciseSetLog[] | undefined;
  for (const c of list) {
    const now = validAt(data, c);
    if (!now) continue;
    out ??= [...data];
    out[c.entryIndex] = { ...data[c.entryIndex], exerciseId: now.id, exerciseName: now.name };
  }
  return out ?? data;
}

// Het log met de oefeningen zoals ze gelden. Zonder geldige correctie: hetzelfde object.
export function withEffectiveStrength<T extends Corrected>(log: T): T {
  const data = effectiveStrengthData(log);
  return data === log.strengthData ? log : { ...log, strengthData: data };
}

// Een lijst logs met de oefeningen zoals ze gelden. Verandert er niets, dan dezelfde array.
export function withEffectiveStrengthAll<T extends Corrected>(logs: readonly T[]): readonly T[] {
  let out: T[] | undefined;
  logs.forEach((log, i) => {
    const next = withEffectiveStrength(log);
    if (next === log) return;
    out ??= [...logs];
    out[i] = next;
  });
  return out ?? logs;
}

// Een kleine vingerafdruk van de geldige correcties, voor sleutels die zeggen of iets opnieuw moet.
export function correctionKey(log: Corrected): string {
  const data = log.strengthData;
  if (!Array.isArray(data) || !Array.isArray(log.exerciseCorrections)) return '';
  return log.exerciseCorrections.filter((c) => !!validAt(data, c)).map((c) => `${c.entryIndex}>${c.nowExerciseId}`).join(',');
}

export interface ShownCorrection {
  correction: ExerciseCorrection;
  // De naam zoals hij in het log stond, en de naam die nu geldt.
  wasName: string;
  nowName: string;
}

// Wat het blad van een log toont: per geldige correctie "was X".
export function shownCorrections(log: Corrected): ShownCorrection[] {
  const data = log.strengthData;
  if (!Array.isArray(data) || !Array.isArray(log.exerciseCorrections)) return [];
  const out: ShownCorrection[] = [];
  for (const c of log.exerciseCorrections) {
    const now = validAt(data, c);
    if (!now) continue;
    const raw = data[c.entryIndex];
    out.push({ correction: c, wasName: exerciseById(raw.exerciseId)?.name ?? raw.exerciseName, nowName: now.name });
  }
  return out.sort((a, b) => a.correction.entryIndex - b.correction.entryIndex);
}

// Correcties die in het log staan maar niet meer gelden (de vingerafdruk klopt niet meer, bijvoorbeeld na een
// MacroFactor-overname, of de oefening bestaat niet meer): het blad toont ze met "Geldt niet meer" en Terugzetten.
export function staleCorrections(log: Corrected): ShownCorrection[] {
  const data = log.strengthData;
  if (!Array.isArray(data) || !Array.isArray(log.exerciseCorrections)) return [];
  const out: ShownCorrection[] = [];
  for (const c of log.exerciseCorrections) {
    if (validAt(data, c)) continue;
    out.push({ correction: c, wasName: exerciseById(c.wasExerciseId)?.name ?? c.wasExerciseId, nowName: exerciseById(c.nowExerciseId)?.name ?? c.nowExerciseId });
  }
  return out.sort((a, b) => a.correction.entryIndex - b.correction.entryIndex);
}

// Een nieuwe correctie op een plek. Een eerdere correctie op die plek gaat eruit (opnieuw corrigeren is
// terugzetten plus nieuw). Terug naar de oefening die er echt staat is geen correctie: gebruik dan
// undoExerciseCorrection. Geeft undefined als het niet kan (plek bestaat niet, onbekende oefening, niets veranderd).
export function correctExercise(log: SessionLog, entryIndex: number, nowExerciseId: string, at: string): SessionLog | undefined {
  const data = log.strengthData;
  if (!Array.isArray(data) || !Number.isInteger(entryIndex) || entryIndex < 0 || entryIndex >= data.length) return undefined;
  const entry = data[entryIndex];
  if (!entry || typeof entry.exerciseId !== 'string' || entry.exerciseId === '' || entry.exerciseId === nowExerciseId) return undefined;
  if (!exerciseById(nowExerciseId)) return undefined;
  const others = (log.exerciseCorrections ?? []).filter((c) => c.entryIndex !== entryIndex);
  const correction: ExerciseCorrection = { entryIndex, wasExerciseId: entry.exerciseId, nowExerciseId, at };
  return { ...log, exerciseCorrections: [...others, correction].sort((a, b) => a.entryIndex - b.entryIndex) };
}

// Terugzetten: haalt precies deze correctie weg (plek en moment), niets anders. Zonder correcties blijft het veld
// weg, zoals bij een log dat er nooit een had. Geeft undefined als die correctie er niet (meer) staat.
export function undoExerciseCorrection(log: SessionLog, entryIndex: number, at: string): SessionLog | undefined {
  const list = log.exerciseCorrections ?? [];
  const rest = list.filter((c) => !(c.entryIndex === entryIndex && c.at === at));
  if (rest.length === list.length) return undefined;
  const next: SessionLog = { ...log };
  if (rest.length > 0) next.exerciseCorrections = rest;
  else delete next.exerciseCorrections;
  return next;
}

// De keuze bij "Dit was eigenlijk": eerst dezelfde beweging (de familie), dan de rest van de lijst. Een
// ladderstap (FAMILY_ONLY) alleen binnen zijn eigen familie, zoals bij Ruilen in Forge; de oefening zelf niet.
export function correctionChoices(exerciseId: string, all: readonly Exercise[]): { family: Exercise[]; rest: Exercise[] } {
  const family = FAMILY.get(exerciseId);
  const same = all.filter((e) => e.id !== exerciseId && family !== undefined && FAMILY.get(e.id) === family);
  const sameIds = new Set(same.map((e) => e.id));
  const rest = all.filter((e) => e.id !== exerciseId && !sameIds.has(e.id) && !FAMILY_ONLY.has(e.id) && !FAMILY_ONLY.has(exerciseId));
  return { family: same, rest };
}

// Het log zonder correcties, voor wat bewust rauw leest en toch logs van buiten krijgt.
export function withoutCorrections<T extends Corrected>(log: T): T {
  if (!log || !('exerciseCorrections' in log)) return log;
  const next = { ...log };
  delete next.exerciseCorrections;
  return next;
}
