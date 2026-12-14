// ASCEND: het spierbudget, de rekenkern van Forge slim (docs/ontwerp/Forge slim ontwerp 2026-12-02.md, paragraaf 2
// tot 5, bouwstap 1, bijgewerkt naar paragraaf 14). Per spier een weekdoel in fractionele harde sets, in dezelfde munt
// als het weekvolume (engine/muscleVolume.ts#weightOf: drijver 1, helper 0,5, lichte helper 0,25). Samenstellen,
// inkorten, focus en lopen rekenen later allemaal in deze munt.
//
// Puur en deterministisch: geen React, geen opslag, geen klok, en nog nergens aangesloten. Leest alleen bestaande
// data (de oefeningenlijst en het weekvolume uit de logs).

import { EXERCISES } from '../data/exercises';
import { MUSCLE_GROUPS, type Exercise, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription, ExercisePriority, SessionLog } from '../models/training';
import { effectiveStrengthData } from './exerciseCorrection';
import { isWorkSet } from './workSets';
import { addDays, mondayOfWeek } from '../utils/dates';
import { prescribedSets, setsOf, withoutLastSet } from './prescribedSets';
import { weightOf, type WeekVolume } from './muscleVolume';
import { exerciseKey } from './strengthHistory';

export type MuscleStand = 'groei' | 'kracht' | 'onderhoud';

// B1, B2, F2, L2 en D4. Elk getal is een advies; later een instelling. Kracht 8 per spier is geen krachtgetal (I-392):
// kracht vlakt per hoofdoefening af rond 4 sets per week (VOLUME_PROFILE.kracht). Het getal blijft omdat het werk over
// twee of drie oefeningen loopt; wat boven de kern van een hoofdoefening ligt, is groei.
export const BUDGET_ADVICE = { groei: 10, groeiMin: 6, groeiMax: 20, kracht: 8, onderhoud: 4, minimum: 4, sessionCap: 10, focusFactor: 1.5, stepFactor: 0.2 } as const;

// I-392, het volumeprofiel (docs/onderzoek/Setrendement en volumeprofiel 2026-12-11.md, paragraaf 3). Per spier en
// doel in fractionele harde sets per week: tot en met `kern` het hoogste rendement per set, tot en met `extra` nog
// efficient, tot en met `ruim` echt maar minder, daarboven nauwelijks. Voor kracht geldt het per hoofdoefening: de
// kern is 2 (KEEP_CORE_SETS), tot 4 meetbaar, vanaf 5 voegt een set voor kracht gemiddeld niets meer toe; wat boven de
// kern van een spier met krachtdoel ligt is groei. Per sessie is elke set boven `sessie` voor dezelfde spier nauwelijks.
// Het profiel verandert geen doel ("het doel blijft het doel"): het helpt alleen kiezen wat wegvalt bij inkorten.
export type SetZone = 'kern' | 'extra' | 'ruim' | 'nauwelijks';
export const VOLUME_PROFILE = {
  groei: { kern: 4, extra: 10, ruim: 20 },
  // Per hoofdoefening per week, niet per spier.
  kracht: { kern: 2, extra: 4, ruim: 4 },
  // Onderhoud: 3 tot 4 per week houdt vast; wat daarboven komt is voor dit doel niet nodig.
  onderhoud: { kern: 4, extra: 4, ruim: 4 },
  sessie: 10,
} as const;

// In welke zone de n-de harde set van een spier (of voor kracht: van een hoofdoefening) deze week valt. n begint bij 1;
// een breuk telt naar boven (de 4,5de set is de vijfde).
export function setZone(stand: MuscleStand, n: number): SetZone {
  const p = VOLUME_PROFILE[stand];
  const k = Math.ceil(n - 1e-9);
  if (k <= p.kern) return 'kern';
  if (k <= p.extra) return 'extra';
  if (k <= p.ruim) return 'ruim';
  return 'nauwelijks';
}

