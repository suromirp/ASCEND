// ASCEND: the settings of "Kracht meerekenen" and the gym profile.
//
// Decision: docs/beslissingen/2026-10-22-alles-instelbaar.md. Every value is
// optional; a missing value means the advice below. That way an older backup
// without the block imports as before and nobody notices anything until he
// changes a choice himself. `resolveStrengthSettings` reads defensively (a
// backup can be damaged); `normalizeStrengthSettings` is what the backup import
// stores: only values that make sense, never the rubbish.
//
// One profile now, but the shape is a list with an active id, so more gyms can
// come later without changing what is stored.

import { FORGE_WORDS, FORGE_WORDS_ADVICE, type ForgeWords } from './forgeWords';
import { normalizeStrengthProgram, type StoredStrengthProgram } from './strengthProgramStore';
import { isRecord, isNum } from '../utils/guards';
import { normalizeAddedExercises, type AddedExercises } from './addedExercises';
import { normalizeStepSwaps, type StepSwaps } from './stepSwaps';
import { DEFAULT_REST_SOUND, DEFAULT_REST_VOLUME, readRestSound, readRestVolume, type RestSound, type RestVolume } from './restSounds';
import { WARMUP_GEAR, type WarmupGear } from '../data/strengthWarmup';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { StrengthLevel } from '../data/goalGrowth';
import type { StrengthPart } from '../data/strengthMilestones';

type ProgressionFirst = 'weight_first' | 'reps_first';
export type WorkSetsMode = 'descending' | 'equal';
type WarmupMode = 'smart' | 'scheme' | 'off';
// Who gets the full build-up: the first heavy exercise of a body part, or every compound exercise.
export type WarmupScope = 'group' | 'exercise';
// What happens when the rest timer of the workout screen runs out.
export type RestAlert = 'sound_vibrate' | 'vibrate' | 'sound' | 'off';
// Hoe lang de rust tussen sets is ten opzichte van het advies (engine/forgeWorkout.ts#estimatedRest), en wat er
// klinkt na de laatste set van een oefening (#restAfterLast). Je eigen tijd per oefening gaat altijd voor.
export type RestLength = 'shorter' | 'advice' | 'longer';
export type RestSwitch = 'next' | 'previous' | 'none';
// The sound at the end of the rest and its volume: engine/restSounds.ts.
export type { RestSound, RestVolume } from './restSounds';
// What the cards on Forge show per exercise: the estimated 1RM (with the
// MacroFactor one next to it) or the weight you can handle at your rep range.
export type OneRmView = 'one_rm' | 'work_weight';
// How the weights you log with dumbbells are read: recognised per exercise (the
// advice), always per dumbbell, or always as the total of two.
export type DumbbellLog = 'auto' | 'each' | 'total';
// How much strength each earlier working set costs the next: learned per exercise
// from your own sets (the advice) or a fixed 3%.
type FatigueMode = 'learned' | 'fixed';
// The weights ASCEND proposes on a cable or a machine with a stack: learned from
// what you used and estimated in between (the advice), only what you used, or
// the steps of your gym profile.
export type StackWeights = 'learned' | 'used_only' | 'profile';

// Met welke momenten Forge het getal van nu vergelijkt, in weken terug: twee
// momenten.
export type CompareWeeks = '4_8' | '2_4' | '8_12' | '12_26';
// De volgorde van de oefeningen: de meest getrainde eerst, de laatst getrainde
// eerst, of op naam.
export type ForgeSort = 'most' | 'recent' | 'name';
// Wat er in het RIR-veld van een werkset staat voor je iets invult: niets, met het
// doel als gedimde hint ('hint'), of het doel zelf als waarde ('target'). In beide
// gevallen krijgt een set die je niet aanraakte het merkje `rirAssumed`.
type RirPrefill = 'hint' | 'target';
// "Hoeveel over na een set" (engine/forgeReckon.ts#asksReserve): alleen als het anders ging dan gevraagd ('twijfel',
// het advies, docs/beslissingen/2026-11-11-forge-kern-zichtbaar.md), ook na de eerste en de laatste werkset ('vaker',
// de oude regel), of nooit ('uit').
export type QuickRirMode = 'twijfel' | 'vaker' | 'uit';
// IJkset (docs/beslissingen/2026-11-15-ijkset-automatisch.md).
export type CalibrationMode = 'vragen' | 'automatisch' | 'uit';
export type WarmupTimer = 'zelf' | 'vanzelf' | 'uit';
// "Zwaarder voorstellen in de training" (I-398): Zelf zetten (standaard), Eerst vragen (I-384) of Uit.
export type HeavierMode = 'zelf' | 'vragen' | 'uit';
// Forge slim of vast (docs/beslissingen/2026-12-03-forge-slim-keuzes.md, punt 4): vast kort in op etiket
// zoals altijd (het advies), slim kort in op wat elke spier deze week al kreeg (engine/muscleBudget.ts).
export type ForgeMode = 'slim' | 'vast';
// Waar krachttraining voor is (hetzelfde besluit, punt 1; docs/beslissingen/2026-12-05-krachtblok-wizard.md): het
// bepaalt het richtdoel per spier, bij Slim en bij Vast.
export type StrengthAim = 'hypertrofie' | 'kracht' | 'lopen_bergen' | 'fitheid';
// Als het niet past: tijd gaat voor (het advies) of het minimum per spier gaat voor.
export type ForgeWhenStuck = 'tijd' | 'minimum';
// I-392: welke set eerst weggaat bij inkorten (muscleBudget.ts#trimByBudget, `order`).
export type ForgeTrimOrder = 'rendement' | 'vulgraad';
// Samenvoegen (I-382, engine/mergeSessions.ts): hoogstens zo lang wordt een samengevoegde training. 'grens' is je
// eigen tijdsgrens (het advies), op geen grens 90.
export type MergeCap = 'grens' | 75 | 90;
export const MERGE_CAPS: readonly MergeCap[] = ['grens', 75, 90];
export const MERGE_CAP_ADVICE: MergeCap = 'grens';
// Bijvullen (I-387, engine/forgeShortfall.ts): hoogstens zoveel procent extra sets op de ontvangende training, en welk
// deel van het tekort boven je kern terugkomt (onder de kern komt altijd alles terug).
export type TopUpExtra = 10 | 20 | 30;
export const TOP_UP_EXTRAS: readonly TopUpExtra[] = [10, 20, 30];
export const TOP_UP_EXTRA_ADVICE: TopUpExtra = 20;
export type TopUpAbove = 'niets' | 'helft' | 'alles';
export const TOP_UP_ABOVES: readonly TopUpAbove[] = ['niets', 'helft', 'alles'];
export const TOP_UP_ABOVE_ADVICE: TopUpAbove = 'helft';
export const TOP_UP_ABOVE_SHARE: Record<TopUpAbove, number> = { niets: 0, helft: 0.5, alles: 1 };
// Het plan van één strategie (docs/visie forge zonder vast schema): nu alleen de focus, met de dag van kiezen.
// `levels` (Krachtblok-wizard, ontwerp 6.2): per groep onderhouden, normaal of meer; een groep die ontbreekt is
// normaal. `muscles` blijft en is dan de vereniging van de spieren van de groepen op meer. Een blok zonder `levels`
// rekent zoals voorheen (muscleBudget.ts#focusTargets); een blok met `levels` via focusPlan.ts.
// Krachtblok-wizard fase 5 (ontwerp 6.5): `lightWeeks` markeert weken waarin Forge minder sets geeft (de lichte week,
// later ook de herstart na een pauze). Alleen erbij; terugdraaien is `undoneAt` op dezelfde rij, nooit weghalen.
// `lightAsked`: de dag van Liever niet op het voorstel voor een lichte week, zodat het niet meteen terugkomt.
// Fase 6: `restartAsked` is de dag van je laatste krachtlog voor de pauze waarop je Liever niet zei op Rustig terug
// beginnen. Zo komt het voorstel voor dezelfde pauze niet terug, en na een nieuwe training wel weer (R46).
// I-385 (besluit 2026-12-12-opbouw-krachtblok.md): `ramp` is de opbouw die bij Akkoord op het blok hoort; het blok
// begint bij je echte volume en stijgt per week (engine/strengthRamp.ts). `rampFull` zijn de maandagen waarop je
// "Deze week volle volume" tikte: historie, alleen erbij, nooit uit het concept.
export interface ForgePlanEntry {
  focus?: { muscles: MuscleGroup[]; from: string; levels?: FocusLevels };
  lightWeeks?: LightWeekRow[];
  lightAsked?: string;
  restartAsked?: string;
  ramp?: RampEntry;
  rampFull?: string[];
  // I-430 stap 2 (besluit 2026-12-14-opbouw-voorstellen.md): Opbouw starten en Vastzetten in een lopend blok, als rijen
  // met Akkoord. Historie: alleen erbij; terug (Opbouw stoppen, Opbouw hervatten) is `undoneAt` op dezelfde rij.
  // `rampAsked`: de dag van Liever niet op zo'n voorstel; vier weken geen nieuw voorstel voor dit blok.
  rampRows?: RampRow[];
  rampAsked?: string;
  // I-430 stap 3: het niveau van de start van het blok, bij Akkoord vastgelegd. Alleen een blok met dit veld leest het
  // niveau (focusPlan.ts#groupLevelsFor); een ouder blok rekent zoals het deed.
  level?: { boven: StrengthLevel; benen: StrengthLevel };
  // Wanneer het laatste Akkoord op dit blok werd gegeven (ISO-tijdstip, I-430 stap 2, Warden). Een rij in `rampRows` van
  // daarvoor hoort bij een eerder Akkoord en telt niet meer (strengthRamp.ts#currentRampRows); hij blijft wel staan.
  acceptedAt?: string;
}
// Een voorstel over de opbouw dat met Akkoord is aangenomen (I-430 stap 2). `start`: een blok zonder opbouw krijgt er
// een vanaf de maandag `weekStart` (`ramp`). `vast`: het blok groeit vanaf `weekStart` niet verder, met hooguit `sets`
// werksets per training. `undoneAt`: teruggedraaid, de rij blijft staan.
export const RAMP_ROW_KINDS = ['start', 'vast'] as const;
export type RampRowKind = (typeof RAMP_ROW_KINDS)[number];
export interface RampRow {
  kind: RampRowKind;
  weekStart: string;
  at: string;
  ramp?: RampEntry;
  sets?: number;
  undoneAt?: string;
}
// De opbouw van een blok: vanaf de maandag `from`, per spier het echte volume (`start`, de mediaan van de laatste vier
// weken met logs) en het volle volume van de trainingen van het blok (`full`), allebei in harde sets per week. Een spier
// die ontbreekt heeft 0 (start) of doet niet mee (full).
export interface RampEntry {
  from: string;
  start: Partial<Record<MuscleGroup, number>>;
  full: Partial<Record<MuscleGroup, number>>;
  // Wanneer het Akkoord dit schreef (ISO-tijdstip).
  at: string;
  // I-430 (besluit 2026-12-14-opbouw-per-training.md): de opbouw begrenst ook per training. Alleen een opbouw die na die
  // bouw is aangenomen heeft dit veld; een oudere rekent zoals hij deed. `start`: de mediaan van de werksets per
  // krachttraining in je laatste vier weken met logs (zonder historie weg: dan geen grens in week 1).
  perTraining?: { start?: number };
}
// Hoeveel het volume per week hooguit stijgt, of minstens 1 set (advies 20 procent).
export const RAMP_STEPS: readonly number[] = [0.1, 0.15, 0.2];
export const RAMP_STEP_ADVICE = 0.2;
// Waar een lichte week vandaan komt: het voorstel aan het blokeinde (of los na het maximum), na een pauze (fase 6) of
// later een signaal (fase 8).
export const LIGHT_WEEK_SOURCES = ['blokeinde', 'pauze', 'signaal'] as const;
export type LightWeekSource = (typeof LIGHT_WEEK_SOURCES)[number];
export interface LightWeekRow {
  // De maandag van de week.
  weekStart: string;
  // Het deel van de sets dat blijft (0,5 is de helft), groter dan 0 en hoogstens 1.
  setsFactor: number;
  // Bedoeld voor de herstart na een pauze; fase 6 schrijft het niet (besluit 2026-12-07-krachtblok-fase-6-sets-en-geen-
  // gewicht.md): het gewicht na een pauze komt uit Na een pauze lichter beginnen. Een rij met dit veld blijft geldig.
  weightFactor?: number;
  from: LightWeekSource;
  // Wanneer de rij geschreven werd (ISO-tijdstip).
  at: string;
  // Teruggedraaid: wanneer. De rij blijft staan.
  undoneAt?: string;
}
// Hoeveel lichter (advies de helft) en hoogstens zoveel weken tussen twee lichte weken (advies 8).
export const LIGHT_WEEK_SETS: readonly number[] = [0.33, 0.5, 0.67];
export const LIGHT_WEEK_SETS_ADVICE = 0.5;
export const LIGHT_WEEK_MAX: readonly number[] = [6, 8, 10, 12];
export const LIGHT_WEEK_MAX_ADVICE = 8;
// Fase 6: minder sets na een pauze, na zoveel dagen zonder krachtlog (advies 28).
export const RESTART_DAYS: readonly number[] = [14, 21, 28, 42];
export const RESTART_DAYS_ADVICE = 28;
export type FocusLevel = 'onderhouden' | 'normaal' | 'meer';
// De groepen van de nadruk: FOCUS_ORDER uit focusAdvice.ts plus de romp (alleen bij Sterk voor de berg een doel).
// Hier en niet in focusAdvice.ts, omdat dit bestand onder de motor ligt; een test bewaakt dat ze gelijk lopen.
export const FOCUS_LEVEL_GROUPS = ['rug', 'borst', 'schouders', 'armen', 'benen', 'bil', 'kuit', 'romp'] as const;
export type FocusLevelGroup = (typeof FOCUS_LEVEL_GROUPS)[number];
export type FocusLevels = Partial<Record<FocusLevelGroup, FocusLevel>>;
export const FOCUS_LEVELS: readonly FocusLevel[] = ['onderhouden', 'normaal', 'meer'];
// Nooit meer dan drie groepen op meer (ontwerp 3.3).
export const MAX_FOCUS_MORE = 3;
// Plekken voor nadruk: automatisch (het advies) of een vast aantal.
export type FocusPlaces = 'auto' | 1 | 2 | 3;
export const FOCUS_PLACES: readonly FocusPlaces[] = ['auto', 1, 2, 3];
export const FOCUS_PLACES_ADVICE: FocusPlaces = 'auto';
// Sets per training van 60 minuten (ontwerp 3.4); 45 en 75 minuten rekenen naar verhouding (12 en 20 bij 16).
export const SETS_PER_SESSION: readonly number[] = [12, 14, 16, 18, 20];
export const SETS_PER_SESSION_ADVICE = 16;
// Eén wijziging van een spierbudget. Append-only: een rij wordt nooit herschreven of weggehaald.
export interface BudgetChange {
  date: string;
  muscle: MuscleGroup;
  from: number;
  to: number;
  reason: string;
}

