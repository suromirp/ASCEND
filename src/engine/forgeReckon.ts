// ASCEND: "Forge rekent mee", tijdens en tussen trainingen. Pure; geen React. Het scherm
// (components/forge/ForgeWorkout.tsx) roept aan en toont het resultaat.
// Besluit: docs/beslissingen/2026-11-03-forge-rekent-mee.md.
//
// Drie dingen, met één rekenregel: die van het voorschrift zelf. De geschatte kracht (Epley, KR-1)
// min de vermoeidheid per eerdere werkset (tenzij de werksets gelijk staan), en `expectedReps` voor
// het gewicht en de gevraagde RIR (engine/strengthModel.ts). Geen tweede formule.
// - Een ander gewicht in een open werkset: het vak Herh. krijgt wat je daarbij waarschijnlijk haalt
//   (`reckonWeight`), ook in de sets waar het gewicht naartoe doorschoof (carryChange, applyWeight).
// - Na het afvinken van een werkset die anders ging dan gevraagd: de eerstvolgende open werkset die je
//   niet zelf aanpaste krijgt de herhalingen (en zo nodig een lichter gewicht) die Forge nu verwacht
//   (`reckonAfterTick`), met de net gehaalde set als schatting van je kracht van vandaag. Het lichtere
//   gewicht kiest hetzelfde als "Lichter" (forgeAdjust.ts#lighterPick), zodat de twee nooit iets anders zeggen.
//   Zwaarder nooit stil: dat is het voorstel Zwaarder (forgeHeavier.ts, I-384,
//   docs/beslissingen/2026-12-12-forge-stelt-zwaarder-voor.md).
// - Na een zware topset (0 of 1 over of tot falen, gevolgd door terugsets met meer over) die anders ging dan
//   gevraagd, met een bekende reserve: alle open terugsets die je niet aanraakte volgen samen je kracht van
//   vandaag, met de extra daling na een topset (`reckonBackOffs`, strengthModel.ts#fatigueFactor).
//   Besluit: docs/beslissingen/2026-11-03-forge-na-de-eerste-vergelijking.md.
// - De stap omhoog na de bovenkant van het bereik staat in het voorschrift zelf (strengthModel.ts#prescribe,
//   `raised`); hier alleen het terugzetten (`undoRaise`).
// Herhalingen die je zelf invulde worden nooit overschreven; een bestaand log wordt nooit aangeraakt.

import { exerciseOf, MAX_ROW_KG, workAims, type RowTarget, type WorkoutExercise, type WorkoutRow } from './forgeWorkout';
import { lighterPick, OPEN_ROOM, rowCandidates, type AdjustContext } from './forgeAdjust';
import { underBar } from './barCheck';
import { DEFAULT_RIR, EPLEY_DIVISOR, estimateSet, expectedReps, FATIGUE_PER_SET, fatigueFactor, heaviestReaching, isHardPair } from './strengthModel';
import { loadFromExternal } from './strengthWeights';
import { r2 } from '../utils/round';
import { DOUBT_FIRST_TRAININGS, DOUBT_OVER_TOP_REPS } from './assumedSets';
import { isWorkSet } from './workSets';

// Een redelijk bereik voor een geschat aantal: daarbuiten zegt de omrekening niets meer.
const RECKON_MIN_REPS = 1;
export const RECKON_MAX_REPS = 30;
// Tot falen of open: een lichtere stand die meer dan zoveel herhalingen boven de onderkant uitkomt is te grote sprong;
// dan blijft het gewicht staan zolang je er niet meer dan zoveel onder zit.
const JUMP_ROOM = 2;

// `on`: de instelling "Forge rekent mee". Uit doet niets van dit alles.
export type ReckonContext = AdjustContext & { on: boolean };

// De gevraagde reserve van een set: het doel, 0 bij een set tot falen, anders het advies.
export const rirAim = (t: RowTarget): number => t.rir ?? (t.failure ? 0 : DEFAULT_RIR);

// Forge zet nooit meer herhalingen in een open set dan de bovenkant van het bereik (een open of tot-falen-set heeft er geen).
export const cappedReps = (r: WorkoutRow, n: number): number => (r.target.failure || r.target.open ? n : Math.min(n, r.target.repsHigh));

