// ASCEND: het spierbudget, de rekenkern van Forge slim (docs/ontwerp/Forge slim ontwerp 2026-12-02.md, paragraaf 2
// tot 5, bouwstap 1, bijgewerkt naar paragraaf 14). Per spier een weekdoel in fractionele harde sets, in dezelfde munt
// als het weekvolume (engine/muscleVolume.ts#weightOf: drijver 1, helper 0,5, lichte helper 0,25). Samenstellen,
// inkorten, focus en lopen rekenen later allemaal in deze munt.
//
// Puur en deterministisch: geen React, geen opslag, geen klok, en nog nergens aangesloten. Leest alleen bestaande
// data (de oefeningenlijst en het weekvolume uit de logs).

import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription, ExercisePriority } from '../models/training';
import { addDays, mondayOfWeek } from '../utils/dates';
import { prescribedSets, setsOf, withoutLastSet } from './forgeTimeCap';
import { weightOf, type WeekVolume } from './muscleVolume';
import { exerciseKey } from './strengthHistory';

export type MuscleStand = 'groei' | 'kracht' | 'onderhoud';

// B1, B2, F2, L2 en D4. Elk getal is een advies; later een instelling. Kracht: B1 noemt 4 tot 8 directe sets zonder
// één getal; het richtdoel is de bovenkant, 8.
export const BUDGET_ADVICE = { groei: 10, groeiMin: 6, groeiMax: 20, kracht: 8, onderhoud: 4, minimum: 4, sessionCap: 10, focusFactor: 1.5, stepFactor: 0.2 } as const;

// D1: de 11 doelspieren met een eigen weekdoel. De andere 8 zijn meelifters (tibialis, heupabductoren, adductoren,
// onderrug, core, delts voor, onderarmen, monnikskap): gemeten en getoond, maar zonder doel tellen ze niet in kosten,
// rand of amber. Een meelifter wordt doelspier zodra hij een doel boven 0 krijgt (K3: tibialis 2).
export const TARGET_MUSCLES: readonly MuscleGroup[] = ['quadriceps', 'hamstrings', 'glutes', 'calves', 'chest', 'lats', 'upper_back', 'side_delts', 'rear_delts', 'biceps', 'triceps'];

export type Budget = Record<MuscleGroup, number>;

// D2: huidig is de mediaan van zoveel weken. D4: de stap per blok is minstens zoveel sets.
const CURRENT_WEEKS = 4;
const STEP_SETS = 2;
// F3: de rest zakt naar onderhoud, 4 tot 6; eerst naar de bovenkant, pas als het dan nog niet past naar 4.
const KEEP_HIGH = 6;
// K1: vanaf zoveel beenzware duurdagen per week gaan de benen naar onderhoud, hoogstens 6.
const RUN_LOAD_DAYS = 3;
// F1: de benen zijn quadriceps, hamstrings en bil.
const LEGS: readonly MuscleGroup[] = ['quadriceps', 'hamstrings', 'glutes'];
// I5: de hoofdoefening (de kern) houdt minstens zoveel sets.
const KEEP_CORE_SETS = 2;
// Gelijke stand bij inkorten: de breuken zijn niet exact.
const EPS = 1e-9;

const emptyBudget = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
const mapBudget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const addBudgets = (a: Budget, b: Budget): Budget => mapBudget((m) => a[m] + b[m]);

// Het minimum van een spier: 4 voor een spier met een doel (B1), nooit boven dat doel. Zonder doel (een meelifter, of
// een doelspier die de gebruiker op 0 zette) is het 0.
const minimumOf = (target: number): number => (target > 0 ? Math.min(BUDGET_ADVICE.minimum, target) : 0);

// De waarde van één werkset van deze oefening per spier. Onbekend geeft nullen. Evenwicht (patroon `balance`) telt
// net als in muscleVolume.ts#muscleVolumeByWeek nooit als harde set voor een spier.
function perSetValue(slot: Pick<ExercisePrescription, 'id' | 'exerciseName'>): Budget {
  const exercise = exerciseKey(slot.id, slot.exerciseName).exercise;
  if (!exercise || exercise.pattern === 'balance') return emptyBudget();
  return mapBudget((m) => weightOf(exercise, m));
}