export interface DumbbellRack {
  // The lightest dumbbell, the step up to `upToKg`, the step above that and the heaviest.
  startKg: number;
  stepKg: number;
  upToKg: number;
  thenStepKg: number;
  maxKg: number;
}

export type RangeUnit = 'kg' | 'lb';

// `startKg`, `endKg` and `stepKg` are in `unit` (absent = kg); the names stay as they were stored first.
export interface WeightRange {
  startKg: number;
  endKg: number;
  stepKg: number;
  unit?: RangeUnit;
  removedKg?: number[];
}

export const RANGE_LIMITS = { minKg: 0.25, maxKg: 500, maxCount: 200, maxRanges: 5 };
const KG_PER_LB = 0.45359237;
const r2n = (n: number) => Math.round(n * 100) / 100;
const r1n = (n: number) => Math.round(n * 10) / 10;

// Begin, eind en stap als lijst in kg: begin, begin + stap, ... tot het hoogste gewicht niet boven het eind.
// In kg afgerond op 0,01 tegen drijvende-kommafouten; in pond rekent het exact in pond en gaat pas daarna
// naar kg, op 0,1 kg. Leeg bij een ongeldig bereik.
export function weightsFromRange(start: number, end: number, step: number, unit: RangeUnit = 'kg'): number[] {
  // Dezelfde afronding als bij opslaan (cleanWeightRange), zodat wat je ziet is wat er bewaard wordt.
  [start, end, step] = [r2n(start), r2n(end), r2n(step)];
  if (rangeProblem(start, end, step, unit)) return [];
  const out = new Set<number>();
  // Harde grens: een rare stap kan de lus nooit laten doordraaien.
  for (let i = 0; i < RANGE_LIMITS.maxCount; i++) {
    const w = r2n(start + i * step);
    if (w > end + 1e-9) break;
    out.add(unit === 'lb' ? r1n(w * KG_PER_LB) : w);
  }
  return [...out];
}

// Waarom dit bereik niet kan, of undefined.
export function rangeProblem(start: number, end: number, step: number, unit: RangeUnit = 'kg'): string | undefined {
  const { minKg, maxKg, maxCount } = RANGE_LIMITS;
  const f = unit === 'lb' ? KG_PER_LB : 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(step)) return 'Vul begin, eind en stap in.';
  [start, end, step] = [r2n(start), r2n(end), r2n(step)];
  if (step < 0.01) return 'De stap is minstens 0,01.';
  if (start * f < minKg || end * f > maxKg) return `Een gewicht ligt tussen ${String(minKg).replace('.', ',')} en ${maxKg} kg.`;
  if (end < start) return 'Het eind ligt onder het begin.';
  if (Math.floor((end - start) / step + 1e-9) + 1 > maxCount) return `Hoogstens ${maxCount} gewichten.`;
  return undefined;
}

// Een blok in kg dat niet op zijn stap eindigt maar in pond wel: 4,5 tot 113 per 7 kg is 10 tot 250 lb per 15.
// Begin op een heel pond, een gangbare stap van 5, 10 of 15 lb (tot 8% ernaast), en een eind dat een
// heel aantal stappen verder ligt (tot 0,6 kg ernaast, want je typt het vaak afgerond). Anders undefined.
export function poundRangeFor(startKg: number, endKg: number, stepKg: number): { start: number; end: number; step: number } | undefined {
  if (rangeProblem(startKg, endKg, stepKg)) return undefined;
  const all = weightsFromRange(startKg, endKg, stepKg);
  if (all[all.length - 1] === endKg) return undefined;
  const startLb = Math.round(startKg / KG_PER_LB);
  if (startLb < 1 || Math.abs(startLb * KG_PER_LB - startKg) > 0.1) return undefined;
  const step = [5, 10, 15].map((lb) => ({ lb, off: Math.abs(stepKg - lb * KG_PER_LB) / (lb * KG_PER_LB) })).filter((c) => c.off <= 0.08).sort((a, b) => a.off - b.off)[0]?.lb;
  if (!step) return undefined;
  const n = Math.round((endKg / KG_PER_LB - startLb) / step);
  const endLb = startLb + n * step;
  if (n < 1 || Math.abs(endLb * KG_PER_LB - endKg) > 0.6) return undefined;
  return { start: startLb, end: endLb, step };
}

// Een bereik dat opgeslagen mag worden, of undefined.
function cleanWeightRange(raw: unknown): WeightRange | undefined {
  if (!isRecord(raw)) return undefined;
  const { startKg, endKg, stepKg } = raw;
  if (!isNum(startKg) || !isNum(endKg) || !isNum(stepKg)) return undefined;
  const unit: RangeUnit = raw.unit === 'lb' ? 'lb' : 'kg';
  const range = { startKg: r2n(startKg), endKg: r2n(endKg), stepKg: r2n(stepKg) };
  if (rangeProblem(range.startKg, range.endKg, range.stepKg, unit)) return undefined;
  const removed = Array.isArray(raw.removedKg) ? [...new Set(raw.removedKg.filter(isNum).map(r2n))].sort((a, b) => a - b).slice(0, RANGE_LIMITS.maxCount) : [];
  return { ...range, ...(unit === 'lb' ? { unit } : {}), ...(removed.length > 0 ? { removedKg: removed } : {}) };
}

export function cleanWeightRanges(raw: unknown): WeightRange[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw.map(cleanWeightRange).filter((r): r is WeightRange => !!r).slice(0, RANGE_LIMITS.maxRanges);
  return list.length > 0 ? list : undefined;
}

// De standen van een toestel: oplopend, zonder dubbele, hoogstens 40, elk tussen 0,25 en 500 kg.
export interface MachineStandList {
  kg: number[];
  only?: boolean;
}

export const STAND_LIMITS = { minKg: 0.25, maxKg: 500, maxCount: 40, maxExercises: 100 };

// De standen van een toestel zoals ze opgeslagen mogen worden, of undefined bij rommel. Een lege lijst
// blijft een lijst: dat is een toestel dat al ingelezen is. Meer dan 40: de lichtste 40.
export function cleanStandList(raw: unknown): MachineStandList | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.kg)) return undefined;
  const { minKg, maxKg, maxCount } = STAND_LIMITS;
  const kg = [...new Set(raw.kg.filter((n): n is number => isNum(n) && n >= minKg && n <= maxKg).map(r2n))].sort((a, b) => a - b).slice(0, maxCount);
  // Een lijst die niet leeg was en helemaal wegvalt is beschadigd: geen stil lege lijst, het toestel wordt opnieuw ingelezen.
  if (kg.length === 0 && raw.kg.length > 0) return undefined;
  return { kg, ...(raw.only === true ? { only: true } : {}) };
}

export interface GymProfile {
  id: string;
  name: string;
  // Empty bars, heaviest first.
  barsKg: number[];
  // Plates that come in pairs, as many as you need of each.
  platesKg: number[];
  dumbbells: DumbbellRack;
  // The step of cables and machines with a weight stack.
  stackStepKg: number;
  // Own step for one exercise (by exercise id), over the one above. For later.
  exerciseStepKg?: Record<string, number>;
  // The weights of one cable or stack machine in THIS gym (by exercise id), typed in by
  // you. The list goes before everything ASCEND learns or estimates there
  // (engine/machineWeights.ts, engine/strengthWeights.ts#candidatesFor).
  exerciseWeightsKg?: Record<string, number[]>;
  // The same machine as a range (start, end, step), like MacroFactor: more than one is fine, together
  // with the loose weights above the union. `removedKg` are weights of the range that the block does
  // not have (engine/machineWeights.ts#weightsFromRange).
  exerciseWeightRanges?: Record<string, WeightRange[]>;
  // Loose add-on weights (a plate or magnet) that you add to any weight of the block, for every
  // cable and stack machine in this gym. At most 3 (engine/machineWeights.ts#cleanAddOns).
  addOnKg?: number[];
  // Own choice per machine, over the gym's: a list replaces it, an empty list means none.
  exerciseAddOnKg?: Record<string, number[]>;
  // De standen per toestel (oefening-id): gewichten die op dat blok in deze sportschool bestaan omdat je ze
  // gebruikte (docs/beslissingen/2026-11-09-forge-toestelstanden.md, engine/toestelStanden.ts). Een sleutel,
  // ook met een lege lijst, betekent "ingelezen": wat je weghaalde komt niet terug. `only`: alleen deze
  // standen, de oude gesloten lijst. Afwezig: de oude stand van zaken (lijst en bereik hierboven).
  exerciseStandsKg?: Record<string, MachineStandList>;
  // Er zijn veiligheidsarmen of een rek met vangers: tot het uiterste gaan mag dan, ook met een stang
  // op je borst of schouders (engine/spotter.ts). Absent: er zijn er geen.
  spotterRack?: boolean;
  // Het gereedschap voor de warming-up in deze sportschool (data/strengthWarmup.ts). Afwezig: de standaard,
  // zonder elastiek; een lege lijst: alleen dumbbells en eigen gewicht (docs/beslissingen/2026-11-29-warming-up-kracht.md).
  warmupGear?: WarmupGear[];
  // Per plek van de warming-up de oefening die je met Ruilen koos (plek-id naar oefening-id).
  warmupPicks?: Record<string, string>;
  // Eigen gewicht en laadwijze van een toestel met schijven in deze sportschool (oefening-id), alleen vooruit: elke
  // wijziging is een nieuwe regel met een datum, een log leest de regel van zijn dag (engine/gymDevice.ts,
  // docs/beslissingen/2026-12-12-apparaten-per-sportschool.md). Afwezig: totaal, zonder eigen gewicht.
  exerciseMachine?: Record<string, MachineSetup[]>;
}