export const clampReps = (n: number) => Math.min(RECKON_MAX_REPS, Math.max(RECKON_MIN_REPS, Math.floor(n)));

// Zijn de herhalingen van deze rij van Forge (nog niet door jou getypt)?
const repsAreForge = (r: WorkoutRow): boolean => !r.edited || !!r.repsEstimated;

const measuredRir = (r: WorkoutRow): boolean => r.rir !== undefined && !r.rirAssumed;

// De reserve waarmee Forge na een zware topset rekent. Een RIR die je zelf koos telt zoals hij is. Een
// aangenomen RIR (je vulde niets in) is het doel; haalde je in de topset meer herhalingen dan Forge in het
// vak zette, dan rekent Forge voorzichtig met zoveel minder over (niet onder 0): meer dan gevraagd op 0 of 1
// over is vaak dichter bij falen, en zo zet een gok de terugsets niet zwaarder dan je aankan. Kies je je RIR
// ("Hoeveel over?"), dan telt die. Bij gewone sets blijft de aangenomen RIR het doel.
function readRir(r: WorkoutRow): number | undefined {
  if (r.rir === undefined || !r.rirAssumed || r.forgeReps === undefined || r.reps === undefined) return r.rir;
  return Math.max(0, r.rir - Math.max(0, r.reps - r.forgeReps));
}

// Ging deze afgevinkte werkset anders dan gevraagd: andere herhalingen dan Forge in het vak zette,
// of een gemeten RIR anders dan het doel. Een set die je
// afvinkte zoals hij er stond zegt niets nieuws over je kracht (de herhalingen waren een vraag, geen
// grens), dus daarmee blijft de schatting van het voorschrift staan.
export function wentOtherwise(r: WorkoutRow): boolean {
  // Een set met een band zegt niets over je kracht (een onbekend deel hulp): die rekent nooit mee.
  if (r.kind !== 'work' || !r.done || !r.reps || r.reps <= 0 || r.weightKg === undefined || r.target.timedSec !== undefined || r.band !== undefined) return false;
  if (measuredRir(r) && r.rir !== rirAim(r.target)) return true;
  if (r.forgeReps === undefined) return measuredRir(r);
  return r.reps !== r.forgeReps;
}

// Beter (1) of minder (-1) dan gevraagd: herhalingen plus reserve tegen wat Forge vroeg plus het doel.
export function directionOf(r: WorkoutRow): number {
  const aim = rirAim(r.target);
  const did = (r.reps ?? 0) + (r.rir ?? aim);
  const asked = (r.forgeReps ?? r.reps ?? 0) + aim;
  return Math.sign(did - asked);
}

const workIds = (ex: WorkoutExercise) => ex.rows.filter((r) => r.kind === 'work').map((r) => r.id);

// De geschatte kracht voor een werkset: uit de laatste afgevinkte werkset ervoor die anders ging dan
// gevraagd, anders die van het voorschrift; min de vermoeidheid per werkset ertussen.
export function strengthFor(ex: WorkoutExercise, rowId: string, ctx: ReckonContext): number | undefined {
  const ids = workIds(ex);
  const at = ids.indexOf(rowId);
  if (at < 0 || ex.timed) return undefined;
  const exercise = exerciseOf(ex);
  let base: { kg: number; from: number } | undefined;
  for (let i = at - 1; i >= 0 && !base; i--) {
    const r = ex.rows.find((x) => x.id === ids[i])!;
    // Een set onder de lege stang (een tikfout als 10 bij de squat) telt niet stil mee als je kracht van vandaag.
    if (!wentOtherwise(r) || r.rir === undefined || underBar(ex, r.id, ctx.profile) !== undefined) continue;
    const est = estimateSet({ reps: r.reps!, weightKg: r.weightKg, rir: rirForStrength(ex, r), kind: 'work', ...(r.band ? { band: r.band } : {}) }, { exercise, bodyKg: ctx.bodyKg, maxToFailure: ctx.maxToFailure, dumbbellTotal: ex.dumbbellTotal });
    if (est) base = { kg: est.strengthKg, from: i };
  }
  // Geen set van vandaag die anders ging: de kracht van het voorschrift, en nooit minder dan het voorschrift van deze
  // set zelf zegt (I-413). Het voorschrift houdt soms een gewicht en de herhalingen van vorige keer vast ("nooit minder
  // dan vorige keer", het gewicht zakt niet na een goede set), ook als de gemiddelde kracht daar nog niet bij past;
  // zonder deze ondergrens las de herschatting een lagere kracht dan het voorschrift (70 x 6 tot 10 en bij 73 meteen 1).
  const fromPlan = !base && ex.strengthKg !== undefined;
  if (fromPlan) base = { kg: ex.strengthKg!, from: 0 };
  if (!base) return undefined;
  const fatigue = ex.fatiguePerSet ?? ctx.fatiguePerSet ?? FATIGUE_PER_SET;
  const model = ctx.workSets === 'equal' ? base.kg : base.kg * fatigueFactor(workAims(ex), base.from, at, fatigue, ex.fatigueAfterHard);
  // Bekend: bij een moe-beenvoorschrift (tired) of kruisvermoeidheid kan het voorschrift ongeveer 1 herhaling meer vragen dan het
  // model; de ondergrens volgt dan het voorschrift en niet de moeheid (bewust niet opgelost, Warden I-413).
  const implied = fromPlan ? plannedStrength(ex, ids[at], ctx) : undefined;
  return implied !== undefined && implied > model ? implied : model;
}

