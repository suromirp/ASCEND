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
import { clampReps, directionOf, reckonAfterTick, rirAim, rirForStrength, wentOtherwise, type ReckonContext } from './forgeReckon';
import { exerciseOf, MAX_ROW_KG, updateRow, workAims, type WorkoutExercise } from './forgeWorkout';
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

// --- Zelf zetten (I-398) ------------------------------------------------------------------------
// Met "Zwaarder voorstellen in de training: Zelf zetten" (de standaard) past Forge hetzelfde voorstel meteen toe,
// zonder tik. Het rekent precies als hierboven; alleen wie beslist is anders. Het scherm toont het in de rijen (pijl
// omhoog, het oude gewicht doorgestreept), met één knop Ongedaan maken. Mislukt een zwaardere set (minder dan de
// onderkant van het bereik), dan gaat de rest terug naar het vorige gewicht. Alleen gewichten binnen een lopende
// training; het plan verandert hierdoor niet (besluit docs/beslissingen/2026-12-12-forge-zet-zwaarder-zelf.md).

interface RowState {
  weightKg?: number;
  reps?: number;
  forgeKg?: number;
  forgeReps?: number;
}

export interface RaisedRow {
  rowId: string;
  // Hoe de rij stond voor Forge er de eerste keer aan kwam: dit staat doorgestreept, en Ongedaan maken zet het terug.
  first: RowState;
  // Hoe de rij stond voor de laatste stap omhoog: hierheen gaat de rest als een zwaardere set mislukt.
  prev: RowState;
  // Het gewicht dat Forge zette. Staat er iets anders, dan is de rij niet meer van deze stap.
  toKg: number;
}

// Wat Forge in deze oefening zelf zwaarder zette, en waarom. Leeft alleen in het scherm, zoals het voorstel.
export interface Raised {
  rows: RaisedRow[];
  // De set die beter ging: zijn nummer, wat je deed en wat gevraagd was. Voor de reden bij een tik op de markering.
  because: { rowId: string; set: number; weightKg: number; reps: number; rir?: number; repsLow: number; repsHigh: number; atLeast?: number };
}

const stateOf = (r: { weightKg?: number; reps?: number; forgeKg?: number; forgeReps?: number }): RowState => ({ weightKg: r.weightKg, reps: r.reps, forgeKg: r.forgeKg, forgeReps: r.forgeReps });

// Een rij die nog precies staat zoals Forge hem zette: open, niet zelf aangepast, het gewicht van Forge.
function untouched(ex: WorkoutExercise, rr: RaisedRow) {
  const r = ex.rows.find((x) => x.id === rr.rowId);
  return !!r && !r.done && !r.edited && r.weightKg === rr.toKg;
}

// Na een afgevinkte set die beter ging: het voorstel meteen toepassen. `busy` zijn sets die al bezig zijn (het veld
// staat open, of de rust is voorbij): die blijven staan. Zonder stap omhoog niets.
export function raiseHeavier(ex: WorkoutExercise, rowId: string, ctx: AdjustContext, before: Raised | undefined, busy: readonly string[] = []): { exercise: WorkoutExercise; raised: Raised } | undefined {
  const h = suggestHeavier(ex, rowId, ctx);
  if (!h) return undefined;
  const items = h.items.filter((i) => !busy.includes(i.rowId));
  if (items.length === 0) return undefined;
  const exercise = applyHeavier(ex, { ...h, items });
  const kept = (before?.rows ?? []).filter((rr) => !items.some((i) => i.rowId === rr.rowId));
  const rows: RaisedRow[] = items.map((i) => {
    const r = ex.rows.find((x) => x.id === i.rowId)!;
    const old = before?.rows.find((rr) => rr.rowId === i.rowId);
    const first = old && r.weightKg === old.toKg ? old.first : stateOf(r);
    return { rowId: i.rowId, first, prev: stateOf(r), toKg: i.weightKg };
  });
  const row = ex.rows.find((r) => r.id === rowId)!;
  const set = ex.rows.filter((r) => r.kind === 'work').findIndex((r) => r.id === rowId) + 1;
  return {
    exercise,
    raised: {
      rows: [...kept, ...rows],
      because: { rowId, set, weightKg: row.weightKg!, reps: row.reps!, rir: row.rir, repsLow: row.target.repsLow, repsHigh: row.target.repsHigh, ...(h.atLeast !== undefined ? { atLeast: h.atLeast } : {}) },
    },
  };
}

function restore(ex: WorkoutExercise, rows: RaisedRow[], pick: (rr: RaisedRow) => RowState): WorkoutExercise {
  const byId = new Map(rows.filter((rr) => untouched(ex, rr)).map((rr) => [rr.rowId, pick(rr)]));
  if (byId.size === 0) return ex;
  return { ...ex, rows: ex.rows.map((r) => (byId.has(r.id) ? { ...r, ...byId.get(r.id)! } : r)) };
}