// Hoe een toestel met schijven geladen wordt, vanaf `since`. `baseKg`: het eigen gewicht of startgewicht dat in het
// getal zit (per kant: van één kant). `loading`: het getal is het totaal, of het gewicht van één kant.
export type MachineLoading = 'total' | 'per_side';
export interface MachineSetup {
  since: string;
  baseKg?: number;
  loading?: MachineLoading;
}

// De keuzes van "Veilige marge in een andere sportschool" (I-383), in procent; het advies is 10.
export const GYM_MARGINS = [0, 5, 10, 15, 20] as const;
export const GYM_MARGIN_ADVICE = 10;

export const MACHINE_SETUP_LIMITS = { maxBaseKg: 200, maxEntries: 12 };

// Een lijst regels die opgeslagen mag worden: geldige datum, eigen gewicht binnen de grens, oplopend op datum,
// één regel per dag (de laatste telt), hoogstens de nieuwste twaalf. Undefined als er niets bruikbaars staat.
export function cleanMachineSetups(raw: unknown): MachineSetup[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const byDay = new Map<string, MachineSetup>();
  for (const r of raw) {
    if (!isRecord(r) || typeof r.since !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.since)) continue;
    const baseKg = isNum(r.baseKg) && r.baseKg > 0 && r.baseKg <= MACHINE_SETUP_LIMITS.maxBaseKg ? Math.round(r.baseKg * 100) / 100 : undefined;
    const loading = r.loading === 'per_side' ? 'per_side' : r.loading === 'total' ? 'total' : undefined;
    byDay.set(r.since, { since: r.since, ...(baseKg !== undefined ? { baseKg } : {}), ...(loading ? { loading } : {}) });
  }
  const list = [...byDay.values()].sort((a, b) => a.since.localeCompare(b.since)).slice(-MACHINE_SETUP_LIMITS.maxEntries);
  return list.length > 0 ? list : undefined;
}

export interface StrengthSettings {
  // "Kracht meerekenen".
  enabled?: boolean;
  progression?: ProgressionFirst;
  workSets?: WorkSetsMode;
  warmup?: WarmupMode;
  warmupScope?: WarmupScope;
  // Opwarmset later dempen (engine/warmupLater.ts): een aanloopset op een patroon dat al warm is staat gedempt, met
  // één zin waarom. Absent: aan.
  warmupMuted?: boolean;
  // Widen the rep range for a while when the step of the machine is too coarse.
  widenRange?: boolean;
  // Up to how many reps to failure a set counts for the estimate (12, 15 or 20).
  estimateUpTo?: number;
  // Veilige marge in een andere sportschool (I-383): een toestel zonder trainingen hier krijgt een startschatting
  // uit de andere sportschool, zoveel procent lichter (engine/gymDevice.ts). 0, 5, 10, 15 of 20; absent: 10.
  gymMarginPct?: number;
  activeProfileId?: string;
  profiles?: GymProfile[];
  // The workout screen (components/forge/ForgeWorkout.tsx). The rest timer
  // starts by itself after a working set and after the last warm-up set.
  restAuto?: boolean;
  restAlert?: RestAlert;
  // Korter, Advies (standaard) of Langer dan de schatting per oefening; de rust bij een nieuwe oefening volgt de
  // volgende oefening (standaard), de vorige of geen timer. Een andere of ontbrekende waarde leest als het advies.
  restLength?: RestLength;
  restSwitch?: RestSwitch;
  // An old value (chime, bell, beep, boxing, whistle, gong) reads as the nearest new one (`readRestSound`).
  restSound?: RestSound;
  restVolume?: RestVolume;
  // A soft tick 10 seconds before the end of the rest (off by default).
  restPreTick?: boolean;
  // Another sound when the next thing is a new exercise rather than the next set (on by default).
  restNextExercise?: boolean;
  // Keep the screen on while the workout screen is open.
  keepScreenOn?: boolean;
  // Before "Wijzigingen doorvoeren": a weight you change shifts the next sets you did
  // not touch by the same difference. Only read, as the old answer for `carryMode`.
  carryWeights?: boolean;
  // A change of a working set goes on to later open sets: those that were exactly the
  // same take the new value ('equal', the advice), the weights shift by the same
  // difference ('shift', the old behaviour), or nothing ('off').
  carryMode?: CarryMode;
  // A small line "per kant 15 + 2,5" under a working set of a barbell exercise. Absent = off (decision
  // 2026-11-11-forge-kern-zichtbaar.md); the line that a weight does not fit exactly stays regardless.
  showPlates?: boolean;
  // After ticking a top set or the last set of an exercise, the quick question "Hoeveel over?" (0, 1, 2, 3+)
  // in the row (decision 2026-11-03-forge-na-de-eerste-vergelijking.md). Absent = on.
  quickRir?: boolean;
  // When the question comes (QuickRirMode); absent: 'twijfel', or 'uit' when quickRir is false (old back-ups).
  quickRirMode?: QuickRirMode;
  // Calisthenics in Forge (docs/beslissingen/2026-11-09-calisthenics-forge-rij.md), all absent = on.
  // "Stappen bij calisthenics": the step, the test and Stap lichter / Stap zwaarder on a ladder exercise.
  ladderRow?: boolean;
  // "Ging het netjes?" after a working set on a ladder step that reaches the floor (SetLog.clean).
  askClean?: boolean;
  // "Band bij optrekken en dip": the band choice on Pull-Up and Dip (SetLog.band).
  askBand?: boolean;
  // "Stap voorstellen" (docs/beslissingen/2026-11-09-calisthenics-stapvoorstel.md): a step up or down on a ladder as a
  // proposal with Akkoord in Forge. Absent = on. Never plans anything by itself.
  stepProposal?: boolean;
  // "Gemiste training samenvoegen" (I-382, docs/beslissingen/2026-12-12-samenvoegen-basis.md): een gemiste
  // krachttraining als voorstel met Akkoord samen met een andere van dezelfde week. Absent = on. Plant nooit zelf.
  mergeMissed?: boolean;
  // Hoogstens bij samenvoegen. Absent = je tijdsgrens.
  mergeCap?: MergeCap;
  // "Gemiste sets bijvullen" (I-387, docs/beslissingen/2026-12-12-bijvullen.md): sets van een gemiste krachttraining
  // als voorstel met Akkoord in een latere training van dezelfde week. Absent = on. Plant nooit zelf.
  topUpMissed?: boolean;
  // Hoogstens zoveel procent extra sets bij bijvullen. Absent = 20.
  topUpExtra?: TopUpExtra;
  // Welk deel van het tekort boven je kern terugkomt. Absent = de helft.
  topUpAbove?: TopUpAbove;
  // "Ijkset" (docs/beslissingen/2026-11-09-ijkset.md): eens per vier weken een kaart in Forge die een set voorstelt bij
  // één hoofdoefening, zo ver als netjes gaat. Absent = on. Pas na Akkoord komt er een set bij.
  calibration?: boolean;
  // De stand van de ijkset (docs/beslissingen/2026-11-15-ijkset-automatisch.md): Vragen (het advies), Automatisch erbij
  // of Uit. Afwezig: 'vragen', of 'uit' als calibration false is (oude back-ups).
  calibrationMode?: CalibrationMode;
  // De timer bij de warming-up: zelf starten (advies), vanzelf de volgende na een vinkje, of geen timer.
  warmupTimer?: WarmupTimer;
  // De dag van de laatste Akkoord op een ijkset (yyyy-mm-dd); daarna vier weken niets.
  calibratedAt?: string;
  // "Hoe goed kent Forge je" (docs/beslissingen/2026-11-09-hoe-goed-kent-forge-je.md): het blok op de Forge-pagina met
  // hoe goed de voorspelling klopte, hoe vaak je bijstuurde en of je sterker wordt. Absent = on. Alleen tekst.
  knowsYou?: boolean;
  // The block "Geschatte 1RM" with a trend on the Forge page.
  showOneRm?: boolean;
  // The choice between the 1RM and the working weight on the cards of Forge, one
  // for all cards (the switch on a card sets it). Only matters while showOneRm is on.
  oneRmView?: OneRmView;
  // The 1RM from the MacroFactor export, as a line next to ASCEND's own estimate.
  showMacroFactorOneRm?: boolean;
  // The moments the numbers on Forge are set against ("4 en 8 weken geleden").
  compareWeeks?: CompareWeeks;
  // The order of the list on Forge.
  listSort?: ForgeSort;
  // De woorden in Forge: gewoon (Plan, Over) of vaktaal (Voorschrift, RIR). Alleen wat je ziet.
  words?: ForgeWords;
  // The small lines next to the number: reps at the same weight, top weight, volume.
  showExtras?: boolean;
  // A small line per exercise in the list on Forge, and the chart when a row opens.
  showTrendLines?: boolean;
  // Your own rest per exercise (by exercise id), in seconds, over the estimate.
  restSeconds?: Record<string, number>;
  // A pinned note per exercise (by exercise id): seat position, grip.
  exerciseNotes?: Record<string, string>;
  // Older backups: "Gewichten van toestellen leren" as a switch. Read as
  // `stackWeights` ('profile' for false, the advice otherwise); never written.
  learnStacks?: boolean;
  stackWeights?: StackWeights;
  // After more than four weeks without the exercise the proposal starts a little lighter (default on).
  lighterAfterBreak?: boolean;
  dumbbellLog?: DumbbellLog;
  // Fatigue per working set: learned per exercise (default) or a fixed 3%.
  fatigue?: FatigueMode;
  // Show the block "ASCEND naast MacroFactor" at the bottom of Forge (default off).
  showComparison?: boolean;
  // The day the quiet measuring began (ISO), to see the weeks since apart.
  checkFrom?: string;
  // Forge stelt tijdens de training een lichter gewicht voor na een set die te
  // zwaar was (default on). Always a proposal, never by itself.
  adjustLive?: boolean;
  // "Zwaarder voorstellen in de training" (I-384, default on): na een set die beter ging dan gevraagd stelt Forge een
  // zwaarder gewicht voor de open sets voor. Altijd een voorstel, nooit vanzelf
  // (docs/beslissingen/2026-12-12-forge-stelt-zwaarder-voor.md).
  adjustHeavier?: boolean;
  // I-398: de stand van Zwaarder voorstellen. Zelf zetten past het voorstel meteen toe (met Ongedaan maken), Eerst
  // vragen is het voorstel van I-384, Uit niets. Zonder waarde: Uit als `adjustHeavier` false is, anders Zelf zetten
  // (docs/beslissingen/2026-12-12-forge-zet-zwaarder-zelf.md). `adjustHeavier` volgt mee (aan tenzij Uit).
  heavierMode?: HeavierMode;
  // "Forge rekent mee" (default on, docs/beslissingen/2026-11-03-forge-rekent-mee.md): een ander gewicht
  // in een open werkset krijgt de herhalingen die je daarbij waarschijnlijk haalt, na een afgevinkte set
  // die anders ging dan gevraagd wordt de volgende open set bijgesteld, en wie de bovenkant van het bereik
  // haalde met de gevraagde RIR krijgt de volgende keer meteen de kleinste stap zwaarder.
  reckon?: boolean;
  // "Standen onthouden" (default on, docs/beslissingen/2026-11-09-forge-toestelstanden.md): Forge onthoudt de
  // gewichten die je op een kabel of toestel met blok afvinkt als standen (engine/toestelStanden.ts). Uit: er
  // komen geen standen bij en er wordt niets ingelezen; bestaande standen blijven werken.
  learnStands?: boolean;
  // "Afvinken telt als het doel" (default on, docs/beslissingen/2026-11-08-forge-afvinken-doel.md): een
  // werkset die je afvinkte zonder RIR en die ging zoals gevraagd, telt met de RIR van het doel
  // (engine/assumedSets.ts). Bij twijfel vraagt Forge "Hoeveel over?". Uit: zoals voor 8 november.
  assumedCounts?: boolean;
  // "Gelaten doel telt als antwoord" (default on, docs/beslissingen/2026-12-14-gelaten-doel-telt-als-antwoord.md): een
  // afgevinkte werkset die je zelf aanraakte (andere herhalingen of ander gewicht dan Forge vroeg) en waar je het doel in
  // het bolletje liet staan, telt als je eigen RIR. Alleen een regel bij het lezen; een log verandert nooit.
  leftCounts?: boolean;
  // De melding bij Gelaten doel telt als antwoord is begrepen (Forge-pagina). Raakt geen getal.
  leftNoticeSeen?: boolean;
  // "Vermoeidheid tussen oefeningen" (default on, docs/beslissingen/2026-11-09-forge-vermoeidheid-tussen-oefeningen.md):
  // staan er meer harde sets voor dezelfde spieren voor een oefening dan je normaal deed, dan begint de eerste set
  // iets lichter (engine/forgeCrossFatigue.ts). Uit: alleen de vermoeidheid binnen een oefening telt.
  crossFatigue?: boolean;
  // Zonder spotter: Forge schrijft bij een stangoefening waar falen gevaarlijk is minstens 1 herhaling
  // in reserve voor, tenzij de sportschool veiligheidsarmen heeft (default on). Nooit een blokkade:
  // 0 invullen kan altijd (engine/spotter.ts).
  noSpotter?: boolean;
  // The RIR field of a working set: empty with the aim as a hint (default), or the aim as value.
  rirPrefill?: RirPrefill;
  // The strength program read in from MacroFactor, after Akkoord: it fills the
  // strength templates (engine/macrofactorProgram.ts). Absent: ASCEND's own.
  program?: StoredStrengthProgram;
  // Spieren voor de berg (docs/beslissingen/2026-11-02-forge-herinrichting.md): bij een bergdoel een melding in
  // de weekterugblik als kuiten, scheen of bilspieren weinig kregen, en bij Ruilen zo'n oefening voorop bij
  // gelijke keuze (default on). Plant nooit zelf iets.
  mountainMuscles?: boolean;
  // Enkel en evenwicht binnen Spieren voor de berg (docs/beslissingen/2026-11-11-enkel-evenwicht.md): ook een
  // voorstel voor werk op één been (default on). Optioneel en defensief gelezen; een oude back-up heeft het niet.
  mountainBalance?: boolean;
  // Oefeningen die je na zo'n voorstel met Akkoord aan een training toevoegde (engine/addedExercises.ts).
  addedExercises?: AddedExercises;
  // Ladderstappen die je na zo'n voorstel met Akkoord in een training zette (engine/stepSwaps.ts).
  stepSwaps?: StepSwaps;
  // Forge slim (docs/ontwerp forge slim, stap 3). Alles optioneel; een oude back-up heeft het niet en blijft vast.
  forgeMode?: ForgeMode;
  strengthAim?: StrengthAim;
  // Als het niet past (A1, I6): 'tijd' (het advies) laat een spier onder zijn minimum zakken als de grens anders
  // niet haalbaar is; 'minimum' houdt elk minimum, ook als de training dan langer duurt.
  forgeWhenStuck?: ForgeWhenStuck;
  // Volgorde bij inkorten (I-392): 'rendement' (het advies) haalt eerst een set weg bij de spier die deze week al het
  // meest krijgt; 'vulgraad' bij de spier die naar verhouding van zijn doel het volst zit. Overschot gaat bij allebei eerst.
  forgeTrimOrder?: ForgeTrimOrder;
  // Per strategie-id. Leeg is geldig.
  forgePlan?: Record<string, ForgePlanEntry>;
  // Append-only historie van budgetwijzigingen (CLAUDE.md: historie is append-only).
  budgetChanges?: BudgetChange[];
  // Krachtblok-wizard (ontwerp 3.3 tot 3.5 en 5.2). Alles optioneel; zonder geldt het advies.
  focusPlaces?: FocusPlaces;
  setsPerSession?: number;
  // Benen en bil niet op meer bij twee of meer beenzware loopdagen (advies aan).
  spareLegs?: boolean;
  // Een plek minder bij drie of meer beenzware loopdagen (advies uit).
  fewerPlacesWhenRunning?: boolean;
  // Herhalingen volgen je doel bij trainingen die de app samenstelt (advies aan; werkt vanaf fase 2).
  repsFollowAim?: boolean;
  // Krachtblok-wizard fase 4 (ontwerp 4.2 en 6.4): je niveau met gewichten. Een lijst die alleen groeit; het
  // niveau van nu is de laatste regel zonder `part` (engine/strengthLevel.ts). Nooit een vlag, nooit herschreven.
  levelHistory?: LevelEntry[];
  // Per mijlpaal (de id van de rij in storage/strengthMilestones.ts) de dag van Liever niet op het voorstel.
  levelAsked?: Record<string, string>;
  // Eén niveau of een niveau per onderdeel. Ontbreekt het of staat er iets onbekends, dan geldt één niveau.
  levelMode?: LevelMode;
  // Krachtblok-wizard fase 5 (ontwerp 7.2): de lichte week aan het blokeinde aan of uit (advies aan), hoogstens zoveel
  // weken ertussen (advies 8) en hoeveel sets blijven (advies de helft).
  lightWeek?: boolean;
  lightWeekMax?: number;
  lightWeekSets?: number;
  // Fase 6 (ontwerp 8.4, besluit 2026-12-07-krachtblok-fase-6-sets-en-geen-gewicht.md): na een pauze een voorstel voor
  // minder sets (advies aan), na zoveel dagen zonder krachtlog (advies 28).
  restartAfterBreak?: boolean;
  restartDays?: number;
  // I-385: een nieuw blok begint bij je echte volume (advies aan) en stijgt hooguit zoveel per week (advies 0,2).
  rampOn?: boolean;
  rampStep?: number;
}