// De kracht die het voorschrift van deze set zelf impliceert: bij het gewicht van het voorschrift haal je de onderkant
// van het bereik met de gevraagde reserve. Undefined zonder gewicht in het voorschrift, op tijd of zonder bekende belasting.
export function plannedStrength(ex: WorkoutExercise, rowId: string, ctx: ReckonContext): number | undefined {
  const row = ex.rows.find((r) => r.id === rowId);
  const t = row?.target;
  if (!row || !t || row.kind !== 'work' || t.weightKg === undefined || t.timedSec !== undefined || row.band !== undefined) return undefined;
  const load = loadFromExternal(exerciseOf(ex), t.weightKg, ctx.bodyKg, ex.dumbbellTotal);
  if (load === undefined || load <= 0) return undefined;
  return load * (1 + (t.repsLow + rirAim(t)) / EPLEY_DIVISOR);
}

// De onderkant waaronder Forge een set te zwaar noemt: de onderkant van het bereik, bij tot falen of een open doel één minder.
const floorOf = (t: RowTarget): number => (t.failure || t.open ? Math.max(1, t.repsLow - 1) : t.repsLow);

// Het lichtere gewicht voor een open set die Forge te zwaar schat (onder de onderkant), met dezelfde keuze als "Lichter"
// (lighterPick). `keepFewer`: bij tot falen of open is de lichtere stand een grote sprong (een blok van 7 kg) en blijft het
// gewicht staan met een paar herhalingen minder. Undefined zonder lichter gewicht dat past.
function lighterStand(ex: WorkoutExercise, row: WorkoutRow, strength: number, now: number, ctx: ReckonContext, doneKg: number | undefined): { weightKg?: number; keepFewer: boolean } | undefined {
  if (row.weightKg === undefined) return undefined;
  const rir = rirAim(row.target);
  const floor = floorOf(row.target);
  const open = !!(row.target.failure || row.target.open);
  const candidates = rowCandidates(ex, ctx, row.weightKg, doneKg);
  if (!candidates) return undefined;
  const c = lighterPick(strength, candidates, { ...row.target, repsLow: floor }, rir, now);
  // Tot falen of open: is de volgende stand een grote sprong die ruim boven het doel uitkomt, dan blijft het gewicht staan en
  // verwacht Forge een paar herhalingen minder, zoals MacroFactor (eigenaar, 7 november). Niet bij een gewoon bereik.
  const reps = expectedReps(strength, now, rir);
  const bigJump = !!c && open && expectedReps(strength, c.loadKg, rir) > row.target.repsLow + JUMP_ROOM && reps >= row.target.repsLow - 2 * JUMP_ROOM;
  if (bigJump) return { keepFewer: true };
  return c ? { weightKg: c.externalKg, keepFewer: false } : undefined;
}