// De stap die Forge na `rowId` zette weer weg (de rijen terug naar hoe ze voor die stap stonden), bijvoorbeeld als je
// daarna bij Hoeveel over? minder over had dan aangenomen. Sets die bezig zijn of die je aanraakte blijven staan.
// Geeft de oefening en wat er van de markering overblijft; niets als die stap niet van `rowId` kwam.
export function unraiseStep(ex: WorkoutExercise, raised: Raised, rowId: string, busy: readonly string[] = []): { exercise: WorkoutExercise; raised?: Raised } | undefined {
  if (raised.because.rowId !== rowId) return undefined;
  const open = raised.rows.filter((rr) => untouched(ex, rr) && !busy.includes(rr.rowId));
  if (open.length === 0) return undefined;
  const exercise = restore(ex, open, (rr) => rr.prev);
  const rows = raised.rows
    .map((rr) => (open.includes(rr) ? { ...rr, toKg: rr.prev.weightKg!, prev: rr.first } : rr))
    .filter((rr) => rr.toKg !== undefined && rr.first.weightKg !== rr.toKg);
  return { exercise, ...(rows.length > 0 ? { raised: { ...raised, rows } } : {}) };
}

// Ongedaan maken: elke open set die Forge zwaarder zette en die je niet aanraakte, terug zoals hij eerst stond.
export function undoRaised(ex: WorkoutExercise, raised: Raised): WorkoutExercise {
  return restore(ex, raised.rows, (rr) => rr.first);
}

// Een afgevinkte zwaardere set die de onderkant niet haalde: de rest terug naar het vorige gewicht. Geeft de nieuwe
// oefening, wat er van de markering overblijft en de korte melding; niets als die set niet mislukte.
export function fallBack(ex: WorkoutExercise, raised: Raised, rowId: string, exercise: Exercise | undefined): { exercise: WorkoutExercise; raised?: Raised; text: string } | undefined {
  const mine = raised.rows.find((rr) => rr.rowId === rowId);
  const row = ex.rows.find((r) => r.id === rowId);
  if (!mine || !row || !row.done || row.band !== undefined || row.weightKg !== mine.toKg || row.reps === undefined || row.reps >= row.target.repsLow) return undefined;
  const open = raised.rows.filter((rr) => untouched(ex, rr));
  if (open.length === 0) return undefined;
  const back = restore(ex, open, (rr) => rr.prev);
  // Teruggezette sets houden hun markering zolang ze boven het eerste gewicht staan; mislukt er daarna weer een,
  // dan gaat de rest naar het eerste gewicht.
  const rest = raised.rows
    .map((rr) => (open.includes(rr) ? { ...rr, toKg: rr.prev.weightKg!, prev: rr.first } : rr))
    .filter((rr) => rr.toKg !== undefined && rr.first.weightKg !== rr.toKg);
  const kgs = [...new Set(open.map((rr) => rr.prev.weightKg))];
  const plain = (v: number) => (exercise?.resistance === 'assisted_bodyweight' ? formatWeight(exercise, v) : `${formatNumberNL(v, 2)} kg`);
  const text = kgs.length === 1 && kgs[0] !== undefined ? `Te zwaar. De rest weer op ${plain(kgs[0])}.` : 'Te zwaar. De rest weer op het vorige gewicht.';
  return { exercise: back, ...(rest.length > 0 ? { raised: { ...raised, rows: rest } } : {}), text };
}

// Het oude gewicht bij een rij die Forge zwaarder zette, zolang hij zo staat (ook na afvinken); anders niets.
export function raisedFrom(ex: WorkoutExercise, raised: Raised | undefined, rowId: string): number | undefined {
  const rr = raised?.rows.find((x) => x.rowId === rowId);
  const r = ex.rows.find((x) => x.id === rowId);
  if (!rr || !r || r.edited || r.weightKg !== rr.toKg || rr.first.weightKg === undefined || rr.first.weightKg === rr.toKg) return undefined;
  return rr.first.weightKg;
}

// Zijn er nog sets met de markering? Dan blijft het teken bij de oefening staan.
export function raisedShown(ex: WorkoutExercise, raised: Raised | undefined): boolean {
  return !!raised && raised.rows.some((rr) => raisedFrom(ex, raised, rr.rowId) !== undefined);
}

// Kan Ongedaan maken nog iets? Alleen open sets die je niet aanraakte.
export function raisedUndoable(ex: WorkoutExercise, raised: Raised | undefined): boolean {
  return !!raised && raised.rows.some((rr) => untouched(ex, rr) && rr.first.weightKg !== rr.toKg);
}