// Waar een regel in levelHistory vandaan komt: de vraag bij de start, een voorstel met Akkoord, of je eigen keuze.
export const LEVEL_SOURCES = ['profiel', 'voorstel', 'zelf'] as const;
export type LevelSource = (typeof LEVEL_SOURCES)[number];
export const STRENGTH_LEVELS: readonly StrengthLevel[] = ['beginner', 'gevorderd', 'ervaren'];
export const LEVEL_MODES = ['een', 'onderdeel'] as const;
export type LevelMode = (typeof LEVEL_MODES)[number];

export interface LevelEntry {
  level: StrengthLevel;
  // JJJJ-MM-DD: vanaf welke dag.
  from: string;
  source: LevelSource;
  // Waarom, in één korte zin of een verwijzing naar de mijlpaal (`lift:squat:2|man`). Mag leeg zijn.
  reason?: string;
  // Alleen in de stand Per onderdeel: `boven` of `benen`. Een regel met `part` telt in de stand Eén niveau niet.
  part?: StrengthPart;
  // Wanneer de regel geschreven werd (ISO-tijdstip, storage/strengthLevelWrite.ts). Optioneel: oudere regels hebben
  // het niet. Zet een mijlpaal en een keuze op dezelfde dag op volgorde (R31).
  at?: string;
}

// Een ISO-tijdstip zoals de app het schrijft (new Date().toISOString()), anders undefined.
export const isoMoment = (v: unknown): string | undefined => (typeof v === 'string' && v.length <= 40 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) && Number.isFinite(Date.parse(v)) ? v : undefined);

export interface ResolvedStrengthSettings {
  enabled: boolean;
  progression: ProgressionFirst;
  workSets: WorkSetsMode;
  warmup: WarmupMode;
  warmupScope: WarmupScope;
  warmupMuted: boolean;
  widenRange: boolean;
  estimateUpTo: number;
  profile: GymProfile;
  // Alle sportscholen, om bij een log die van zijn eigen training te vinden.
  profiles: GymProfile[];
  restAuto: boolean;
  restAlert: RestAlert;
  restLength: RestLength;
  restSwitch: RestSwitch;
  restSound: RestSound;
  restVolume: RestVolume;
  restPreTick: boolean;
  restNextExercise: boolean;
  keepScreenOn: boolean;
  carryMode: CarryMode;
  showPlates: boolean;
  quickRir: boolean;
  quickRirMode: QuickRirMode;
  ladderRow: boolean;
  askClean: boolean;
  askBand: boolean;
  stepProposal: boolean;
  mergeMissed: boolean;
  mergeCap: MergeCap;
  topUpMissed: boolean;
  topUpExtra: TopUpExtra;
  topUpAbove: TopUpAbove;
  calibration: boolean;
  calibrationMode: CalibrationMode;
  warmupTimer: WarmupTimer;
  calibratedAt?: string;
  knowsYou: boolean;
  showOneRm: boolean;
  oneRmView: OneRmView;
  showMacroFactorOneRm: boolean;
  compareWeeks: CompareWeeks;
  listSort: ForgeSort;
  words: ForgeWords;
  showExtras: boolean;
  showTrendLines: boolean;
  restSeconds: Record<string, number>;
  exerciseNotes: Record<string, string>;
  // True unless the steps of the profile are chosen (derived from `stackWeights`).
  learnStacks: boolean;
  stackWeights: StackWeights;
  lighterAfterBreak: boolean;
  dumbbellLog: DumbbellLog;
  fatigue: FatigueMode;
  showComparison: boolean;
  checkFrom: string;
  adjustLive: boolean;
  adjustHeavier: boolean;
  heavierMode: HeavierMode;
  gymMarginPct: number;
  reckon: boolean;
  learnStands: boolean;
  assumedCounts: boolean;
  leftCounts: boolean;
  crossFatigue: boolean;
  noSpotter: boolean;
  rirPrefill: RirPrefill;
  mountainMuscles: boolean;
  mountainBalance: boolean;
  forgeMode: ForgeMode;
  strengthAim: StrengthAim;
  forgeWhenStuck: ForgeWhenStuck;
  forgeTrimOrder: ForgeTrimOrder;
  focusPlaces: FocusPlaces;
  setsPerSession: number;
  spareLegs: boolean;
  fewerPlacesWhenRunning: boolean;
  repsFollowAim: boolean;
  lightWeek: boolean;
  lightWeekMax: number;
  lightWeekSets: number;
  restartAfterBreak: boolean;
  restartDays: number;
  rampOn: boolean;
  rampStep: number;
}

// The day the quiet measuring began. A choice of the owner, kept here and not in a component.
export const DEFAULT_CHECK_FROM = '2026-10-24';

const DEFAULT_PROFILE_ID = 'standaard';

export const DEFAULT_PROFILE: GymProfile = {
  id: DEFAULT_PROFILE_ID,
  name: 'Mijn sportschool',
  barsKg: [20, 15],
  platesKg: [1.25, 2.5, 5, 10, 15, 20, 25],
  dumbbells: { startKg: 2, stepKg: 2, upToKg: 10, thenStepKg: 2.5, maxKg: 50 },
  stackStepKg: 5,
};


function weightList(raw: unknown, min: number, max: number, maxCount: number): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = [...new Set(raw.filter(isNum).filter((n) => n >= min && n <= max).map((n) => Math.round(n * 100) / 100))];
  return list.length > 0 && list.length <= maxCount ? list : undefined;
}

function stepValue(raw: unknown, fallback: number): number {
  return isNum(raw) && raw >= 0.25 && raw <= 50 ? Math.round(raw * 100) / 100 : fallback;
}

function normalizeRack(raw: unknown): DumbbellRack {
  const d = DEFAULT_PROFILE.dumbbells;
  const r = isRecord(raw) ? raw : {};
  const startKg = isNum(r.startKg) && r.startKg >= 0.5 && r.startKg <= 20 ? r.startKg : d.startKg;
  const stepKg = stepValue(r.stepKg, d.stepKg);
  const thenStepKg = stepValue(r.thenStepKg, d.thenStepKg);
  const upToKg = isNum(r.upToKg) && r.upToKg >= startKg && r.upToKg <= 100 ? r.upToKg : Math.max(d.upToKg, startKg);
  const maxKg = isNum(r.maxKg) && r.maxKg >= upToKg && r.maxKg <= 200 ? r.maxKg : Math.max(d.maxKg, upToKg);
  return { startKg, stepKg, upToKg, thenStepKg, maxKg };
}

// Limits of a loose add-on weight (a plate or magnet added to the block).
export const ADD_ON_LIMITS = { minKg: 0.25, maxKg: 25, maxCount: 3 };