// Het lichtere gewicht dat bij een open werkset hoort die Forge onder de onderkant van het bereik schat, als gegeven voor
// het scherm (I-420): het voorstel Lichter op de set zelf, ook voor een set die je zelf zette. Undefined als de set binnen
// het bereik valt, al aan jou is (herhalingen getypt), of als er geen lichter gewicht past.
export function lighterForEstimate(ex: WorkoutExercise, rowId: string, ctx: ReckonContext): { rowId: string; weightKg: number; reps: number } | undefined {
  if (!ctx.on || ex.timed) return undefined;
  const row = ex.rows.find((r) => r.id === rowId);
  if (!row || row.kind !== 'work' || row.done || row.weightKg === undefined || row.target.timedSec !== undefined || !repsAreForge(row)) return undefined;
  const strength = strengthFor(ex, rowId, ctx);
  const now = loadFromExternal(exerciseOf(ex), row.weightKg, ctx.bodyKg, ex.dumbbellTotal);
  if (strength === undefined || now === undefined || now <= 0) return undefined;
  if (expectedReps(strength, now, rirAim(row.target)) >= floorOf(row.target)) return undefined;
  const stand = lighterStand(ex, row, strength, now, ctx, undefined);
  if (stand?.weightKg === undefined) return undefined;
  const reps = estimateRepsAt(ex, rowId, stand.weightKg, ctx, strength);
  return reps === undefined ? undefined : { rowId, weightKg: Math.min(MAX_ROW_KG, r2(stand.weightKg)), reps: cappedReps(row, reps) };
}

// Is deze rij een zware topset voor een terugset (0 of 1 over of tot falen, en de volgende werkset vraagt
// meer over)? Dan zegt hij hoe sterk je vandaag bent, en de terugsets erna volgen hem samen.
function isTopSetRow(ex: WorkoutExercise, rowId: string): boolean {
  const ids = workIds(ex);
  const at = ids.indexOf(rowId);
  if (at < 0 || at + 1 >= ids.length) return false;
  const aims = workAims(ex);
  return isHardPair(aims[at], aims[at + 1]);
}

// De reserve waarmee Forge je kracht uit deze afgevinkte set schat: bij een zware topset voorzichtig (readRir), anders
// de RIR zoals hij is. Ook het voorstel Zwaarder (forgeHeavier.ts) rekent hiermee, zodat beide hetzelfde lezen.
export function rirForStrength(ex: WorkoutExercise, r: WorkoutRow): number | undefined {
  return isTopSetRow(ex, r.id) ? readRir(r) : r.rir;
}

// Weet Forge hoeveel je over had? Een RIR die je koos, of een set tot falen (dan is het 0).
const reserveKnown = (r: WorkoutRow): boolean => measuredRir(r) || (!!r.target.failure && (r.rir === undefined || r.rir === 0));

// Na een zware topset die anders ging dan gevraagd, met een bekende reserve: elke open terugset die je
// niet aanraakte krijgt het gewicht dat bij je kracht van vandaag hoort, met dezelfde keuze als het
// voorschrift (het zwaarste gewicht waarmee je de onderkant haalt) en de extra daling na een topset.
// Alleen de kant op van wat je deed. Undefined als dit geen topset is of niets verandert.
function reckonBackOffs(ex: WorkoutExercise, row: WorkoutRow, ctx: ReckonContext): WorkoutExercise | undefined {
  if (!isTopSetRow(ex, row.id) || !reserveKnown(row)) return undefined;
  const exercise = exerciseOf(ex);
  const side = directionOf(row);
  if (side === 0) return undefined;
  const index = ex.rows.findIndex((r) => r.id === row.id);
  let changed = false;
  const rows = [...ex.rows];
  for (let k = index + 1; k < rows.length; k++) {
    const r = rows[k];
    if (r.kind !== 'work' || r.done || r.edited || r.weightKg === undefined || r.target.timedSec !== undefined) continue;
    const strength = strengthFor({ ...ex, rows }, r.id, ctx);
    if (strength === undefined) continue;
    const now = loadFromExternal(exercise, r.weightKg, ctx.bodyKg, ex.dumbbellTotal);
    if (now === undefined || now <= 0) continue;
    const rir = rirAim(r.target);
    const low = r.target.repsLow;
    const high = r.target.failure || r.target.open ? Infinity : r.target.repsHigh;
    const candidates = rowCandidates(ex, ctx, r.weightKg, row.weightKg);
    if (!candidates) continue;
    const found = candidates[heaviestReaching(candidates, strength, rir, low)];
    if (!found) continue;
    // Zwaarder nooit stil (I-384): na een betere topset blijft het gewicht en gaan de herhalingen mee; het zwaardere
    // gewicht is het voorstel Zwaarder (forgeHeavier.ts).
    const pick = side > 0 && found.loadKg > now + 1e-9 ? { loadKg: now, externalKg: r.weightKg } : found;
    const load = pick.loadKg;
    // Alleen de kant op van wat je deed: na een betere topset nooit lichter, na een mindere nooit zwaarder.
    if ((side > 0 && load < now - 1e-9) || (side < 0 && load > now + 1e-9)) continue;
    const reps = clampReps(Math.min(high, expectedReps(strength, load, rir)));
    const weightKg = Math.min(MAX_ROW_KG, r2(pick.externalKg));
    if (weightKg === r.weightKg && reps === r.reps) continue;
    rows[k] = { ...r, weightKg, reps, forgeReps: reps, forgeKg: weightKg };
    changed = true;
  }
  return changed ? { ...ex, rows } : ex;
}