// Het wortelmodel (Pelland e.a. 2026): de opbrengst van w sets is evenredig met de wortel van w, dus de n-de set is
// ongeveer 1 gedeeld door de wortel van n waard. Dit is wat een spier verliest als zijn weekwaarde van `from` naar
// `to` zakt. Alleen een volgorde, geen belofte over groei.
export const returnLost = (from: number, to: number): number => Math.sqrt(Math.max(0, from)) - Math.sqrt(Math.max(0, to));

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
// Rendement: de voorsprong van overschot, ruim boven elk wortelverlies.
const OVER_TIER = 1e6;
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

// I-430: de mediaan van de werksets per krachttraining in de laatste vier kalenderweken voor `today`, of undefined zonder
// zo'n training. Naast `currentLevel`: dezelfde vensters, maar per training in plaats van per spier per week. Telt
// werksets zoals je ze deed (isWorkSet), niet wat er stond.
export function currentTrainingSets(logs: readonly SessionLog[], today: string): number | undefined {
  const thisWeek = mondayOfWeek(today);
  const from = addDays(thisWeek, -7 * CURRENT_WEEKS);
  const sets = logs
    .filter((l) => l.type === 'strength' && l.completedDate < thisWeek && l.completedDate >= from)
    .map(workSetsOfLog)
    .filter((n) => n > 0);
  return sets.length === 0 ? undefined : median(sets);
}

// De werksets van één log, zoals je ze deed (met een Dit was eigenlijk-correctie).
export const workSetsOfLog = (log: SessionLog): number =>
  (effectiveStrengthData(log) ?? []).reduce((n, e) => n + e.sets.filter(isWorkSet).length, 0);

// D2, richtdoel: het advies bij de stand van elke doelspier (groei 10, kracht 8 waarvan het deel boven de kern groei is, onderhoud 4), of een eigen getal.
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