// Tussengewichten die opgeslagen mogen worden: binnen de grenzen, zonder dubbele, oplopend, hoogstens
// drie (de lichtste). Undefined als er niets bruikbaars staat.
export function cleanAddOns(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const { minKg, maxKg, maxCount } = ADD_ON_LIMITS;
  const list = [...new Set(raw.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= minKg && n <= maxKg).map((n) => Math.round(n * 100) / 100))].sort((a, b) => a - b);
  return list.length > 0 ? list.slice(0, maxCount) : undefined;
}

// De keuze van een toestel: een lege lijst is "geen tussengewicht"; undefined is "zoals de sportschool".
export function cleanAddOnOverride(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.length === 0 ? [] : cleanAddOns(raw);
}

// Het gereedschap en de keuzes van de warming-up: bekende waarden, ontdubbeld, in vaste volgorde. Een lijst die
// alleen rommel had valt weg (dan de standaard); een lege lijst blijft leeg.
function cleanWarmupFields(raw: Record<string, unknown>): Pick<GymProfile, 'warmupGear' | 'warmupPicks'> {
  const out: Pick<GymProfile, 'warmupGear' | 'warmupPicks'> = {};
  if (Array.isArray(raw.warmupGear)) {
    const gear = WARMUP_GEAR.filter((g) => (raw.warmupGear as unknown[]).includes(g));
    if (gear.length > 0 || raw.warmupGear.length === 0) out.warmupGear = gear;
  }
  if (isRecord(raw.warmupPicks)) {
    const entries = Object.entries(raw.warmupPicks)
      .filter((e): e is [string, string] => e[0].length > 0 && e[0].length <= 40 && typeof e[1] === 'string' && e[1].length > 0 && e[1].length <= 60)
      .slice(0, 20);
    if (entries.length > 0) out.warmupPicks = Object.fromEntries(entries);
  }
  return out;
}

// A profile that can be stored, or nothing.
export function normalizeProfile(raw: unknown): GymProfile | undefined {
  if (!isRecord(raw) || typeof raw.id !== 'string' || raw.id.trim() === '' || raw.id.length > 40) return undefined;
  const bars = weightList(raw.barsKg, 1, 40, 6)?.sort((a, b) => b - a);
  const plates = weightList(raw.platesKg, 0.25, 50, 12)?.sort((a, b) => a - b);
  let exerciseStepKg: Record<string, number> | undefined;
  if (isRecord(raw.exerciseStepKg)) {
    const entries = Object.entries(raw.exerciseStepKg).filter((e): e is [string, number] => e[0].length <= 60 && isNum(e[1]) && e[1] >= 0.25 && e[1] <= 50);
    if (entries.length > 0) exerciseStepKg = Object.fromEntries(entries);
  }
  let exerciseWeightsKg: Record<string, number[]> | undefined;
  if (isRecord(raw.exerciseWeightsKg)) {
    const entries = Object.entries(raw.exerciseWeightsKg)
      .filter(([id]) => id.length > 0 && id.length <= 60)
      .map(([id, list]): [string, number[] | undefined] => [id, weightList(list, 0.25, 500, 40)?.sort((a, b) => a - b)])
      .filter((e): e is [string, number[]] => !!e[1])
      .slice(0, 100);
    if (entries.length > 0) exerciseWeightsKg = Object.fromEntries(entries);
  }
  let exerciseWeightRanges: Record<string, WeightRange[]> | undefined;
  if (isRecord(raw.exerciseWeightRanges)) {
    const entries = Object.entries(raw.exerciseWeightRanges)
      .filter(([id]) => id.length > 0 && id.length <= 60)
      .map(([id, list]): [string, WeightRange[] | undefined] => [id, cleanWeightRanges(list)])
      .filter((e): e is [string, WeightRange[]] => !!e[1])
      .slice(0, 100);
    if (entries.length > 0) exerciseWeightRanges = Object.fromEntries(entries);
  }
  let exerciseStandsKg: Record<string, MachineStandList> | undefined;
  if (isRecord(raw.exerciseStandsKg)) {
    const entries = Object.entries(raw.exerciseStandsKg)
      .filter(([id]) => id.length > 0 && id.length <= 60)
      .map(([id, v]): [string, MachineStandList | undefined] => [id, cleanStandList(v)])
      .filter((e): e is [string, MachineStandList] => !!e[1])
      .slice(0, STAND_LIMITS.maxExercises);
    if (entries.length > 0) exerciseStandsKg = Object.fromEntries(entries);
  }
  const addOnKg = cleanAddOns(raw.addOnKg);
  let exerciseAddOnKg: Record<string, number[]> | undefined;
  if (isRecord(raw.exerciseAddOnKg)) {
    const entries = Object.entries(raw.exerciseAddOnKg)
      .filter(([id]) => id.length > 0 && id.length <= 60)
      .map(([id, list]): [string, number[] | undefined] => [id, cleanAddOnOverride(list)])
      .filter((e): e is [string, number[]] => !!e[1])
      .slice(0, 100);
    if (entries.length > 0) exerciseAddOnKg = Object.fromEntries(entries);
  }
  let exerciseMachine: Record<string, MachineSetup[]> | undefined;
  if (isRecord(raw.exerciseMachine)) {
    const entries = Object.entries(raw.exerciseMachine)
      .filter(([id]) => id.length > 0 && id.length <= 60)
      .map(([id, list]): [string, MachineSetup[] | undefined] => [id, cleanMachineSetups(list)])
      .filter((e): e is [string, MachineSetup[]] => !!e[1])
      .slice(0, 100);
    if (entries.length > 0) exerciseMachine = Object.fromEntries(entries);
  }
  return {
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name.trim().slice(0, 40) : DEFAULT_PROFILE.name,
    barsKg: bars ?? DEFAULT_PROFILE.barsKg,
    platesKg: plates ?? DEFAULT_PROFILE.platesKg,
    dumbbells: normalizeRack(raw.dumbbells),
    stackStepKg: stepValue(raw.stackStepKg, DEFAULT_PROFILE.stackStepKg),
    ...(exerciseStepKg ? { exerciseStepKg } : {}),
    ...(exerciseWeightsKg ? { exerciseWeightsKg } : {}),
    ...(exerciseWeightRanges ? { exerciseWeightRanges } : {}),
    ...(exerciseStandsKg ? { exerciseStandsKg } : {}),
    ...(addOnKg ? { addOnKg } : {}),
    ...(exerciseAddOnKg ? { exerciseAddOnKg } : {}),
    ...(raw.spotterRack === true ? { spotterRack: true } : {}),
    ...cleanWarmupFields(raw),
    ...(exerciseMachine ? { exerciseMachine } : {}),
  };
}

const PROGRESSIONS: ProgressionFirst[] = ['weight_first', 'reps_first'];
const WORK_SETS: WorkSetsMode[] = ['descending', 'equal'];
const WARMUPS: WarmupMode[] = ['smart', 'scheme', 'off'];
const WARMUP_SCOPES: WarmupScope[] = ['group', 'exercise'];
const ONE_RM_VIEWS: OneRmView[] = ['one_rm', 'work_weight'];
const COMPARE_WEEKS: CompareWeeks[] = ['4_8', '2_4', '8_12', '12_26'];
const FORGE_SORTS: ForgeSort[] = ['most', 'recent', 'name'];
type CarryMode = 'equal' | 'shift' | 'off';
const CARRY_MODES: CarryMode[] = ['equal', 'shift', 'off'];
const RIR_PREFILLS: RirPrefill[] = ['hint', 'target'];
const QUICK_RIR_MODES: QuickRirMode[] = ['twijfel', 'vaker', 'uit'];
const CALIBRATION_MODES: CalibrationMode[] = ['vragen', 'automatisch', 'uit'];
const WARMUP_TIMERS: WarmupTimer[] = ['zelf', 'vanzelf', 'uit'];
const HEAVIER_MODES: HeavierMode[] = ['zelf', 'vragen', 'uit'];
const DUMBBELL_LOGS: DumbbellLog[] = ['auto', 'each', 'total'];
const FATIGUE_MODES: FatigueMode[] = ['learned', 'fixed'];
const STACK_WEIGHTS: StackWeights[] = ['learned', 'used_only', 'profile'];
const FORGE_MODES: ForgeMode[] = ['slim', 'vast'];
// I-386 (2026-12-12): het doel `uiterlijk` heet `hypertrofie` (label Hypertrofie (spieropbouw)). Alleen de nieuwe waarde
// wordt geschreven; de oude lees je nog: een back-up en een concept van voor deze stap geven hypertrofie. Een oudere
// app-versie kent `hypertrofie` niet en valt op het advies terug, en dat was `uiterlijk`: hetzelfde doel. De andere
// code-namen (kracht, lopen_bergen, fitheid) blijven, want een onbekende waarde valt weg.
const STRENGTH_AIMS: StrengthAim[] = ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'];
export function readStrengthAim(v: unknown): StrengthAim | undefined {
  if (v === 'uiterlijk') return 'hypertrofie';
  return STRENGTH_AIMS.find((a) => a === v);
}
const FORGE_WHEN_STUCK: ForgeWhenStuck[] = ['tijd', 'minimum'];
export const FORGE_WHEN_STUCK_ADVICE: ForgeWhenStuck = 'tijd';
const FORGE_TRIM_ORDER: ForgeTrimOrder[] = ['rendement', 'vulgraad'];
export const FORGE_TRIM_ORDER_ADVICE: ForgeTrimOrder = 'rendement';
export const FORGE_MODE_ADVICE: ForgeMode = 'vast';
export const STRENGTH_AIM_ADVICE: StrengthAim = 'hypertrofie';
export const FORGE_PLAN_LIMITS = { maxEntries: 20, maxIdLength: 60, maxMuscles: MUSCLE_GROUPS.length };
export const BUDGET_CHANGE_LIMITS = { maxRows: 2000, maxReason: 200, maxSets: 40 };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
// Een echte kalenderdag, niet 2026-02-31.
function isRealDay(v: unknown): v is string {
  if (typeof v !== 'string' || !DAY_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
const isMuscle = (v: unknown): v is MuscleGroup => typeof v === 'string' && (MUSCLE_GROUPS as readonly string[]).includes(v);

const isLevel = (v: unknown): v is FocusLevel => typeof v === 'string' && (FOCUS_LEVELS as readonly string[]).includes(v);

// Niveaus per groep: een onbekende groep of een onbekend niveau valt weg; meer dan drie keer meer wordt de eerste
// drie in de vaste volgorde (de rest valt weg). Leeg of geen record: undefined.
export function cleanFocusLevels(raw: unknown): FocusLevels | undefined {
  if (!isRecord(raw)) return undefined;
  // Meer: de eerste drie in de vaste volgorde (FOCUS_ORDER, dus rug voor borst), ook als de back-up ze anders zet.
  const keep = new Set(FOCUS_LEVEL_GROUPS.filter((g) => raw[g] === 'meer').slice(0, MAX_FOCUS_MORE));
  const out: FocusLevels = {};
  // De sleutels in de volgorde van de back-up, zodat heen en terug gelijk blijft (R8); focusPlan.ts rekent toch in groepsvolgorde.
  for (const g of Object.keys(raw).filter((k): k is FocusLevelGroup => (FOCUS_LEVEL_GROUPS as readonly string[]).includes(k))) {
    const v = raw[g];
    if (!isLevel(v)) continue;
    if (v === 'meer' && !keep.has(g)) continue;
    out[g] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export const LIGHT_WEEK_LIMITS = { maxRows: 200 };
const isFactor = (v: unknown): v is number => isNum(v) && v > 0 && v <= 1;
// Een kapotte rij: geen echte maandag, geen factor tussen 0 en 1, een onbekende bron of geen tijdstip. Verder blijft de
// rij zoals hij was.
export function intactLightWeek(raw: unknown): LightWeekRow | undefined {
  if (!isRecord(raw) || !isRealDay(raw.weekStart) || !isFactor(raw.setsFactor)) return undefined;
  const from = LIGHT_WEEK_SOURCES.find((v) => v === raw.from);
  const at = isoMoment(raw.at);
  if (!from || !at) return undefined;
  if (raw.weightFactor !== undefined && !isFactor(raw.weightFactor)) return undefined;
  if (raw.undoneAt !== undefined && !isoMoment(raw.undoneAt)) return undefined;
  return {
    weekStart: raw.weekStart,
    setsFactor: raw.setsFactor,
    ...(raw.weightFactor !== undefined ? { weightFactor: raw.weightFactor as number } : {}),
    from,
    at,
    ...(raw.undoneAt !== undefined ? { undoneAt: raw.undoneAt as string } : {}),
  };
}

// Wat een back-up van lightWeeks bewaart: alle rijen die niet kapot zijn, in hun eigen volgorde.
export function cleanLightWeeks(raw: unknown): LightWeekRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map(intactLightWeek).filter((r): r is LightWeekRow => !!r);
}

// Hoeveel rijen van lightWeeks in een ruw forgePlan kapot zijn (ze vallen weg en tellen, R41).
export function brokenLightWeeks(raw: unknown): number {
  if (!isRecord(raw)) return 0;
  let n = 0;
  for (const value of Object.values(raw)) {
    if (!isRecord(value) || !Array.isArray(value.lightWeeks)) continue;
    n += value.lightWeeks.length - (cleanLightWeeks(value.lightWeeks)?.length ?? 0);
  }
  return n;
}

function cleanFocus(raw: unknown): ForgePlanEntry['focus'] | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.muscles) || !isRealDay(raw.from)) return undefined;
  const muscles = [...new Set(raw.muscles.filter(isMuscle))].slice(0, FORGE_PLAN_LIMITS.maxMuscles);
  const levels = raw.levels === undefined ? undefined : cleanFocusLevels(raw.levels);
  // Met niveaus mag `muscles` leeg zijn (niets op meer); zonder is een lege focus geen focus.
  if (levels) return { muscles, from: raw.from, levels };
  return muscles.length > 0 ? { muscles, from: raw.from } : undefined;
}