// Wat je bij dit gewicht in deze set waarschijnlijk haalt, met de gevraagde RIR. Undefined zonder schatting.
export function estimateRepsAt(ex: WorkoutExercise, rowId: string, weightKg: number, ctx: ReckonContext, strength = strengthFor(ex, rowId, ctx)): number | undefined {
  const row = ex.rows.find((r) => r.id === rowId);
  if (!row || row.kind !== 'work' || ex.timed || row.target.timedSec !== undefined || strength === undefined) return undefined;
  const load = loadFromExternal(exerciseOf(ex), weightKg, ctx.bodyKg, ex.dumbbellTotal);
  if (load === undefined || load <= 0) return undefined;
  return clampReps(expectedReps(strength, load, rirAim(row.target)));
}

// Je veranderde het gewicht van een werkset (`before` is de oefening van voor die wijziging, `after`
// erna, ook met wat doorschoof). Elke open werkset waarvan het gewicht veranderde en waarvan de
// herhalingen nog van Forge zijn, krijgt de herhalingen die bij dat gewicht horen. De set die jij
// veranderde krijgt het merkje `repsEstimated`, zodat een volgend gewicht ze opnieuw mag schatten.
export function reckonWeight(before: WorkoutExercise, after: WorkoutExercise, rowId: string, ctx: ReckonContext): WorkoutExercise {
  if (!ctx.on || after.timed) return after;
  const was = new Map(before.rows.map((r) => [r.id, r]));
  let changed = false;
  const rows = after.rows.map((r) => {
    const old = was.get(r.id);
    if (!old || r.kind !== 'work' || r.done || r.weightKg === undefined || r.weightKg === old.weightKg) return r;
    if (!repsAreForge(old)) return r;
    // Alleen de set die je zelf veranderde, en sets die vanzelf meegingen (niet door jou aangepast).
    if (r.id !== rowId && r.edited) return r;
    const estimated = estimateRepsAt(after, r.id, r.weightKg, ctx);
    if (estimated === undefined) return r;
    // Elke set blijft binnen het bereik van het voorschrift, ook de set die jij veranderde: bij een veel lichter
    // gewicht is de schatting 20 of meer, maar de set vraagt de bovenkant (I-178, I-190: met Gelijke sets is elke set
    // die je op hulp 50 zet de set die je veranderde). Doe je er meer, dan rekent Forge na het afvinken mee. Onder de
    // onderkant blijft de schatting staan: dat zegt dat het gewicht te zwaar is. Open of tot falen heeft geen bovenkant.
    // Onder de onderkant blijft het gewicht staan, ook in een set die alleen meeschoof: het lichtere gewicht komt na het
    // afvinken van de set ervoor (`reckonAfterTick`, I-420) en als gegeven voor het scherm in `lighterForEstimate`.
    const reps = cappedReps(r, estimated);
    changed = true;
    return { ...r, reps, forgeReps: reps, ...(r.edited ? { repsEstimated: true } : {}) };
  });
  return changed ? { ...after, rows } : after;
}