// Per spier de voorgeschreven werksets maal het gewicht van de oefening voor die spier.
export function slotValue(slot: Pick<ExercisePrescription, 'id' | 'exerciseName' | 'sets' | 'setTargets'>): Budget {
  const sets = prescribedSets(slot);
  const one = perSetValue(slot);
  return mapBudget((m) => sets * one[m]);
}

export function sessionValue(slots: readonly ExercisePrescription[]): Budget {
  return slots.reduce((acc, s) => addBudgets(acc, slotValue(s)), emptyBudget());
}

export function weekValue(sessions: readonly (readonly ExercisePrescription[])[]): Budget {
  return sessions.reduce((acc, s) => addBudgets(acc, sessionValue(s)), emptyBudget());
}

const median = (xs: readonly number[]): number => {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// D2, huidig: per spier de mediaan van de laatste vier volle weken voor `today`, zonder begrenzing; 0 mag. Alleen
// vertrekpunt en rem, nooit het doel (D3).
// Uitleg waar het ontwerp open is: een volle week ligt voor de week van `today`. De vier weken zijn de laatste vier met
// krachtlogs (muscleVolumeByWeek kent geen lege weken), dus een vakantieweek trekt de mediaan niet omlaag. Alleen weken
// binnen de laatste vier kalenderweken tellen: wie na een lange pauze terugkomt, begint bij 0. Met minder dan vier
// weken de mediaan van wat er is; zonder één week 0.
export function currentLevel(weeks: readonly WeekVolume[], today: string): Budget {
  const thisWeek = mondayOfWeek(today);
  const last = weeks
    .filter((w) => w.weekStart < thisWeek && w.weekStart >= addDays(thisWeek, -7 * CURRENT_WEEKS))
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .slice(-CURRENT_WEEKS);
  if (last.length === 0) return emptyBudget();
  return mapBudget((m) => median(last.map((w) => w.sets[m] ?? 0)));
}

// D2, richtdoel: het advies bij de stand van elke doelspier (groei 10, kracht 8, onderhoud 4), of een eigen getal.
// Zonder stand krijgt een doelspier groei en een meelifter 0 (geen doel). Een eigen 0 op een doelspier betekent "train
// ik niet"; een getal op een meelifter maakt hem doelspier. Hangt niet af van wat je nu doet.
export function referenceTargets(stands: Partial<Record<MuscleGroup, MuscleStand | number>> = {}): Budget {
  return mapBudget((m) => {
    const own = stands[m];
    if (typeof own === 'number') return Math.max(0, own);
    if (own !== undefined) return BUDGET_ADVICE[own];
    return TARGET_MUSCLES.includes(m) ? BUDGET_ADVICE.groei : 0;
  });
}

// D4, werkdoel van dit blok: van huidig naar het richtdoel met 2 sets of 20 procent, wat groter is, afgerond op hele
// sets en nooit voorbij het richtdoel. Onder het minimum in één keer naar 4 (of het richtdoel als dat lager is). Boven
// het richtdoel is het werkdoel het richtdoel; de rest heet overschot. Een nooit getrainde doelspier krijgt zo een stap
// omhoog, nooit 0.
export function stepTargets(current: Budget, reference: Budget): Budget {
  return mapBudget((m) => {
    const ref = reference[m];
    if (!(ref > 0)) return 0;
    const now = Math.max(0, current[m] ?? 0);
    if (now >= ref) return ref;
    if (now < minimumOf(ref)) return minimumOf(ref);
    const step = Math.round(now + Math.max(STEP_SETS, now * BUDGET_ADVICE.stepFactor));
    return Math.min(ref, Math.max(step, minimumOf(ref)));
  });
}

// F3: hoe ver een spier van de focus staat, in drie zones: onderlichaam, romp (core), bovenlichaam. De volgorde van
// MUSCLE_GROUPS legt die zones al vast: alles tot en met onderrug is onder, dan core, dan boven.
const CORE_INDEX = MUSCLE_GROUPS.indexOf('core');
const zoneOf = (m: MuscleGroup): number => {
  const i = MUSCLE_GROUPS.indexOf(m);
  return i < CORE_INDEX ? 0 : i === CORE_INDEX ? 1 : 2;
};

// F2 en F3. De focusspier gaat naar zijn eigen getal maal 1,5, hoogstens 20 (nooit omlaag). Past de week dan niet
// (`fits`), dan zakt telkens één andere spier naar onderhoud: eerst wat het verst van de focus staat, bij gelijke
// afstand in de volgorde van MUSCLE_GROUPS; eerst allemaal naar 6, pas daarna naar 4, nooit eronder. De focus zelf
// zakt nooit (L2: bij te weinig tijd gaat de rest naar onderhoud, niet de focus). Zonder focus verandert niets.
//
// Uitleg waar het ontwerp open is: een focusspier met een getal van 0 begint bij het groeidoel 10, anders zou focus op
// die spier niets doen. "Minstens 2 sessies per week" en "nooit boven 10 per sessie" (F2) gaan over de verdeling over
// de dagen en horen bij het samenstellen van de week, niet bij dit doel.
export function focusTargets(base: Budget, focus: readonly MuscleGroup[] | undefined, fits: (t: Budget) => boolean): Budget {
  const targets: Budget = { ...base };
  const chosen = [...new Set(focus ?? [])].filter((m) => MUSCLE_GROUPS.includes(m));
  if (chosen.length === 0) return targets;
  for (const m of chosen) {
    const own = base[m] > 0 ? base[m] : BUDGET_ADVICE.groei;
    targets[m] = Math.max(base[m], Math.min(BUDGET_ADVICE.groeiMax, own * BUDGET_ADVICE.focusFactor));
  }
  if (fits(targets)) return targets;
  const distance = (m: MuscleGroup) => Math.min(...chosen.map((f) => Math.abs(zoneOf(m) - zoneOf(f))));
  const rest = MUSCLE_GROUPS.filter((m) => !chosen.includes(m))
    .map((m, i) => ({ m, i, d: distance(m) }))
    .sort((a, b) => b.d - a.d || a.i - b.i)
    .map((x) => x.m);
  for (const level of [KEEP_HIGH, BUDGET_ADVICE.onderhoud]) {
    for (const m of rest) {
      if (targets[m] <= level) continue;
      targets[m] = level;
      if (fits(targets)) return targets;
    }
  }
  return targets;
}

// K1. Drie of meer beenzware duurdagen in een week (lange loop, intervallen, heuvels, tocht): de benen (quadriceps,
// hamstrings, bil, zoals in F1) gaan voor die week naar onderhoud, hoogstens 6; de rest blijft. Een lager doel blijft
// lager. Kuit en scheen vallen er bewust buiten: K3 houdt ze bij een berg- of loopdoel juist op een minimum.
export function legsForRunLoad(targets: Budget, legHeavyEnduranceDays: number): Budget {
  const next: Budget = { ...targets };
  if (legHeavyEnduranceDays < RUN_LOAD_DAYS) return next;
  for (const m of LEGS) next[m] = Math.min(next[m], KEEP_HIGH);
  return next;
}

// L2. Bijsturen per spier aan het eind van een blok:
// - herstel slecht (of pijn): min 20 procent, afgerond op hele sets, nooit onder 4 (en nooit omhoog);
// - stil, herstel goed en tijd over: plus 20 procent, afgerond op hele sets, hoogstens 20;
// - anders houden.
// Uitleg waar het ontwerp open is: slecht herstel gaat voor alles, ook bij vooruitgang. "Achteruit" met goed herstel
// noemt L2 niet; houden is het veiligst (meer volume hielp getrainden niet, Barsuhn 2025). De reden zegt wat er echt
// gebeurde: op een grens (20 erbij, 4 eraf) blijft het getal staan en is de reden "houden".
export function tuneTarget(args: { target: number; progress: 'vooruit' | 'stil' | 'achteruit'; recovery: 'goed' | 'slecht'; timeLeft: boolean }): { next: number; reason: 'houden' | 'erbij' | 'eraf' } {
  const { target } = args;
  let next = target;
  if (args.recovery === 'slecht') next = Math.min(target, Math.max(BUDGET_ADVICE.minimum, Math.round(target * (1 - BUDGET_ADVICE.stepFactor))));
  else if (args.progress === 'stil' && args.timeLeft) next = Math.max(target, Math.min(BUDGET_ADVICE.groeiMax, Math.round(target * (1 + BUDGET_ADVICE.stepFactor))));
  return { next, reason: next > target ? 'erbij' : next < target ? 'eraf' : 'houden' };
}

const PRIORITY_ORDER: Record<ExercisePriority, number> = { optional: 0, accessory: 1, core: 2 };

// Waarom een set wegging (14.4); de tekst komt later uit één plek (forgeReasons.ts). `overschot`: de genoemde spier
// blijft op of boven zijn doel, of de set raakt geen doelspier. `volst`: hij zakt eronder, maar houdt naar verhouding
// het meeste over. `rand_gebroken`: trede 2, een doelspier komt als hoofdspier onder zijn minimum.
export type TrimReason = 'overschot' | 'volst' | 'rand_gebroken';
export type WhenStuck = 'tijd' | 'minimum';

export interface TrimResult {
  slots: ExercisePrescription[];
  // Per oefening hoeveel sets eraf gingen, in de volgorde van de sessie (de vorm van capWorkSets).
  removed: { id: string; sets: number }[];
  // Per weggehaalde set, in de volgorde van weghalen: de oefening, de reden en de spier die de zin noemt (geen spier
  // als de set geen doelspier raakt).
  steps: { id: string; reason: TrimReason; muscle?: MuscleGroup }[];
  // Doelspieren die door trede 2 onder hun minimum kwamen, in de volgorde van MUSCLE_GROUPS.
  broken: MuscleGroup[];
  // Werksets boven `maxSets` die er na alle treden nog staan (trede 3: de kern houdt 2 sets).
  over: number;
}

// Paragraaf 14.2, inkorten op vulgraad. Zolang de sessie meer dan `maxSets` werksets heeft gaat er telkens één set af.
// `weekSoFar` is de rest van de week zonder deze sessie (gedaan en gepland), `targets` het richtdoel per spier (D5).
//
// - I1 vulgraad: weekwaarde gedeeld door het richtdoel, alleen voor doelspieren (doel boven 0).
// - I2: per set die weg mag de laagste vulgraad na weghalen onder de doelspieren die hij raakt (elk met zijn eigen
//   gewicht); de hoogste gaat. Een set die geen doelspier raakt gaat eerst.
// - I3 gelijke stand (binnen 1e-9): de hoofdspier (gewicht 1) die het volst blijft, dan het etiket (extra, bijwerk,
//   kern), dan de oefening met de meeste sets over, dan de achterste in de sessie, dan het id.
// - I5: de kern houdt altijd minstens 2 sets (of wat hij had). Een set gaat niet weg als een doelspier die hij met
//   gewicht 1 raakt daardoor onder zijn minimum komt of er al onder zit; helpers en meelifters blokkeren niet.
// - I6: trede 1 met beide randen; met `whenStuck` 'tijd' (het advies) daarna trede 2 zonder de minimumrand, en wat
//   daardoor onder het minimum komt staat in `broken`; trede 3: past het dan nog niet, dan blijft het erboven (`over`).
//   Met 'minimum' stopt het na trede 1.
// Dezelfde vorm als forgeTimeCap.ts#capWorkSets, zodat hij in de schaduw naast capSlots kan draaien.
export function trimByBudget(args: { slots: ExercisePrescription[]; maxSets: number; targets: Budget; weekSoFar: Budget; whenStuck?: WhenStuck }): TrimResult {
  const { slots, targets } = args;
  const maxSets = Number.isFinite(args.maxSets) ? Math.max(0, args.maxSets) : Infinity;
  const whenStuck = args.whenStuck ?? 'tijd';
  if (setsOf(slots) <= maxSets) return { slots, removed: [], steps: [], broken: [], over: 0 };
  const list = [...slots];
  const one = slots.map(perSetValue);
  const floor = slots.map((s) => (s.priority === 'core' ? Math.min(KEEP_CORE_SETS, prescribedSets(s)) : 0));
  const touched = one.map((v) => MUSCLE_GROUPS.filter((m) => v[m] > 0 && targets[m] > 0));
  const drivers = one.map((v, i) => touched[i].filter((m) => v[m] >= 1 - EPS));
  let week = addBudgets(args.weekSoFar, sessionValue(list));
  const steps: TrimResult['steps'] = [];
  const broken = new Set<MuscleGroup>();

  type Choice = { i: number; after: Budget; score: number; driverFill: number };
  const fill = (value: Budget, m: MuscleGroup) => value[m] / targets[m];
  const lowest = (value: Budget, muscles: readonly MuscleGroup[]) => (muscles.length === 0 ? Infinity : Math.min(...muscles.map((m) => fill(value, m))));
  const same = (a: number, b: number) => a === b || Math.abs(a - b) <= EPS;
  const below = (value: Budget, m: MuscleGroup) => value[m] < minimumOf(targets[m]) - EPS;
  const better = (a: Choice, b: Choice): boolean => {
    if (!same(a.score, b.score)) return a.score > b.score;
    if (!same(a.driverFill, b.driverFill)) return a.driverFill > b.driverFill;
    const pa = PRIORITY_ORDER[slots[a.i].priority];
    const pb = PRIORITY_ORDER[slots[b.i].priority];
    if (pa !== pb) return pa < pb;
    const sa = prescribedSets(list[a.i]);
    const sb = prescribedSets(list[b.i]);
    if (sa !== sb) return sa > sb;
    if (a.i !== b.i) return a.i > b.i;
    return slots[a.i].id < slots[b.i].id;
  };

  const step = (withMinimum: boolean): boolean => {
    let best: Choice | undefined;
    for (let i = 0; i < list.length; i++) {
      if (prescribedSets(list[i]) <= floor[i]) continue;
      const after = mapBudget((m) => week[m] - one[i][m]);
      if (withMinimum && drivers[i].some((m) => below(after, m))) continue;
      const choice = { i, after, score: lowest(after, touched[i]), driverFill: lowest(after, drivers[i]) };
      if (!best || better(choice, best)) best = choice;
    }
    if (!best) return false;
    const { i, after } = best;
    // Trede 2: een hoofdspier die door deze set onder zijn minimum komt (stond hij er al onder, dan is hij al gemeld).
    const fell = withMinimum ? [] : drivers[i].filter((m) => below(after, m) && !below(week, m));
    const stillUnder = withMinimum ? [] : drivers[i].filter((m) => below(after, m));
    // De spier die de zin noemt: een hoofdspier als die er is, anders een geraakte doelspier; telkens de krapste.
    const named = fell[0] ?? stillUnder[0] ?? [...(drivers[i].length > 0 ? drivers[i] : touched[i])].sort((a, b) => fill(after, a) - fill(after, b))[0];
    const reason: TrimReason = stillUnder.length > 0 ? 'rand_gebroken' : named === undefined || fill(after, named) >= 1 - EPS ? 'overschot' : 'volst';
    for (const m of stillUnder) broken.add(m);
    steps.push(named === undefined ? { id: slots[i].id, reason } : { id: slots[i].id, reason, muscle: named });
    list[i] = withoutLastSet(list[i]);
    week = after;
    return true;
  };

  while (setsOf(list) > maxSets && step(true));
  if (whenStuck === 'tijd') while (setsOf(list) > maxSets && step(false));

  const removed = slots.flatMap((s, i) => {
    const sets = prescribedSets(s) - prescribedSets(list[i]);
    return sets > 0 ? [{ id: s.id, sets }] : [];
  });
  const kept = list.filter((s) => prescribedSets(s) > 0);
  return { slots: kept, removed, steps, broken: MUSCLE_GROUPS.filter((m) => broken.has(m)), over: Math.max(0, setsOf(kept) - maxSets) };
}

// Voor de balkjes later (14.5): gedaan en nog gepland tegen het doel. Het merkje (amber) alleen bij een doelspier
// waarvan gedaan plus gepland onder het minimum blijft; een meelifter of een spier op 0 krijgt het nooit.
export function budgetLine(value: Budget, targets: Budget, muscle: MuscleGroup, planned?: Budget): { done: number; planned: number; target: number; belowMin: boolean } {
  const done = value[muscle] ?? 0;
  const later = planned?.[muscle] ?? 0;
  const target = targets[muscle] ?? 0;
  return { done, planned: later, target, belowMin: target > 0 && done + later < minimumOf(target) - EPS };
}