// Wat een back-up van forgePlan bewaart. Een leeg record blijft (leeg is geldig); een kapotte focus valt weg,
// de strategie zelf blijft staan.
export function cleanForgePlan(raw: unknown): Record<string, ForgePlanEntry> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, ForgePlanEntry> = {};
  let n = 0;
  for (const [id, value] of Object.entries(raw)) {
    if (id.length === 0 || id.length > FORGE_PLAN_LIMITS.maxIdLength || n >= FORGE_PLAN_LIMITS.maxEntries) continue;
    if (!isRecord(value)) continue;
    const entry: ForgePlanEntry = {};
    const focus = cleanFocus(value.focus);
    if (focus) entry.focus = focus;
    const light = cleanLightWeeks(value.lightWeeks);
    if (light) entry.lightWeeks = light;
    if (isRealDay(value.lightAsked)) entry.lightAsked = value.lightAsked;
    if (isRealDay(value.restartAsked)) entry.restartAsked = value.restartAsked;
    const ramp = cleanRamp(value.ramp);
    if (ramp) entry.ramp = ramp;
    if (Array.isArray(value.rampFull)) entry.rampFull = [...new Set(value.rampFull.filter(isRealDay))].slice(0, LIGHT_WEEK_LIMITS.maxRows);
    if (Array.isArray(value.rampRows)) entry.rampRows = value.rampRows.map(intactRampRow).filter((r): r is RampRow => !!r).slice(0, LIGHT_WEEK_LIMITS.maxRows);
    if (isRealDay(value.rampAsked)) entry.rampAsked = value.rampAsked;
    const level = cleanBlockLevel(value.level);
    if (level) entry.level = level;
    const acceptedAt = isoMoment(value.acceptedAt);
    if (acceptedAt) entry.acceptedAt = acceptedAt;
    out[id] = entry;
    n++;
  }
  return out;
}

// De sets per spier van een opbouw: alleen bekende spieren met een getal van 0 tot 100.
function cleanRampSets(raw: unknown): Partial<Record<MuscleGroup, number>> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Partial<Record<MuscleGroup, number>> = {};
  for (const [m, v] of Object.entries(raw)) if (isMuscle(m) && isNum(v) && v >= 0 && v <= 100) out[m] = v;
  return out;
}

// Een opbouw (I-385) is heel of valt weg: een echte maandag, beide lijsten en een tijdstip.
export function cleanRamp(raw: unknown): RampEntry | undefined {
  if (!isRecord(raw) || !isRealDay(raw.from)) return undefined;
  const start = cleanRampSets(raw.start);
  const full = cleanRampSets(raw.full);
  const at = isoMoment(raw.at);
  if (!start || !full || !at || Object.keys(full).length === 0) return undefined;
  const per = isRecord(raw.perTraining)
    ? { ...(isNum(raw.perTraining.start) && raw.perTraining.start > 0 && raw.perTraining.start <= 200 ? { start: raw.perTraining.start } : {}) }
    : undefined;
  return { from: raw.from, start, full, at, ...(per ? { perTraining: per } : {}) };
}

// Een rij van een voorstel over de opbouw is heel of valt weg: een bekende soort, een echte maandag en een tijdstip; een
// start met een hele opbouw, vastzetten met 1 tot 200 sets. Verder blijft de rij zoals hij was.
export function intactRampRow(raw: unknown): RampRow | undefined {
  if (!isRecord(raw) || !isRealDay(raw.weekStart)) return undefined;
  const kind = RAMP_ROW_KINDS.find((k) => k === raw.kind);
  const at = isoMoment(raw.at);
  if (!kind || !at) return undefined;
  if (raw.undoneAt !== undefined && !isoMoment(raw.undoneAt)) return undefined;
  const undone = raw.undoneAt !== undefined ? { undoneAt: raw.undoneAt as string } : {};
  if (kind === 'start') {
    const ramp = cleanRamp(raw.ramp);
    return ramp ? { kind, weekStart: raw.weekStart, at, ramp, ...undone } : undefined;
  }
  if (!isNum(raw.sets) || !Number.isInteger(raw.sets) || raw.sets < 1 || raw.sets > 200) return undefined;
  return { kind, weekStart: raw.weekStart, at, sets: raw.sets, ...undone };
}

const isStrengthLevel = (v: unknown): v is StrengthLevel => (STRENGTH_LEVELS as readonly unknown[]).includes(v);
function cleanBlockLevel(raw: unknown): ForgePlanEntry['level'] | undefined {
  if (!isRecord(raw) || !isStrengthLevel(raw.boven) || !isStrengthLevel(raw.benen)) return undefined;
  return { boven: raw.boven, benen: raw.benen };
}

// Een kapotte rij: geen echte datum, geen spier, sets geen getal van 0 of meer, of geen reden. Verder blijft een
// opgeslagen rij precies zoals hij was (Warden ronde 8): geen afkappen, de reden wordt niet herschreven.
function intactBudgetChange(raw: unknown): BudgetChange | undefined {
  if (!isRecord(raw) || !isRealDay(raw.date) || !isMuscle(raw.muscle)) return undefined;
  const sets = (v: unknown) => isNum(v) && v >= 0;
  if (!sets(raw.from) || !sets(raw.to)) return undefined;
  if (typeof raw.reason !== 'string' || raw.reason.trim() === '') return undefined;
  return { date: raw.date, muscle: raw.muscle, from: raw.from as number, to: raw.to as number, reason: raw.reason };
}

// Een kapotte regel van levelHistory: geen bekend niveau, geen echte dag, geen bekende bron, of een `part` dat
// deze versie niet kent (E4.18). Verder blijft de regel zoals hij was.
const LEVEL_REASON_MAX = 200;
function intactLevelEntry(raw: unknown): LevelEntry | undefined {
  if (!isRecord(raw) || !isRealDay(raw.from)) return undefined;
  const level = STRENGTH_LEVELS.find((v) => v === raw.level);
  const source = LEVEL_SOURCES.find((v) => v === raw.source);
  if (!level || !source) return undefined;
  if (raw.part !== undefined && raw.part !== 'boven' && raw.part !== 'benen') return undefined;
  if (raw.reason !== undefined && (typeof raw.reason !== 'string' || raw.reason.length > LEVEL_REASON_MAX)) return undefined;
  const at = isoMoment(raw.at);
  return { level, from: raw.from, source, ...(typeof raw.reason === 'string' ? { reason: raw.reason } : {}), ...(raw.part ? { part: raw.part as StrengthPart } : {}), ...(at ? { at } : {}) };
}

// Wat een back-up van levelHistory bewaart: alle regels die niet kapot zijn, in hun eigen volgorde.
export function cleanLevelHistory(raw: unknown): LevelEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map(intactLevelEntry).filter((e): e is LevelEntry => !!e);
}

// levelAsked: alleen een tekst als sleutel met een echte dag als waarde.
export function cleanLevelAsked(raw: unknown): Record<string, string> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (k.length > 0 && k.length <= 200 && isRealDay(v)) out[k] = v;
  return out;
}

// Een regel erbij, achteraan. Een ongeldige regel verandert niets. Bestaande regels blijven zoals ze zijn.
export function withLevelEntry(raw: StrengthSettings | undefined, entry: LevelEntry): StrengthSettings {
  const row = intactLevelEntry(entry);
  if (!row) return { ...raw };
  // Dezelfde regel twee keer achter elkaar (de start twee keer op een dag, een dubbele tik) schrijft één keer: de
  // laatste regel van hetzelfde onderdeel is dan al precies deze.
  const last = [...(raw?.levelHistory ?? [])].reverse().find((e) => (e.part ?? undefined) === (row.part ?? undefined));
  if (last && last.level === row.level && last.from === row.from && last.source === row.source && (last.reason ?? '') === (row.reason ?? '')) return { ...raw };
  return { ...raw, levelHistory: [...(raw?.levelHistory ?? []), row] };
}

// Liever niet op een voorstel: de dag erbij per mijlpaal die het voorstel droeg. Het niveau verandert niet.
export function withLevelAsked(raw: StrengthSettings | undefined, rowIds: readonly string[], date: string): StrengthSettings {
  if (!isRealDay(date) || rowIds.length === 0) return { ...raw };
  const asked = { ...(raw?.levelAsked ?? {}) };
  for (const id of rowIds) if (id) asked[id] = date;
  return { ...raw, levelAsked: asked };
}

// Wat een back-up van budgetChanges bewaart: alle rijen die niet kapot zijn, in hun eigen volgorde. Niets wordt
// herschreven, gesorteerd of afgekapt.
export function cleanBudgetChanges(raw: unknown): BudgetChange[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map(intactBudgetChange).filter((c): c is BudgetChange => !!c);
}

// Een budgetwijziging erbij, achteraan. Alleen hier gelden de grenzen, en alleen voor de nieuwe rij: sets hoogstens
// maxSets, de reden ingekort tot maxReason. Bestaande rijen blijven zoals ze zijn; is de lijst vol (maxRows), dan
// valt de oudste weg. Een ongeldige rij verandert niets.
export function withBudgetChange(raw: StrengthSettings | undefined, change: BudgetChange): StrengthSettings {
  const row = intactBudgetChange(change);
  if (!row || row.from > BUDGET_CHANGE_LIMITS.maxSets || row.to > BUDGET_CHANGE_LIMITS.maxSets) return { ...raw };
  const clean = { ...row, reason: row.reason.trim().slice(0, BUDGET_CHANGE_LIMITS.maxReason) };
  const rows = [...(raw?.budgetChanges ?? []), clean];
  return { ...raw, budgetChanges: rows.slice(Math.max(0, rows.length - BUDGET_CHANGE_LIMITS.maxRows)) };
}
// '4_8' to [4, 8].
export const compareMoments = (c: CompareWeeks): [number, number] => {
  const [a, b] = c.split('_').map(Number);
  return [a, b];
};
const REST_ALERTS: RestAlert[] = ['sound_vibrate', 'vibrate', 'sound', 'off'];
const REST_LENGTHS: RestLength[] = ['shorter', 'advice', 'longer'];
const REST_SWITCHES: RestSwitch[] = ['next', 'previous', 'none'];
export const REST_LIMITS = { min: 15, max: 600 };
export const EXERCISE_NOTE_MAX = 200;
const MAX_PER_EXERCISE_ENTRIES = 300;

// A record keyed by exercise id, with only the entries that make sense.
function perExercise<T>(raw: unknown, keep: (v: unknown) => T | undefined): Record<string, T> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, T> = {};
  let n = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (key.length === 0 || key.length > 60 || n >= MAX_PER_EXERCISE_ENTRIES) continue;
    const kept = keep(value);
    if (kept === undefined) continue;
    out[key] = kept;
    n++;
  }
  return n > 0 ? out : undefined;
}