// Na het afvinken van `rowId`: de eerstvolgende open werkset, als je die niet zelf aanpaste, naar wat
// Forge nu verwacht. Eerst de herhalingen bij het gewicht dat er staat; valt dat buiten het gevraagde
// bereik, dan het lichtere gewicht zoals "Lichter"; boven de bovenkant blijft het gewicht en gaan de herhalingen
// mee (zwaarder is het voorstel Zwaarder). Past er geen gewicht, dan blijft het gewicht en zegt het vak wat je verwacht.
export function reckonAfterTick(ex: WorkoutExercise, rowId: string, ctx: ReckonContext): WorkoutExercise {
  if (!ctx.on || ex.timed) return ex;
  const index = ex.rows.findIndex((r) => r.id === rowId);
  const row = ex.rows[index];
  if (!row || row.kind !== 'work' || !row.done) return ex;
  // Een set die je afvinkte zoals hij er stond zegt niets nieuws over je kracht: dan hoogstens een lichter gewicht voor een
  // volgende set die Forge zelf onder de onderkant schat (I-420), nooit meer herhalingen of zwaarder.
  // Besluit Warden: een door Forge meegeschoven set (niet `edited`) die Forge onder de onderkant schat mag hier stil lichter;
  // het verloop zegt meegerekend, en een gewicht dat je zelf typte blijft staan.
  const otherwise = wentOtherwise(row);
  const backOffs = otherwise ? reckonBackOffs(ex, row, ctx) : undefined;
  if (backOffs) return backOffs;
  const next = ex.rows.slice(index + 1).find((r) => r.kind === 'work' && !r.done);
  if (!next || next.edited || next.weightKg === undefined || next.target.timedSec !== undefined) return ex;
  const strength = strengthFor(ex, next.id, ctx);
  if (strength === undefined) return ex;
  const exercise = exerciseOf(ex);
  const rir = rirAim(next.target);
  const now = loadFromExternal(exercise, next.weightKg, ctx.bodyKg, ex.dumbbellTotal);
  if (now === undefined || now <= 0) return ex;
  const low = next.target.repsLow;
  // Een open doel heeft geen bovenkant, maar zwaarder kiezen doet Forge pas boven de onderkant plus wat ruimte.
  const high = next.target.failure || next.target.open ? low + OPEN_ROOM : next.target.repsHigh;
  let weightKg = next.weightKg;
  let load = now;
  let reps = expectedReps(strength, now, rir);
  // Tot falen of een open doel (9+): na een zware set mag de volgende één herhaling onder de onderkant zitten, zodat
  // het gewicht maar één stap zakt in plaats van twee (47,5 x 8 na 52,5 x 7, zoals MacroFactor; eigenaar 7 november).
  const open = !!(next.target.failure || next.target.open);
  const floor = floorOf(next.target);
  let keepFewer = false;
  if (reps < floor) {
    const stand = lighterStand(ex, next, strength, now, ctx, row.weightKg);
    if (stand?.weightKg !== undefined) weightKg = stand.weightKg;
    else if (stand?.keepFewer) keepFewer = true;
    // Zwaarder doet Forge nooit stil (I-384): dat is het voorstel Zwaarder (forgeHeavier.ts), voor alle open sets.
    // Hier blijft het gewicht en gaan alleen de herhalingen mee, tot de bovenkant.
    if (weightKg !== next.weightKg) {
      const l = loadFromExternal(exercise, weightKg, ctx.bodyKg, ex.dumbbellTotal);
      if (l !== undefined && l > 0) {
        load = l;
        reps = expectedReps(strength, l, rir);
      }
    }
  }
  // Past er geen gewicht en haal je de onderkant toch niet: de set blijft staan. "Lichter" en de melding
  // dat geen gewicht past doen hun eigen voorstel; een vak met 1 of 2 herhalingen helpt niemand.
  if (reps < floor && !keepFewer) return ex;
  const fixed = open ? clampReps(reps) : Math.min(clampReps(reps), high);
  weightKg = Math.min(MAX_ROW_KG, r2(weightKg));
  if (fixed === next.reps && weightKg === next.weightKg) return ex;
  if (!otherwise && !(weightKg < next.weightKg)) return ex;
  // Alleen de kant op van wat je deed: na een betere set nooit lichter of minder, na een mindere nooit
  // zwaarder of meer. (Het voorschrift vraagt soms minder dan het verwacht, het midden van het bereik.)
  const side = directionOf(row);
  // Zwaarder is meer belasting, niet een groter getal: bij een toestel met hulp is minder hulp zwaarder.
  const up = load > now + 1e-9 || (Math.abs(load - now) < 1e-9 && fixed > (next.reps ?? 0));
  if ((side > 0 && !up) || (side < 0 && up)) return ex;
  return { ...ex, rows: ex.rows.map((r) => (r.id === next.id ? { ...r, weightKg, reps: fixed, forgeReps: fixed, forgeKg: weightKg } : r)) };
}