// D4, werkdoel van dit blok: van huidig naar het richtdoel met 2 sets of 20 procent, wat groter is, naar boven
// afgerond op hele sets (gewoon afronden maakte van 5,4 plus 2 een 7, een stap van 1,6; I-299) en nooit voorbij het
// richtdoel. Onder het minimum in één keer naar 4 (of het richtdoel als dat lager is). Boven
// het richtdoel is het werkdoel het richtdoel; de rest heet overschot. Een nooit getrainde doelspier krijgt zo een stap
// omhoog, nooit 0.
export function stepTargets(current: Budget, reference: Budget): Budget {
  return mapBudget((m) => {
    const ref = reference[m];
    if (!(ref > 0)) return 0;
    const now = Math.max(0, current[m] ?? 0);
    if (now >= ref) return ref;
    if (now < minimumOf(ref)) return minimumOf(ref);
    const step = Math.ceil(now + Math.max(STEP_SETS, now * BUDGET_ADVICE.stepFactor) - EPS);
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

const PRIORITY_ORDER: Record<ExercisePriority, number> = { optional: 0, accessory: 1, core: 2 };

// Waarom een set wegging (14.4); de tekst komt later uit één plek (forgeReasons.ts). `overschot`: de genoemde spier
// blijft op of boven zijn doel, of de set raakt geen doelspier. `volst`: hij zakt eronder, maar houdt naar verhouding
// het meeste over. `rand_gebroken`: trede 2, een doelspier komt als hoofdspier onder zijn minimum.
// `meeste` (I-392, inkorten op rendement): de genoemde spier krijgt deze week al het meest, dus daar levert de set het
// minst op; hij blijft op of boven zijn kern.
export type TrimReason = 'overschot' | 'volst' | 'meeste' | 'rand_gebroken';
export type WhenStuck = 'tijd' | 'minimum';
// I-392: welke set eerst weggaat. 'rendement' (het advies): de set die het minst oplevert volgens het wortelmodel, dus
// eerst bij de spier die deze week al het meest krijgt. 'vulgraad': de oude regel, eerst bij de spier die naar
// verhouding van zijn doel het volst zit.
export type TrimOrder = 'rendement' | 'vulgraad';

export interface TrimResult {
  slots: ExercisePrescription[];
  // Per oefening hoeveel sets eraf gingen, in de volgorde van de sessie (de vorm van capWorkSets).
  removed: { id: string; sets: number }[];
  // Per weggehaalde set, in de volgorde van weghalen: de oefening, de reden en de spier die de zin noemt (geen spier
  // als de set geen doelspier raakt).
  steps: { id: string; reason: TrimReason; muscle?: MuscleGroup }[];
  // Doelspieren die door trede 2 onder hun minimum kwamen, in de volgorde van MUSCLE_GROUPS. Een spier die er voor het
  // inkorten al onder zat staat er niet in: die brak de rand niet, hij stond al tekort.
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
//   kern), dan de oefening met de meeste sets over, dan de achterste in de sessie. Twee sets staan nooit op dezelfde
//   plek, dus het id uit I3 is nooit nodig (I-299).
//   Met `keep` (bergspieren bij een bergdoel, forgeTimeCap.ts#servesMountainMuscle) komt daar vooraan bij gelijke
//   vulgraad bij: eerst een set van een oefening zonder keep, zodat bergoefeningen niet als eerste wegvallen
//   (Warden ronde 8). De vulgraad zelf blijft voorgaan.
// - I5: de kern houdt altijd minstens 2 sets (of wat hij had). Een set gaat niet weg als een doelspier die hij met
//   gewicht 1 raakt daardoor onder zijn minimum komt of er al onder zit; helpers en meelifters blokkeren niet.
// - I6: trede 1 met beide randen; met `whenStuck` 'tijd' (het advies) daarna trede 2 zonder de minimumrand, en wat
//   daardoor onder het minimum komt staat in `broken`; trede 3: past het dan nog niet, dan blijft het erboven (`over`).
//   Met 'minimum' stopt het na trede 1.
// - I-392, `order` 'rendement': in plaats van I1 en I2 telt per set wat hij oplevert in het wortelmodel
//   (returnLost, opgeteld over de doelspieren die hij raakt met hun eigen gewicht); de set die het minst oplevert gaat.
//   Overschot blijft voorgaan: een set waarna elke geraakte doelspier op of boven zijn doel blijft gaat eerst.
//   Zo valt eerst een set weg bij de spier die deze week al het meest krijgt. De randen (I5, I6) en de gelijke stand
//   (I3, met de spier die het meest houdt in plaats van de volste) blijven. Zonder `order` geldt 'vulgraad', zodat
//   een aanroeper zonder instelling niets ziet veranderen; de instelling zelf heeft 'rendement' als advies.
// Dezelfde vorm als forgeTimeCap.ts#capWorkSets, zodat hij in de schaduw naast capSlots kan draaien.
export function trimByBudget(args: { slots: ExercisePrescription[]; maxSets: number; targets: Budget; weekSoFar: Budget; whenStuck?: WhenStuck; order?: TrimOrder; keep?: (slot: ExercisePrescription) => boolean }): TrimResult {
  const { slots, targets } = args;
  const byReturn = args.order === 'rendement';
  const guarded = slots.map((s) => !!args.keep?.(s));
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
  // Rendement: overschot gaat altijd eerst (elke geraakte doelspier blijft op of boven zijn doel); een spier onder zijn
  // doel levert niet in zolang een andere boven zijn doel zit (Warden I-392). Binnen die twee: minder verlies is een
  // hogere score. Een set zonder doelspier verliest niets en gaat dus eerst. Bij gelijk
  // verlies wint de set waarvan de hoofdspier het meest houdt (absoluut, niet naar verhouding).
  const lost = (value: Budget, muscles: readonly MuscleGroup[]) => muscles.reduce((sum, m) => sum + returnLost(week[m], value[m]), 0);
  const most = (value: Budget, muscles: readonly MuscleGroup[]) => (muscles.length === 0 ? Infinity : Math.max(...muscles.map((m) => value[m])));
  const same = (a: number, b: number) => a === b || Math.abs(a - b) <= EPS;
  const below = (value: Budget, m: MuscleGroup) => value[m] < minimumOf(targets[m]) - EPS;
  const better = (a: Choice, b: Choice): boolean => {
    if (!same(a.score, b.score)) return a.score > b.score;
    if (guarded[a.i] !== guarded[b.i]) return !guarded[a.i];
    if (!same(a.driverFill, b.driverFill)) return a.driverFill > b.driverFill;
    const pa = PRIORITY_ORDER[slots[a.i].priority];
    const pb = PRIORITY_ORDER[slots[b.i].priority];
    if (pa !== pb) return pa < pb;
    const sa = prescribedSets(list[a.i]);
    const sb = prescribedSets(list[b.i]);
    if (sa !== sb) return sa > sb;
    return a.i > b.i;
  };

  const step = (withMinimum: boolean): boolean => {
    let best: Choice | undefined;
    for (let i = 0; i < list.length; i++) {
      if (prescribedSets(list[i]) <= floor[i]) continue;
      const after = mapBudget((m) => week[m] - one[i][m]);
      if (withMinimum && drivers[i].some((m) => below(after, m))) continue;
      const choice = byReturn
        ? { i, after, score: touched[i].length === 0 ? Infinity : (lowest(after, touched[i]) >= 1 - EPS ? OVER_TIER : 0) - lost(after, touched[i]), driverFill: most(after, drivers[i]) }
        : { i, after, score: lowest(after, touched[i]), driverFill: lowest(after, drivers[i]) };
      if (!best || better(choice, best)) best = choice;
    }
    if (!best) return false;
    const { i, after } = best;
    // Trede 2: een hoofdspier die door deze set onder zijn minimum komt (`fell`, alleen die gaat naar `broken`), of er
    // al onder zat en nog verder zakt (`stillUnder`, de reden blijft rand_gebroken; I-299).
    const fell = withMinimum ? [] : drivers[i].filter((m) => below(after, m) && !below(week, m));
    const stillUnder = withMinimum ? [] : drivers[i].filter((m) => below(after, m));
    // De spier die de zin noemt: een hoofdspier als die er is, anders een geraakte doelspier; telkens de krapste.
    // Bij rendement de spier die het meest houdt.
    const pool = [...(drivers[i].length > 0 ? drivers[i] : touched[i])];
    const named = fell[0] ?? stillUnder[0] ?? (byReturn ? pool.sort((a, b) => after[b] - after[a]) : pool.sort((a, b) => fill(after, a) - fill(after, b)))[0];
    const reason: TrimReason = stillUnder.length > 0 ? 'rand_gebroken' : named === undefined || fill(after, named) >= 1 - EPS ? 'overschot' : byReturn ? 'meeste' : 'volst';
    for (const m of fell) broken.add(m);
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

// Paragraaf 14.3, aanvullen. Waarom een set erbij kwam (14.4): `onder_minimum` als de spier onder zijn minimum stond,
// anders `tekort`; `ruil` als er eerst een set bij het overschot af moest (V5).
export type FillReason = 'tekort' | 'onder_minimum' | 'ruil';

export interface FillResult {
  slots: ExercisePrescription[];
  // Per oefening hoeveel sets erbij kwamen, in de volgorde van de sessie (nieuwe oefeningen achteraan).
  added: { id: string; sets: number }[];
  // Per oefening hoeveel sets eraf gingen voor een ruil (V5).
  removed: { id: string; sets: number }[];
  // Per stap, in volgorde: de oefening, de spier waarvoor, de reden, hoeveel sets en of het een nieuwe oefening is.
  // Bij een ruil (V5) ook de oefeningen die een set inleverden, één id per set (voor de zin, forgeReasons.ts).
  steps: { id: string; muscle: MuscleGroup; reason: FillReason; sets: number; isNew: boolean; paidBy?: string[] }[];
  // De gekozen spieren (V1, hoogstens 3) die na het aanvullen nog onder hun werkdoel staan, in de volgorde van
  // MUSCLE_GROUPS: het eerlijke tekort voor het scherm.
  short: MuscleGroup[];
}

// V3: hoogstens zoveel sets per oefening, en per keer aanvullen hoogstens 1 set erbij per bestaande oefening.
const FILL_MAX_SETS = 5;
// V3: een nieuwe isolatieoefening begint met 2 sets.
const FILL_NEW_SETS = 2;
// V1: per blok hoogstens zoveel spieren tegelijk.
const FILL_MUSCLES = 3;
// V3: isolatie, één gewricht. Kuit, scheen en heup tellen mee: daar is de hoofdspier de enige drijver.
const ISOLATION_PATTERNS = new Set<string>(['isolation_arm', 'isolation_shoulder', 'isolation_leg', 'isolation_upper', 'calf', 'shin', 'hip']);
// Het voorvoegsel van een plek die aanvullen nieuw maakt. Hoort bij geen ander voorvoegsel (`erbij:`, `mf-`).
export const FILL_SLOT_PREFIX = 'budget:';

export function withExtraSet(slot: ExercisePrescription): ExercisePrescription {
  if (slot.setTargets && slot.setTargets.length > 0) {
    const setTargets = [...slot.setTargets, slot.setTargets.at(-1)!];
    return { ...slot, setTargets, sets: setTargets.length };
  }
  return { ...slot, sets: slot.sets + 1 };
}

// De plek die aanvullen voor een nieuwe isolatieoefening maakt; ook bijvullen (engine/forgeSlots.ts, soort topup)
// bouwt hem zo op, zodat Forge en het voorstel dezelfde oefening tonen.
export function fillSlotFor(exercise: Pick<Exercise, 'id' | 'name' | 'pattern'>, sets: number): ExercisePrescription {
  return { id: `${FILL_SLOT_PREFIX}${exercise.id}`, exerciseName: exercise.name, sets, reps: exercise.pattern === 'calf' || exercise.pattern === 'shin' ? '12-15' : '10-12', priority: 'accessory' };
}

// V3, de nieuwe oefening voor een spier: isolatie met de spier als enige hoofdspier (gewicht 1), geen ladderstap, geen
// houding, binnen het materiaal (`allowed`). Vaste keuze: de eerste op id, dus de volgorde van EXERCISES telt niet.
function isolationFor(m: MuscleGroup, allowed: (e: Exercise) => boolean, present: ReadonlySet<string>): Exercise | undefined {
  return EXERCISES.filter(
    (e) => ISOLATION_PATTERNS.has(e.pattern) && e.primary.length === 1 && e.primary[0] === m && weightOf(e, m) >= 1 - EPS && !e.ladder && e.measure !== 'hold' && !present.has(e.id) && allowed(e),
  ).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0];
}

// Paragraaf 14.3, aanvullen tot het werkdoel. Dezelfde vorm als trimByBudget: één sessie, `maxSets` werksets (de tijd,
// B5; Infinity is geen grens), `targets` het werkdoel (D4, V2), `weekSoFar` de rest van de week zonder deze sessie.
//
// - V1: de doelspieren onder hun werkdoel; onder het minimum eerst, dan de laagste vulgraad, gelijk in de volgorde van
//   MUSCLE_GROUPS. Hoogstens 3 spieren. Telkens krijgt de krapste van die drie de volgende stap.
// - V3: eerst 1 set erbij op een oefening die de spier als hoofdspier raakt en geen kern is (hoogstens 1 per oefening
//   per keer aanvullen, hoogstens 5 sets); bij meer dan één de oefening waarvan de andere doelspieren het minst vol
//   zitten, dan de vroegste. Anders een nieuwe isolatieoefening, 2 sets, achteraan (V4), id `budget:<oefening>`;
//   hoogstens één nieuwe per spier, en die mag daarna zelf nog 1 set erbij krijgen. Nooit een set op de kern.
// - B2: geen stap die een spier in deze sessie boven 10 zet.
// - V5: past het niet in de tijd, dan betaalt het overschot: per ontbrekende set één set eraf volgens I2, alleen als
//   elke hoofdspier van die set op of boven zijn richtdoel (`reference`, standaard `targets`) blijft, de set de spier
//   die we aanvullen niet raakt, en de kern 2 sets houdt. Geen overschot, dan blijft de spier tekort (`short`).
// Puur en deterministisch; de invoer blijft heel. Welke dag in de week (V4) beslist de aanroeper.
export function fillByBudget(args: {
  slots: ExercisePrescription[];
  maxSets: number;
  targets: Budget;
  weekSoFar: Budget;
  reference?: Budget;
  allowed?: (exercise: Exercise) => boolean;
}): FillResult {
  const { targets } = args;
  const reference = args.reference ?? targets;
  const allowed = args.allowed ?? (() => true);
  const maxSets = Number.isFinite(args.maxSets) ? Math.max(0, args.maxSets) : Infinity;
  const list = [...args.slots];
  const original = args.slots.map(prescribedSets);
  const one = list.map(perSetValue);
  // Plekken die deze keer al 1 set erbij kregen, en alle plekken die iets kregen (ook een nieuwe oefening).
  const bumped = new Set<number>();
  const gained = new Set<number>();
  // Spieren die deze keer al een nieuwe oefening kregen: hoogstens één per spier.
  const freshFor = new Set<MuscleGroup>();
  // Plekken die voor een ruil een set inleverden: die krijgen er niet later weer een bij.
  const paid = new Set<number>();
  const steps: FillResult['steps'] = [];
  let week = addBudgets(args.weekSoFar, sessionValue(list));
  let session = sessionValue(list);
  const fill = (value: Budget, m: MuscleGroup) => value[m] / targets[m];
  const under = (m: MuscleGroup) => week[m] < minimumOf(targets[m]) - EPS;
  const order = (a: MuscleGroup, b: MuscleGroup) =>
    Number(under(b)) - Number(under(a)) || fill(week, a) - fill(week, b) || MUSCLE_GROUPS.indexOf(a) - MUSCLE_GROUPS.indexOf(b);
  const chosen = MUSCLE_GROUPS.filter((m) => targets[m] > 0 && week[m] < targets[m] - EPS)
    .sort(order)
    .slice(0, FILL_MUSCLES);
  const blocked = new Set<MuscleGroup>();
  const present = new Set(list.map((s) => exerciseKey(s.id, s.exerciseName).exercise?.id).filter((id): id is string => !!id));
  const fitsSession = (value: Budget, times: number) => MUSCLE_GROUPS.every((m) => value[m] === 0 || session[m] + value[m] * times <= BUDGET_ADVICE.sessionCap + EPS);
  const otherFill = (i: number, m: MuscleGroup) => Math.max(0, ...MUSCLE_GROUPS.filter((x) => x !== m && one[i][x] > 0 && targets[x] > 0).map((x) => fill(week, x)));

  // V5: zoveel sets vrijmaken bij het overschot, alles of niets. Een set mag alleen weg als elke hoofdspier ervan op of
  // boven zijn richtdoel blijft, en nooit een set die de spier raakt die we aanvullen of een plek die deze keer iets
  // kreeg. Daarbinnen I2: de laagste vulgraad na weghalen onder de geraakte doelspieren, de hoogste gaat; gelijk de
  // achterste.
  const makeRoom = (needed: number, keepOff: ReadonlySet<number>, m: MuscleGroup): number[] | undefined => {
    const taken: number[] = [];
    let w = week;
    const counts = list.map(prescribedSets);
    for (let k = 0; k < needed; k++) {
      let best: { i: number; score: number } | undefined;
      for (let i = 0; i < list.length; i++) {
        if (keepOff.has(i) || gained.has(i) || one[i][m] > 0) continue;
        // De kern houdt 2 sets, een andere oefening minstens 1: een ruil laat nooit stil een oefening verdwijnen.
        const floor = list[i].priority === 'core' ? Math.min(KEEP_CORE_SETS, original[i] ?? 0) : 0;
        if (counts[i] <= Math.max(floor, 1)) continue;
        const touched = MUSCLE_GROUPS.filter((x) => one[i][x] > 0 && reference[x] > 0);
        const drivers = touched.filter((x) => one[i][x] >= 1 - EPS);
        if (drivers.length === 0) continue;
        if (drivers.some((x) => w[x] - one[i][x] < reference[x] - EPS)) continue;
        const score = Math.min(...touched.map((x) => (w[x] - one[i][x]) / reference[x]));
        if (!best || score > best.score + EPS || (Math.abs(score - best.score) <= EPS && i > best.i)) best = { i, score };
      }
      if (!best) return undefined;
      taken.push(best.i);
      counts[best.i] -= 1;
      w = mapBudget((m) => w[m] - one[best!.i][m]);
    }
    return taken;
  };
  const applyRoom = (taken: readonly number[]) => {
    for (const i of taken) {
      paid.add(i);
      list[i] = withoutLastSet(list[i]);
      week = mapBudget((m) => week[m] - one[i][m]);
      session = mapBudget((m) => session[m] - one[i][m]);
    }
  };

  for (;;) {
    const m = chosen.filter((x) => !blocked.has(x) && week[x] < targets[x] - EPS).sort(order)[0];
    if (m === undefined) break;
    const reason: FillReason = under(m) ? 'onder_minimum' : 'tekort';
    const room = maxSets - setsOf(list);
    // Bestaande oefening: hoofdspier m, geen kern, nog niet aangevuld, onder 5 sets, binnen het sessieplafond.
    const existing = list
      .map((s, i) => ({ s, i }))
      .filter(({ s, i }) => s.priority !== 'core' && !bumped.has(i) && !paid.has(i) && one[i][m] >= 1 - EPS && prescribedSets(s) > 0 && prescribedSets(s) < FILL_MAX_SETS && fitsSession(one[i], 1))
      .sort((a, b) => otherFill(a.i, m) - otherFill(b.i, m) || a.i - b.i)[0];
    if (existing) {
      const freed = room >= 1 ? [] : makeRoom(1, new Set([existing.i]), m);
      if (freed) {
        applyRoom(freed);
        list[existing.i] = withExtraSet(list[existing.i]);
        bumped.add(existing.i);
        gained.add(existing.i);
        week = mapBudget((x) => week[x] + one[existing.i][x]);
        session = mapBudget((x) => session[x] + one[existing.i][x]);
        steps.push({ id: list[existing.i].id, muscle: m, reason: freed.length > 0 ? 'ruil' : reason, sets: 1, isNew: false, ...(freed.length > 0 ? { paidBy: freed.map((i) => list[i].id) } : {}) });
        continue;
      }
    }
    const fresh = freshFor.has(m) ? undefined : isolationFor(m, allowed, present);
    if (fresh) {
      const value = mapBudget((x) => weightOf(fresh, x));
      if (fitsSession(value, FILL_NEW_SETS)) {
        const freed = room >= FILL_NEW_SETS ? [] : makeRoom(FILL_NEW_SETS - Math.max(0, room), new Set(), m);
        if (freed) {
          applyRoom(freed);
          const slot = fillSlotFor(fresh, FILL_NEW_SETS);
          list.push(slot);
          one.push(value);
          original.push(0);
          gained.add(list.length - 1);
          freshFor.add(m);
          present.add(fresh.id);
          week = mapBudget((x) => week[x] + value[x] * FILL_NEW_SETS);
          session = mapBudget((x) => session[x] + value[x] * FILL_NEW_SETS);
          steps.push({ id: slot.id, muscle: m, reason: freed.length > 0 ? 'ruil' : reason, sets: FILL_NEW_SETS, isNew: true, ...(freed.length > 0 ? { paidBy: freed.map((i) => list[i].id) } : {}) });
          continue;
        }
      }
    }
    blocked.add(m);
  }

  const added = list.flatMap((s, i) => {
    const sets = prescribedSets(s) - (original[i] ?? 0);
    return sets > 0 ? [{ id: s.id, sets }] : [];
  });
  const removed = args.slots.flatMap((s, i) => {
    const sets = prescribedSets(s) - prescribedSets(list[i]);
    return sets > 0 ? [{ id: s.id, sets }] : [];
  });
  return {
    slots: steps.length === 0 ? args.slots : list.filter((s) => prescribedSets(s) > 0),
    added,
    removed,
    steps,
    short: MUSCLE_GROUPS.filter((m) => chosen.includes(m) && week[m] < targets[m] - EPS),
  };
}