const restValue = (v: unknown): number | undefined => (isNum(v) && v >= REST_LIMITS.min && v <= REST_LIMITS.max ? Math.round(v) : undefined);
const noteValue = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, EXERCISE_NOTE_MAX) : undefined);
const ESTIMATE_UP_TO_OPTIONS = [12, 15, 20];

// What a backup import keeps of the block: only valid values. Undefined when
// the block is not a record at all.
export function normalizeStrengthSettings(raw: unknown): StrengthSettings | undefined {
  if (!isRecord(raw)) return undefined;
  const out: StrengthSettings = {};
  if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled;
  if (typeof raw.widenRange === 'boolean') out.widenRange = raw.widenRange;
  const progression = PROGRESSIONS.find((p) => p === raw.progression);
  if (progression) out.progression = progression;
  const workSets = WORK_SETS.find((p) => p === raw.workSets);
  if (workSets) out.workSets = workSets;
  const warmup = WARMUPS.find((p) => p === raw.warmup);
  if (warmup) out.warmup = warmup;
  const warmupScope = WARMUP_SCOPES.find((p) => p === raw.warmupScope);
  if (warmupScope) out.warmupScope = warmupScope;
  if (typeof raw.warmupMuted === 'boolean') out.warmupMuted = raw.warmupMuted;
  const upTo = ESTIMATE_UP_TO_OPTIONS.find((n) => n === raw.estimateUpTo);
  if (upTo) out.estimateUpTo = upTo;
  if (Array.isArray(raw.profiles)) {
    const seen = new Set<string>();
    const profiles = raw.profiles
      .map(normalizeProfile)
      .filter((p): p is GymProfile => !!p && !seen.has(p.id) && !!seen.add(p.id))
      .slice(0, 5);
    if (profiles.length > 0) out.profiles = profiles;
  }
  if (typeof raw.activeProfileId === 'string' && raw.activeProfileId.length <= 40) out.activeProfileId = raw.activeProfileId;
  if (typeof raw.restAuto === 'boolean') out.restAuto = raw.restAuto;
  if (typeof raw.keepScreenOn === 'boolean') out.keepScreenOn = raw.keepScreenOn;
  if (typeof raw.carryWeights === 'boolean') out.carryWeights = raw.carryWeights;
  const carryMode = CARRY_MODES.find((v) => v === raw.carryMode);
  if (carryMode) out.carryMode = carryMode;
  if (typeof raw.showPlates === 'boolean') out.showPlates = raw.showPlates;
  if (typeof raw.quickRir === 'boolean') out.quickRir = raw.quickRir;
  const quickRirMode = QUICK_RIR_MODES.find((v) => v === raw.quickRirMode);
  if (quickRirMode) out.quickRirMode = quickRirMode;
  if (typeof raw.ladderRow === 'boolean') out.ladderRow = raw.ladderRow;
  if (typeof raw.askClean === 'boolean') out.askClean = raw.askClean;
  if (typeof raw.askBand === 'boolean') out.askBand = raw.askBand;
  if (typeof raw.stepProposal === 'boolean') out.stepProposal = raw.stepProposal;
  if (typeof raw.mergeMissed === 'boolean') out.mergeMissed = raw.mergeMissed;
  const mergeCap = MERGE_CAPS.find((v) => v === raw.mergeCap);
  if (mergeCap !== undefined) out.mergeCap = mergeCap;
  if (typeof raw.topUpMissed === 'boolean') out.topUpMissed = raw.topUpMissed;
  const topUpExtra = TOP_UP_EXTRAS.find((v) => v === raw.topUpExtra);
  if (topUpExtra !== undefined) out.topUpExtra = topUpExtra;
  const topUpAbove = TOP_UP_ABOVES.find((v) => v === raw.topUpAbove);
  if (topUpAbove !== undefined) out.topUpAbove = topUpAbove;
  if (typeof raw.calibration === 'boolean') out.calibration = raw.calibration;
  const calibrationMode = CALIBRATION_MODES.find((v) => v === raw.calibrationMode);
  if (calibrationMode) out.calibrationMode = calibrationMode;
  const warmupTimer = WARMUP_TIMERS.find((v) => v === raw.warmupTimer);
  if (warmupTimer) out.warmupTimer = warmupTimer;
  if (typeof raw.knowsYou === 'boolean') out.knowsYou = raw.knowsYou;
  if (typeof raw.calibratedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.calibratedAt)) out.calibratedAt = raw.calibratedAt;
  if (typeof raw.showOneRm === 'boolean') out.showOneRm = raw.showOneRm;
  const oneRmView = ONE_RM_VIEWS.find((v) => v === raw.oneRmView);
  if (oneRmView) out.oneRmView = oneRmView;
  if (typeof raw.showMacroFactorOneRm === 'boolean') out.showMacroFactorOneRm = raw.showMacroFactorOneRm;
  const compareWeeks = COMPARE_WEEKS.find((v) => v === raw.compareWeeks);
  if (compareWeeks) out.compareWeeks = compareWeeks;
  const listSort = FORGE_SORTS.find((v) => v === raw.listSort);
  if (listSort) out.listSort = listSort;
  const words = FORGE_WORDS.find((v) => v === raw.words);
  if (words) out.words = words;
  if (typeof raw.showExtras === 'boolean') out.showExtras = raw.showExtras;
  if (typeof raw.showTrendLines === 'boolean') out.showTrendLines = raw.showTrendLines;
  const stackWeights = STACK_WEIGHTS.find((v) => v === raw.stackWeights);
  if (stackWeights) out.stackWeights = stackWeights;
  else if (raw.learnStacks === false) out.stackWeights = 'profile';
  if (typeof raw.lighterAfterBreak === 'boolean') out.lighterAfterBreak = raw.lighterAfterBreak;
  const dumbbellLog = DUMBBELL_LOGS.find((v) => v === raw.dumbbellLog);
  if (dumbbellLog) out.dumbbellLog = dumbbellLog;
  const fatigue = FATIGUE_MODES.find((v) => v === raw.fatigue);
  if (fatigue) out.fatigue = fatigue;
  if (typeof raw.adjustLive === 'boolean') out.adjustLive = raw.adjustLive;
  if (typeof raw.adjustHeavier === 'boolean') out.adjustHeavier = raw.adjustHeavier;
  const heavierMode = HEAVIER_MODES.find((v) => v === raw.heavierMode);
  if (heavierMode) out.heavierMode = heavierMode;
  if (typeof raw.gymMarginPct === 'number' && (GYM_MARGINS as readonly number[]).includes(raw.gymMarginPct)) out.gymMarginPct = raw.gymMarginPct;
  if (typeof raw.reckon === 'boolean') out.reckon = raw.reckon;
  if (typeof raw.learnStands === 'boolean') out.learnStands = raw.learnStands;
  if (typeof raw.assumedCounts === 'boolean') out.assumedCounts = raw.assumedCounts;
  if (typeof raw.leftCounts === 'boolean') out.leftCounts = raw.leftCounts;
  if (typeof raw.leftNoticeSeen === 'boolean') out.leftNoticeSeen = raw.leftNoticeSeen;
  if (typeof raw.crossFatigue === 'boolean') out.crossFatigue = raw.crossFatigue;
  if (typeof raw.noSpotter === 'boolean') out.noSpotter = raw.noSpotter;
  if (typeof raw.mountainMuscles === 'boolean') out.mountainMuscles = raw.mountainMuscles;
  if (typeof raw.mountainBalance === 'boolean') out.mountainBalance = raw.mountainBalance;
  const added = normalizeAddedExercises(raw.addedExercises);
  if (added) out.addedExercises = added;
  const stepSwaps = normalizeStepSwaps(raw.stepSwaps);
  if (stepSwaps) out.stepSwaps = stepSwaps;
  const rirPrefill = RIR_PREFILLS.find((v) => v === raw.rirPrefill);
  if (rirPrefill) out.rirPrefill = rirPrefill;
  if (typeof raw.showComparison === 'boolean') out.showComparison = raw.showComparison;
  if (typeof raw.checkFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.checkFrom)) out.checkFrom = raw.checkFrom;
  const alert = REST_ALERTS.find((a) => a === raw.restAlert);
  if (alert) out.restAlert = alert;
  const restLength = REST_LENGTHS.find((v) => v === raw.restLength);
  if (restLength) out.restLength = restLength;
  const restSwitch = REST_SWITCHES.find((v) => v === raw.restSwitch);
  if (restSwitch) out.restSwitch = restSwitch;
  const sound = readRestSound(raw.restSound);
  if (sound) out.restSound = sound;
  const volume = readRestVolume(raw.restVolume);
  if (volume) out.restVolume = volume;
  if (typeof raw.restPreTick === 'boolean') out.restPreTick = raw.restPreTick;
  if (typeof raw.restNextExercise === 'boolean') out.restNextExercise = raw.restNextExercise;
  const rest = perExercise(raw.restSeconds, restValue);
  if (rest) out.restSeconds = rest;
  const notes = perExercise(raw.exerciseNotes, noteValue);
  if (notes) out.exerciseNotes = notes;
  const program = normalizeStrengthProgram(raw.program);
  if (program) out.program = program;
  const forgeMode = FORGE_MODES.find((v) => v === raw.forgeMode);
  if (forgeMode) out.forgeMode = forgeMode;
  const strengthAim = readStrengthAim(raw.strengthAim);
  if (strengthAim) out.strengthAim = strengthAim;
  const forgeWhenStuck = FORGE_WHEN_STUCK.find((v) => v === raw.forgeWhenStuck);
  if (forgeWhenStuck) out.forgeWhenStuck = forgeWhenStuck;
  const forgeTrimOrder = FORGE_TRIM_ORDER.find((v) => v === raw.forgeTrimOrder);
  if (forgeTrimOrder) out.forgeTrimOrder = forgeTrimOrder;
  const forgePlan = cleanForgePlan(raw.forgePlan);
  if (forgePlan) out.forgePlan = forgePlan;
  const budgetChanges = cleanBudgetChanges(raw.budgetChanges);
  if (budgetChanges) out.budgetChanges = budgetChanges;
  const focusPlaces = FOCUS_PLACES.find((v) => v === raw.focusPlaces);
  if (focusPlaces !== undefined) out.focusPlaces = focusPlaces;
  const setsPerSession = SETS_PER_SESSION.find((v) => v === raw.setsPerSession);
  if (setsPerSession !== undefined) out.setsPerSession = setsPerSession;
  if (typeof raw.spareLegs === 'boolean') out.spareLegs = raw.spareLegs;
  if (typeof raw.fewerPlacesWhenRunning === 'boolean') out.fewerPlacesWhenRunning = raw.fewerPlacesWhenRunning;
  if (typeof raw.repsFollowAim === 'boolean') out.repsFollowAim = raw.repsFollowAim;
  if (typeof raw.lightWeek === 'boolean') out.lightWeek = raw.lightWeek;
  const lightWeekMax = LIGHT_WEEK_MAX.find((v) => v === raw.lightWeekMax);
  if (lightWeekMax !== undefined) out.lightWeekMax = lightWeekMax;
  const lightWeekSets = LIGHT_WEEK_SETS.find((v) => v === raw.lightWeekSets);
  if (lightWeekSets !== undefined) out.lightWeekSets = lightWeekSets;
  if (typeof raw.restartAfterBreak === 'boolean') out.restartAfterBreak = raw.restartAfterBreak;
  const restartDays = RESTART_DAYS.find((v) => v === raw.restartDays);
  if (restartDays !== undefined) out.restartDays = restartDays;
  if (typeof raw.rampOn === 'boolean') out.rampOn = raw.rampOn;
  const rampStep = RAMP_STEPS.find((v) => v === raw.rampStep);
  if (rampStep !== undefined) out.rampStep = rampStep;
  const levelHistory = cleanLevelHistory(raw.levelHistory);
  if (levelHistory) out.levelHistory = levelHistory;
  const levelAsked = cleanLevelAsked(raw.levelAsked);
  if (levelAsked) out.levelAsked = levelAsked;
  const levelMode = LEVEL_MODES.find((v) => v === raw.levelMode);
  if (levelMode) out.levelMode = levelMode;
  return out;
}

