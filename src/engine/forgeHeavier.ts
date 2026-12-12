// ASCEND: Forge stelt ook zwaarder voor (I-384). Pure; geen React. Ging een afgevinkte werkset beter dan gevraagd,
// dan stelt dit voor alle open werksets die je niet zelf aanpaste een zwaarder gewicht voor, met de reden erbij. Het
// scherm (components/forge/ForgeWorkout.tsx) toont de regel; niets verandert zonder een tik op "Zwaarder", en
// "Liever niet" laat alles staan. Na elke afgevinkte set rekent Forge opnieuw.
// Besluit: docs/beslissingen/2026-12-12-forge-stelt-zwaarder-voor.md (vult 2026-10-25 en 2026-11-03 aan).
//
// De rekening is die van het voorschrift: je kracht uit de set die je deed, voor elke volgende set minder door
// vermoeidheid (zoals Lichter, forgeAdjust.ts), en het zwaarste gewicht van je sportschool waarbij de verwachte
// herhalingen de onderkant nog halen (heaviestReaching). Boven de grens van de schatting ("Schatten tot", standaard
// 20 herhalingen tot falen) telt de set als precies de grens: een ondergrens, dus de tekst zegt "minstens".

import type { Exercise } from '../models/exercise';
import { underBar } from './barCheck';
import { rowCandidates, type AdjustContext } from './forgeAdjust';
import { clampReps, directionOf, rirAim, rirForStrength, wentOtherwise } from './forgeReckon';
import { exerciseOf, MAX_ROW_KG, workAims, type WorkoutExercise } from './forgeWorkout';
import { estimateSetAtLeast, expectedReps, FATIGUE_PER_SET, fatigueFactor, formatWeight, heaviestReaching } from './strengthModel';
import { loadFromExternal } from './strengthWeights';
import { formatNumberNL } from '../utils/number';
import { r2 } from '../utils/round';

export interface HeavierItem {
  rowId: string;
  weightKg: number;
  // Wat je daarbij naar verwachting haalt, binnen het bereik.
  reps: number;
}

export interface Heavier {
  // De set die beter ging dan gevraagd.
  fromRowId: string;
  items: HeavierItem[];
  // De set lag boven de grens van de schatting: dan rekent Forge met de grens, en is dit een ondergrens.
  atLeast?: number;
}

// Het voorstel na het afvinken van `rowId`, of niets.
export function suggestHeavier(ex: WorkoutExercise, rowId: string, ctx: AdjustContext): Heavier | undefined {
  if (ex.timed || ex.hold) return undefined;
  const index = ex.rows.findIndex((r) => r.id === rowId);
  const row = ex.rows[index];
  if (!row || !wentOtherwise(row) || directionOf(row) <= 0 || row.weightKg === undefined) return undefined;
  // Een set onder de lege stang is een tikfout, geen meting.
  if (underBar(ex, row.id, ctx.profile) !== undefined) return undefined;
  const rir = rirForStrength(ex, row);
  if (rir === undefined) return undefined;
  const exercise = exerciseOf(ex);
  const est = estimateSetAtLeast({ reps: row.reps!, weightKg: row.weightKg, rir, kind: 'work' }, { exercise, bodyKg: ctx.bodyKg, maxToFailure: ctx.maxToFailure, dumbbellTotal: ex.dumbbellTotal });
  if (!est) return undefined;
  const fatigue = ex.fatiguePerSet ?? ctx.fatiguePerSet ?? FATIGUE_PER_SET;
  const ids = ex.rows.filter((r) => r.kind === 'work').map((r) => r.id);
  const from = ids.indexOf(rowId);
  const aims = workAims(ex);
  const items: HeavierItem[] = [];
  for (const r of ex.rows.slice(index + 1)) {
    if (r.kind !== 'work' || r.done || r.edited || r.weightKg === undefined || r.target.timedSec !== undefined || r.band !== undefined) continue;
    const now = loadFromExternal(exercise, r.weightKg, ctx.bodyKg, ex.dumbbellTotal);
    if (now === undefined || now <= 0) continue;
    const strength = ctx.workSets === 'equal' ? est.strengthKg : est.strengthKg * fatigueFactor(aims, from, ids.indexOf(r.id), fatigue, ex.fatigueAfterHard);
    const candidates = rowCandidates(ex, ctx, r.weightKg, row.weightKg);
    if (!candidates) continue;
    const aim = rirAim(r.target);
    const c = candidates[heaviestReaching(candidates, strength, aim, r.target.repsLow)];
    // Alleen zwaarder dan wat er nu staat; bestaat er geen zwaarder gewicht, dan geen voorstel voor deze set.
    if (!c || c.loadKg <= now + 1e-9) continue;
    const expected = expectedReps(strength, c.loadKg, aim);
    const reps = clampReps(r.target.failure || r.target.open ? expected : Math.min(r.target.repsHigh, expected));
    items.push({ rowId: r.id, weightKg: Math.min(MAX_ROW_KG, r2(c.externalKg)), reps });
  }
  if (items.length === 0) return undefined;
  return { fromRowId: rowId, items, ...(est.capped ? { atLeast: est.cap } : {}) };
}

// De regel bij de oefening: "Die set ging beter dan gevraagd. Volgende sets 55 en 52,5 kg?"
export function heavierText(h: Heavier, exercise: Exercise | undefined): string {
  const assisted = exercise?.resistance === 'assisted_bodyweight';
  const plain = (kg: number) => (assisted ? formatWeight(exercise, kg) : formatNumberNL(kg, 2));
  const weights = [...new Set(h.items.map((i) => plain(i.weightKg)))];
  const joined = weights.length === 1 ? weights[0] : `${weights.slice(0, -1).join(', ')} en ${weights[weights.length - 1]}`;
  const list = assisted ? joined : `${joined} kg`;
  const why = h.atLeast !== undefined ? `Die set ging veel beter dan gevraagd: minstens ${h.atLeast} herhalingen tot falen.` : 'Die set ging beter dan gevraagd.';
  return `${why} ${h.items.length === 1 ? 'Volgende set' : 'Volgende sets'} ${list}?`;
}

// "Zwaarder": gewicht en verwachte herhalingen erin, alleen in rijen die nog open en onaangeraakt zijn. Het gewicht
// is van Forge (`forgeKg`, `forgeReps`): vink je de set af zoals hij staat, dan is hij bevestigd.
export function applyHeavier(ex: WorkoutExercise, h: Heavier): WorkoutExercise {
  const byId = new Map(h.items.map((i) => [i.rowId, i]));
  return {
    ...ex,
    rows: ex.rows.map((r) => {
      const i = byId.get(r.id);
      if (!i || r.done || r.edited) return r;
      return { ...r, weightKg: i.weightKg, forgeKg: i.weightKg, reps: i.reps, forgeReps: i.reps };
    }),
  };
}

// Wat van het voorstel nog kan: rijen die intussen gedaan of aangepast zijn vallen af.
export function heavierStillOpen(ex: WorkoutExercise, h: Heavier): Heavier | undefined {
  const items = h.items.filter((i) => {
    const r = ex.rows.find((x) => x.id === i.rowId);
    return !!r && !r.done && !r.edited && r.weightKg !== i.weightKg;
  });
  return items.length > 0 ? { ...h, items } : undefined;
}