// Een open set die je niet aanraakte en waar nog het voorschrift met de stap staat (niet bijgesteld na een set).
const stillRaised = (r: WorkoutRow) => !r.done && !r.edited && r.target.weightKg !== undefined && r.weightKg === r.target.weightKg;

// Staat de stap omhoog nog in een open set die je niet aanraakte? Dan kan hij nog terug.
export function raiseOpen(ex: WorkoutExercise): boolean {
  if (!ex.raise) return false;
  const back = new Map(ex.raise.back.map((b) => [b.rowId, b]));
  return ex.rows.some((r) => {
    const b = back.get(r.id);
    return !!b && stillRaised(r) && b.weightKg !== undefined && r.weightKg !== b.weightKg;
  });
}

// Terugzetten: de werksets die nog open zijn, die je niet aanraakte en die Forge niet bijstelde, krijgen het gewicht en de
// herhalingen van zonder de stap; de opwarmsets die je niet aanraakte volgen het eerste werkgewicht
// naar rato. De zin bij de oefening wordt die van zonder de stap.
// `snap` rondt een opwarmgewicht af op wat je sportschool kan maken (forgeInput.ts#makeSnap).
export function undoRaise(ex: WorkoutExercise, snap: (kg: number) => number = r2): WorkoutExercise {
  const raise = ex.raise;
  if (!raise) return ex;
  const back = new Map(raise.back.map((b) => [b.rowId, b]));
  const firstWork = ex.rows.find((r) => r.kind === 'work');
  const firstBack = firstWork ? back.get(firstWork.id) : undefined;
  const firstOpen = !!firstWork && stillRaised(firstWork);
  const rows = ex.rows.map((r) => {
    const b = back.get(r.id);
    if (r.kind === 'work') {
      if (!b || !stillRaised(r)) return r;
      // Het voorschrift zelf gaat terug, dus er is geen bijstelling meer (`forgeKg` weg).
      const { forgeKg: _was, ...plain } = r;
      void _was;
      return { ...plain, ...(b.weightKg !== undefined ? { weightKg: b.weightKg } : {}), reps: b.reps, forgeReps: b.reps, target: { ...r.target, ...(b.weightKg !== undefined ? { weightKg: b.weightKg } : {}) } };
    }
    if (!firstOpen || firstBack?.weightKg === undefined || r.done || r.edited || r.share === undefined) return r;
    const w = snap(r2(r.share * firstBack.weightKg));
    return { ...r, weightKg: w, target: { ...r.target, weightKg: w } };
  });
  const { raise: _gone, ...rest } = ex;
  void _gone;
  return { ...rest, rows, raiseUndone: true, ...(raise.reason ? { reason: raise.reason } : {}) };
}

// "Hoeveel over?" na het afvinken: dezelfde keuzes als het blad (0 tot 5, 5 is "5+"; I-255).
export const QUICK_RIR = [0, 1, 2, 3, 4, 5] as const;
export const quickRirLabel = (n: number): string => (n >= 5 ? '5+' : String(n));
// De uitlegzin onder de bolletjes (verslag RIR en RPE, hoofdstuk 5): een schatting is genoeg.
export const QUICK_RIR_HINT = 'Een schatting is genoeg. Twijfel je tussen twee, kies het lagere: dan rekent Forge voorzichtig.';