export function resolveStrengthSettings(raw: StrengthSettings | undefined | null): ResolvedStrengthSettings {
  const s = normalizeStrengthSettings(raw) ?? {};
  const profile = s.profiles?.find((p) => p.id === s.activeProfileId) ?? s.profiles?.[0] ?? DEFAULT_PROFILE;
  return {
    enabled: s.enabled ?? true,
    progression: s.progression ?? 'weight_first',
    workSets: s.workSets ?? 'descending',
    warmup: s.warmup ?? 'smart',
    warmupScope: s.warmupScope ?? 'group',
    warmupMuted: s.warmupMuted ?? true,
    widenRange: s.widenRange ?? true,
    estimateUpTo: s.estimateUpTo ?? 20,
    profile,
    profiles: s.profiles ?? [profile],
    restAuto: s.restAuto ?? true,
    restAlert: s.restAlert ?? 'sound_vibrate',
    restLength: s.restLength ?? 'advice',
    restSwitch: s.restSwitch ?? 'next',
    restSound: s.restSound ?? DEFAULT_REST_SOUND,
    restVolume: s.restVolume ?? DEFAULT_REST_VOLUME,
    restPreTick: s.restPreTick ?? false,
    restNextExercise: s.restNextExercise ?? true,
    keepScreenOn: s.keepScreenOn ?? true,
    carryMode: s.carryMode ?? (s.carryWeights === false ? 'off' : 'equal'),
    showPlates: s.showPlates ?? false,
    quickRir: (s.quickRirMode ?? (s.quickRir === false ? 'uit' : 'twijfel')) !== 'uit',
    quickRirMode: s.quickRirMode ?? (s.quickRir === false ? 'uit' : 'twijfel'),
    ladderRow: s.ladderRow ?? true,
    askClean: s.askClean ?? true,
    askBand: s.askBand ?? true,
    stepProposal: s.stepProposal ?? true,
    mergeMissed: s.mergeMissed ?? true,
    mergeCap: s.mergeCap ?? MERGE_CAP_ADVICE,
    topUpMissed: s.topUpMissed ?? true,
    topUpExtra: s.topUpExtra ?? TOP_UP_EXTRA_ADVICE,
    topUpAbove: s.topUpAbove ?? TOP_UP_ABOVE_ADVICE,
    calibration: (s.calibrationMode ?? (s.calibration === false ? 'uit' : 'vragen')) !== 'uit',
    calibrationMode: s.calibrationMode ?? (s.calibration === false ? 'uit' : 'vragen'),
    warmupTimer: s.warmupTimer ?? 'zelf',
    ...(s.calibratedAt ? { calibratedAt: s.calibratedAt } : {}),
    knowsYou: s.knowsYou ?? true,
    showOneRm: s.showOneRm ?? true,
    oneRmView: s.oneRmView ?? 'one_rm',
    showMacroFactorOneRm: s.showMacroFactorOneRm ?? true,
    compareWeeks: s.compareWeeks ?? '4_8',
    listSort: s.listSort ?? 'most',
    words: s.words ?? FORGE_WORDS_ADVICE,
    showExtras: s.showExtras ?? true,
    showTrendLines: s.showTrendLines ?? true,
    restSeconds: s.restSeconds ?? {},
    exerciseNotes: s.exerciseNotes ?? {},
    learnStacks: (s.stackWeights ?? 'learned') !== 'profile',
    stackWeights: s.stackWeights ?? 'learned',
    lighterAfterBreak: s.lighterAfterBreak ?? true,
    dumbbellLog: s.dumbbellLog ?? 'auto',
    fatigue: s.fatigue ?? 'learned',
    showComparison: s.showComparison ?? false,
    checkFrom: s.checkFrom ?? DEFAULT_CHECK_FROM,
    adjustLive: s.adjustLive ?? true,
    adjustHeavier: (s.heavierMode ?? (s.adjustHeavier === false ? 'uit' : 'zelf')) !== 'uit',
    heavierMode: s.heavierMode ?? (s.adjustHeavier === false ? 'uit' : 'zelf'),
    gymMarginPct: s.gymMarginPct ?? GYM_MARGIN_ADVICE,
    reckon: s.reckon ?? true,
    learnStands: s.learnStands ?? true,
    assumedCounts: s.assumedCounts ?? true,
    leftCounts: s.leftCounts ?? true,
    crossFatigue: s.crossFatigue ?? true,
    noSpotter: s.noSpotter ?? true,
    rirPrefill: s.rirPrefill ?? 'hint',
    mountainMuscles: s.mountainMuscles ?? true,
    mountainBalance: s.mountainBalance ?? true,
    forgeMode: s.forgeMode ?? FORGE_MODE_ADVICE,
    strengthAim: s.strengthAim ?? STRENGTH_AIM_ADVICE,
    forgeWhenStuck: s.forgeWhenStuck ?? FORGE_WHEN_STUCK_ADVICE,
    forgeTrimOrder: s.forgeTrimOrder ?? FORGE_TRIM_ORDER_ADVICE,
    focusPlaces: s.focusPlaces ?? FOCUS_PLACES_ADVICE,
    setsPerSession: s.setsPerSession ?? SETS_PER_SESSION_ADVICE,
    spareLegs: s.spareLegs ?? true,
    fewerPlacesWhenRunning: s.fewerPlacesWhenRunning ?? false,
    repsFollowAim: s.repsFollowAim ?? true,
    lightWeek: s.lightWeek ?? true,
    lightWeekMax: s.lightWeekMax ?? LIGHT_WEEK_MAX_ADVICE,
    lightWeekSets: s.lightWeekSets ?? LIGHT_WEEK_SETS_ADVICE,
    restartAfterBreak: s.restartAfterBreak ?? true,
    restartDays: s.restartDays ?? RESTART_DAYS_ADVICE,
    rampOn: s.rampOn ?? true,
    rampStep: s.rampStep ?? RAMP_STEP_ADVICE,
  };
}

function withoutWarmup(p: GymProfile): GymProfile {
  if (!p.warmupGear && !p.warmupPicks) return p;
  const rest = { ...p };
  delete rest.warmupGear;
  delete rest.warmupPicks;
  return rest;
}

export const strengthModelOn = (raw: StrengthSettings | undefined): boolean => resolveStrengthSettings(raw).enabled;

// The settings with the active profile changed. The first time, the default
// profile becomes a stored one.
export function withProfile(raw: StrengthSettings | undefined, patch: Partial<GymProfile>): StrengthSettings {
  const resolved = resolveStrengthSettings(raw);
  const current = resolved.profile;
  const next: GymProfile = { ...current, ...patch, id: current.id };
  const others = (raw?.profiles ?? []).filter((p) => p.id !== current.id);
  return { ...raw, activeProfileId: next.id, profiles: [next, ...others] };
}

// One entry of a per-exercise record set or cleared (undefined clears it).
export function withExerciseValue<K extends 'restSeconds' | 'exerciseNotes'>(
  raw: StrengthSettings | undefined,
  field: K,
  exerciseId: string,
  value: NonNullable<StrengthSettings[K]>[string] | undefined,
): StrengthSettings {
  const current = { ...(raw?.[field] ?? {}) } as Record<string, unknown>;
  if (value === undefined) delete current[exerciseId];
  else current[exerciseId] = value;
  const next = { ...raw, [field]: current };
  if (Object.keys(current).length === 0) delete next[field];
  return next;
}

// "1,25; 2,5; 5" or "20 15" to numbers: the way people type a list.
export function parseWeightList(text: string): number[] {
  return text
    .split(/[;\s]+/)
    .map((t) => t.trim().replace(',', '.'))
    .filter((t) => t !== '')
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0);
}

// What the model on this page is made from: the choices of the list (which side,
// the moments, the order, the small lines) do not change a number, so a tap on the
// switch does not recalculate every exercise.
export function strengthModelKey(raw: StrengthSettings | undefined): string {
  const copy: StrengthSettings = { ...raw };
  delete copy.oneRmView;
  delete copy.showOneRm;
  delete copy.showMacroFactorOneRm;
  delete copy.compareWeeks;
  delete copy.listSort;
  delete copy.words;
  delete copy.showExtras;
  delete copy.showComparison;
  delete copy.checkFrom;
  delete copy.adjustLive;
  delete copy.adjustHeavier;
  delete copy.heavierMode;
  delete copy.noSpotter;
  delete copy.carryMode;
  delete copy.carryWeights;
  delete copy.rirPrefill;
  // De melding bij Gelaten doel telt als antwoord raakt alleen het scherm.
  delete copy.leftNoticeSeen;
  // De vraag Hoeveel over? en de schijvenregel raken alleen het scherm en volgende logs, nooit een getal van nu.
  delete copy.quickRir;
  delete copy.quickRirMode;
  delete copy.showPlates;
  // De stand van de ijkset raakt alleen het scherm; de set zelf komt pas met Afronden in een log.
  delete copy.calibration;
  delete copy.calibrationMode;
  // Samenvoegen voorstellen en de grens ervan raken alleen een voorstel; pas Akkoord zet iets op een rij.
  delete copy.mergeMissed;
  delete copy.mergeCap;
  // Bijvullen voorstellen en de grenzen ervan raken alleen een voorstel; pas Akkoord zet iets op een rij.
  delete copy.topUpMissed;
  delete copy.topUpExtra;
  delete copy.topUpAbove;
  // Opwarmset later dempen verandert geen gewicht en geen telling, alleen hoe de set eruitziet.
  delete copy.warmupMuted;
  // De warming-up (timer, gereedschap, keuzes) raakt geen gewicht en geen telling.
  delete copy.warmupTimer;
  // De rusttijd raakt alleen de timer in een training, nooit een gewicht of een schatting.
  delete copy.restLength;
  delete copy.restSwitch;
  // Slim of vast, het doel, het plan en de budgethistorie raken het aantal sets van een training, nooit een
  // schatting of gewicht per oefening.
  delete copy.forgeMode;
  delete copy.strengthAim;
  delete copy.forgeWhenStuck;
  delete copy.forgeTrimOrder;
  delete copy.forgePlan;
  delete copy.budgetChanges;
  // De keuzes van de nadruk en de herhalingen raken het doel per spier of de tekst van een slot, geen schatting.
  delete copy.focusPlaces;
  delete copy.setsPerSession;
  delete copy.spareLegs;
  delete copy.fewerPlacesWhenRunning;
  delete copy.repsFollowAim;
  // Je niveau en de stand ervan raken het aantal sets van een volgend blok, nooit een gewicht (E4.14).
  delete copy.levelHistory;
  delete copy.levelAsked;
  delete copy.levelMode;
  // De lichte week (fase 5) raakt het aantal sets van een week, nooit een gewicht of een schatting.
  delete copy.lightWeek;
  delete copy.lightWeekMax;
  delete copy.lightWeekSets;
  // Minder sets na een pauze (fase 6) raakt het aantal sets van een week, nooit een gewicht of een schatting.
  delete copy.restartAfterBreak;
  delete copy.restartDays;
  // De opbouw van een blok (I-385) raakt het aantal sets van een week, nooit een gewicht of een schatting.
  delete copy.rampOn;
  delete copy.rampStep;
  if (copy.profiles) copy.profiles = copy.profiles.map(withoutWarmup);
  return JSON.stringify(copy);
}

// What "raak" is made from: only the choices that change a proposal or the start
// date. The switches of the screen and the rest timer are not in it, so changing
// them on a settings page does not recount the whole strength history.
export function checkModelKey(raw: StrengthSettings | undefined): string {
  const r = normalizeStrengthSettings(raw) ?? {};
  const keep: StrengthSettings = { enabled: r.enabled, progression: r.progression, workSets: r.workSets, widenRange: r.widenRange, estimateUpTo: r.estimateUpTo, activeProfileId: r.activeProfileId, profiles: r.profiles?.map(withoutWarmup), stackWeights: r.stackWeights, lighterAfterBreak: r.lighterAfterBreak, dumbbellLog: r.dumbbellLog, fatigue: r.fatigue, noSpotter: r.noSpotter, reckon: r.reckon, learnStands: r.learnStands, assumedCounts: r.assumedCounts, leftCounts: r.leftCounts ?? true, program: r.program, checkFrom: r.checkFrom };
  return JSON.stringify(keep);
}