// De reden, alleen bij een tik op de markering: "Set 1: 18 met 3 over, gevraagd 6 tot 10."
export function raisedReason(raised: Raised): string {
  const b = raised.because;
  const range = b.repsLow === b.repsHigh ? `${b.repsLow}` : `${b.repsLow} tot ${b.repsHigh}`;
  const over = b.rir !== undefined ? ` met ${b.rir} over` : '';
  const least = b.atLeast !== undefined ? ` Dat is minstens ${b.atLeast} tot falen.` : '';
  return `Set ${b.set}: ${b.reps}${over}, gevraagd ${range}.${least}`;
}

// Alles wat Forge na het afvinken van `rowId` met de open sets doet, in vaste volgorde (I-398, Lookout):
// 1. Was dit een zwaardere set die de onderkant niet haalde: de rest terug naar het vorige gewicht, en verder niets.
//    Meerekenen komt dan niet aan de rest; anders zou de melding iets anders zeggen dan de rijen.
// 2. Anders Forge rekent mee (`reckonAfterTick`), en met Zelf zetten daarna zwaarder als de set beter ging.
export interface Settled {
  exercise: WorkoutExercise;
  // Wat er van Zelf zetten is na deze tik (undefined: niets meer), alleen als het veranderde.
  raised?: Raised;
  raisedChanged: boolean;
  reckoned: boolean;
  raisedNow: boolean;
  // De melding na terugzetten.
  fellText?: string;
}
export function settleAfterTick(ex: WorkoutExercise, rowId: string, opts: { reckon: ReckonContext; adjust: AdjustContext; raised?: Raised; self: boolean; busy?: readonly string[] }): Settled {
  const done = !!ex.rows.find((r) => r.id === rowId)?.done;
  const fb = done && opts.raised ? fallBack(ex, opts.raised, rowId, exerciseOf(ex)) : undefined;
  if (fb) return { exercise: fb.exercise, raised: fb.raised, raisedChanged: true, reckoned: false, raisedNow: false, fellText: fb.text };
  const reckoned = ex.hold ? ex : reckonAfterTick(ex, rowId, opts.reckon);
  const up = done && opts.self && !ex.hold ? raiseHeavier(reckoned, rowId, opts.adjust, opts.raised, opts.busy) : undefined;
  if (up) return { exercise: up.exercise, raised: up.raised, raisedChanged: true, reckoned: reckoned !== ex, raisedNow: true };
  return { exercise: reckoned, raisedChanged: false, reckoned: reckoned !== ex, raisedNow: false };
}

// Was `rowId` een zwaardere set van Forge die de onderkant niet haalde? Dan zette Forge de rest al terug.
export function fellOn(ex: WorkoutExercise, raised: Raised | undefined, rowId: string): boolean {
  const rr = raised?.rows.find((x) => x.rowId === rowId);
  const row = ex.rows.find((r) => r.id === rowId);
  return !!rr && !!row && row.done && row.band === undefined && row.weightKg === rr.toKg && row.reps !== undefined && row.reps < row.target.repsLow;
}

// Je koos bij Hoeveel over? (I-398): dezelfde vaste volgorde als na het afvinken. Was dit een mislukte zwaardere set,
// dan staat de rest al terug en rekent Forge niet opnieuw mee: anders zou meerekenen de volgende set nog eens lichter
// zetten en zei de melding iets anders dan de rijen (Lookout). Anders: een stap die Forge op de aangenomen RIR zette
// eerst terug (`unraiseStep`), dan meerekenen met jouw RIR, en met Zelf zetten opnieuw zwaarder.
export function settleAfterRir(ex: WorkoutExercise, rowId: string, rir: number, opts: { reckon: ReckonContext; adjust: AdjustContext; raised?: Raised; self: boolean; busy?: readonly string[] }): Settled & { mine: WorkoutExercise; undone: boolean } {
  if (fellOn(ex, opts.raised, rowId)) {
    const mine = updateRow(ex, rowId, { rir });
    return { exercise: mine, mine, raisedChanged: false, reckoned: false, raisedNow: false, undone: false };
  }
  const back = opts.raised ? unraiseStep(ex, opts.raised, rowId, opts.busy) : undefined;
  const prior = back ? back.raised : opts.raised;
  const mine = updateRow(back?.exercise ?? ex, rowId, { rir });
  const after = reckonAfterTick(mine, rowId, opts.reckon);
  const up = opts.self && !after.hold && after.rows.find((r) => r.id === rowId)?.done ? raiseHeavier(after, rowId, opts.adjust, prior, opts.busy) : undefined;
  if (up) return { exercise: up.exercise, mine, raised: up.raised, raisedChanged: true, reckoned: after !== mine, raisedNow: true, undone: !!back };
  return { exercise: after, mine, ...(back ? { raised: back.raised, raisedChanged: true } : { raisedChanged: false }), reckoned: after !== mine, raisedNow: false, undone: !!back };
}