// Vraagt Forge na het afvinken van deze set hoeveel je over had? Alleen bij een afgevinkte werkset waarvan je de
// RIR niet zelf invulde, en niet bij een set op tijd. Wat niet gevraagd wordt houdt het doel als RIR met
// `rirAssumed` (forgeWorkout.ts#fillTicked), dus telt niet in learnFatigue, learnAfterHard en klaar voor je doel, tenzij je
// de set aanraakte en Gelaten doel telt als antwoord aan staat (assumedSets.ts#leftTargetAnswers).
// - 'twijfel' (het advies, docs/beslissingen/2026-11-11-forge-kern-zichtbaar.md): alleen als het anders ging of zwaar
//   was: een zware set (0 of 1 over of tot falen) en de twijfel van regel 2 van het verslag RIR en RPE (minder
//   herhalingen dan gevraagd (niet met "Gelaten doel telt als antwoord"), 2 of meer boven de bovenkant, de eerste werkset op een gewicht dat zwaarder is dan
//   vorige keer, elke werkset in de eerste drie trainingen van een oefening). Een set volgens schema, ook de eerste
//   en de laatste, krijgt geen vraag.
//   Zonder "Afvinken telt als het doel" (`doubt` false) ook bij de eerste werkset die de bovenkant haalt.
// - 'vaker' (de oude regel, uitgebreid): ook altijd bij de eerste werkset (de topset) en de laatste werkset; altijd
//   een bovenverzameling van het advies.
export function asksReserve(ex: WorkoutExercise, rowId: string, doubt = false, mode: 'twijfel' | 'vaker' = 'twijfel', leftCounts = false): boolean {
  if (ex.timed) return false;
  const work = ex.rows.filter((r) => r.kind === 'work');
  const at = work.findIndex((r) => r.id === rowId);
  const row = work[at];
  if (!row || !row.done || row.target.timedSec !== undefined) return false;
  if (row.rir !== undefined && !row.rirAssumed) return false;
  const hard = !!row.target.failure || (row.target.rir ?? DEFAULT_RIR) <= 1;
  // De meetset (I-383): daarop rekent Forge de rest om, dus altijd vragen.
  if (hard || row.measure) return true;
  // Zonder "Afvinken telt als het doel" telt alleen een eigen RIR op de topset voor de stap zwaarder bij precies de
  // bovenkant (strengthModel.ts#topReached): vraag dan ook bij de eerste werkset die de bovenkant haalt, anders komt
  // die stap stil niet meer.
  const advice = doubtful(ex, work, at, leftCounts) || (!doubt && firstAtTop(work, at));
  if (mode === 'twijfel') return advice;
  // Vaker vragen is altijd een bovenverzameling van het advies.
  return at === 0 || at === work.length - 1 || advice;
}

// De eerste werkset die de bovenkant van het bereik haalt (geen open doel, niet tot falen).
function firstAtTop(work: WorkoutRow[], at: number): boolean {
  const atTop = (r: WorkoutRow) => !r.target.failure && !r.target.open && (r.reps ?? 0) >= r.target.repsHigh;
  return atTop(work[at]) && !work.slice(0, at).some(atTop);
}

// Regel 2: twijfel bij een afgevinkte werkset zonder eigen RIR.
// Met "Gelaten doel telt als antwoord" (`leftCounts`) telt het bolletje naast een te korte set al als antwoord: daar vraagt
// Forge niet meer (docs/beslissingen/2026-12-14-gelaten-doel-telt-als-antwoord.md); de rest van de twijfel blijft.
function doubtful(ex: WorkoutExercise, work: WorkoutRow[], at: number, leftCounts = false): boolean {
  const row = work[at];
  const reps = row.reps ?? 0;
  const asked = row.forgeReps ?? row.target.repsLow;
  if (reps < asked && !leftCounts) return true;
  if (!row.target.failure && !row.target.open && reps >= row.target.repsHigh + DOUBT_OVER_TOP_REPS) return true;
  if (ex.trainings !== undefined && ex.trainings < DOUBT_FIRST_TRAININGS) return true;
  const before = (ex.previous ?? []).filter(isWorkSet).map((s) => s.weightKg).filter((w): w is number => w !== undefined);
  const kg = row.weightKg;
  if (kg !== undefined && before.length > 0 && kg > Math.max(...before) + 1e-6) {
    // Alleen de eerste werkset op dat zwaardere gewicht.
    return !work.slice(0, at).some((r) => r.weightKg !== undefined && r.weightKg >= kg - 1e-6);
  }
  return false;
}
