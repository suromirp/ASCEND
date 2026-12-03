// ASCEND: het spierbudget, de rekenkern van Forge slim (docs/ontwerp/Forge slim ontwerp 2026-12-02.md, paragraaf 2
// tot 5, bouwstap 1). Per spier een weekdoel in fractionele harde sets, in dezelfde munt als het weekvolume
// (engine/muscleVolume.ts#weightOf: drijver 1, helper 0,5, lichte helper 0,25). Samenstellen, inkorten, focus en
// lopen rekenen later allemaal in deze munt.
//
// Puur en deterministisch: geen React, geen opslag, geen klok, en nog nergens aangesloten. Leest alleen bestaande
// data (de oefeningenlijst en het weekvolume uit de logs).

import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription, ExercisePriority } from '../models/training';
import { mondayOfWeek } from '../utils/dates';
import { prescribedSets, setsOf, withoutLastSet } from './forgeTimeCap';
import { topMuscles, weightOf, type WeekVolume } from './muscleVolume';
import { exerciseKey } from './strengthHistory';

export type MuscleStand = 'groei' | 'kracht' | 'onderhoud';

// B1, B2, F2 en L2. Elk getal is een advies; later een instelling.
export const BUDGET_ADVICE = { groei: 10, groeiMin: 6, groeiMax: 20, onderhoud: 4, minimum: 4, sessionCap: 10, focusFactor: 1.5, stepFactor: 0.2 } as const;

export type Budget = Record<MuscleGroup, number>;

// L1: het startpunt per spier wordt begrensd op 6 tot 14.
const START_LOW = 6;
const START_HIGH = 14;
const START_WEEKS = 4;
// F3: de rest zakt naar onderhoud, 4 tot 6; eerst naar de bovenkant, pas als het dan nog niet past naar 4.
const KEEP_HIGH = 6;
// K1: vanaf zoveel beenzware duurdagen per week gaan de benen naar onderhoud, hoogstens 6.
const RUN_LOAD_DAYS = 3;
// F1: de benen zijn quadriceps, hamstrings en bil.
const LEGS: readonly MuscleGroup[] = ['quadriceps', 'hamstrings', 'glutes'];
// B4: de hoofdoefening (de kern) houdt minstens zoveel sets.
const KEEP_CORE_SETS = 2;
// Gelijke kosten bij inkorten: de breuken zijn niet exact.
const EPS = 1e-9;

const emptyBudget = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
const mapBudget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const addBudgets = (a: Budget, b: Budget): Budget => mapBudget((m) => a[m] + b[m]);

// Het minimum van een spier: 4 voor een spier die je traint (B1), nooit boven zijn eigen doel; een doel van 0 (een
// spier die je nooit traint) heeft minimum 0.
const minimumOf = (target: number): number => Math.min(BUDGET_ADVICE.minimum, Math.max(0, target));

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

// L1. Per spier de mediaan van de laatste vier volle weken voor `today`, begrensd op 6 tot 14; zonder vier weken het
// midden, 10. Een spier die in die weken nooit een harde set kreeg krijgt 0 (minimum dan ook 0).
//
// Uitleg waar het ontwerp open is:
// - "Volle week" is een week die voor de week van `today` ligt; de lopende week en later tellen niet.
// - De vier weken zijn de laatste vier met krachtlogs (muscleVolumeByWeek kent geen lege weken). Een week zonder
//   kracht (vakantie, ziek) trekt de mediaan dus niet omlaag.
// - Zonder één week met logs heeft niemand bewijs dat een spier niet getraind wordt: dan krijgt elke spier 10 (L6,
//   de beginner op vaste 10). Met logs is een spier die er nergens in zit "nooit getraind" en krijgt hij 0.
export function startTargets(weeks: readonly WeekVolume[], today: string): Budget {
  const thisWeek = mondayOfWeek(today);
  const full = weeks.filter((w) => w.weekStart < thisWeek).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  if (full.length === 0) return mapBudget(() => BUDGET_ADVICE.groei);
  const last = full.slice(-START_WEEKS);
  return mapBudget((m) => {
    if (full.every((w) => !(w.sets[m] > 0))) return 0;
    if (last.length < START_WEEKS) return BUDGET_ADVICE.groei;
    return Math.min(START_HIGH, Math.max(START_LOW, median(last.map((w) => w.sets[m] ?? 0))));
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
// Uitleg waar het ontwerp open is: een focusspier met een eigen getal van 0 (nooit getraind) begint bij het
// groeidoel 10, anders zou focus op die spier niets doen. "Minstens 2 sessies per week" en "nooit boven 10 per
// sessie" (F2) gaan over de verdeling over de dagen en horen bij het samenstellen van de week, niet bij dit doel.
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

// B4. Inkorten op tekort, niet op etiket: zolang de sessie meer dan `maxSets` werksets heeft gaat er telkens één set
// af waar het minst gemist wordt. `weekSoFar` is de waarde van de rest van de week zonder deze sessie (gedaan en nog
// gepland); `targets` het weekdoel per spier.
//
// - Kosten van een set: per spier het deel van het weekdoel dat erdoor gaat ontbreken, opgeteld. Een spier die na de
//   set nog op of boven zijn doel zit, mist niets. Zo leest het ontwerp "waar het minst gemist wordt": de formule
//   `waarde / doel` als een spier onder zijn doel komt, 0 zolang hij erboven blijft.
// - Harde rand: geen spier zakt in de week onder zijn minimum (4, of zijn doel als dat lager is), en de kern houdt
//   minstens 2 sets (of wat hij had). Andere oefeningen mogen helemaal wegvallen.
// - Gelijke kosten: eerst een set waarvan de drijvende spieren (muscleVolume.ts#topMuscles) daarna nog op of boven
//   hun doel zitten ("wat al boven zijn weekdoel zit"), dan het etiket (extra, bijwerk, kern), dan het id. Zo gaat bij
//   gelijke kosten een set bankdrukken (borst boven doel) voor een set pushdown (triceps onder doel). Een onbekende
//   oefening kost het budget niets, maar gaat pas na zo'n set. De beenklasse uit het ontwerp staat er nog niet in: die bestaat nog niet in
//   data/exerciseTraits.ts (AL-6). De volgorde van de oefeningenlijst speelt nergens mee.
// - Kan er niets meer af zonder de rand te raken, dan stopt het inkorten, ook boven `maxSets`.
// Dezelfde vorm als forgeTimeCap.ts#capWorkSets, zodat hij in de schaduw naast capSlots kan draaien.
export function trimByBudget(args: { slots: ExercisePrescription[]; maxSets: number; targets: Budget; weekSoFar: Budget }): { slots: ExercisePrescription[]; removed: { id: string; sets: number }[] } {
  const { slots, maxSets, targets } = args;
  if (setsOf(slots) <= maxSets) return { slots, removed: [] };
  const list = [...slots];
  const one = slots.map(perSetValue);
  const drivers = slots.map((s) => {
    const exercise = exerciseKey(s.id, s.exerciseName).exercise;
    return exercise && exercise.pattern !== 'balance' ? topMuscles(exercise) : [];
  });
  const floor = slots.map((s) => (s.priority === 'core' ? Math.min(KEEP_CORE_SETS, prescribedSets(s)) : 0));
  let week = addBudgets(args.weekSoFar, sessionValue(list));

  const shortOf = (value: Budget, m: MuscleGroup) => Math.max(0, targets[m] - value[m]);
  type Choice = { i: number; cost: number; stillOver: boolean };
  const better = (a: Choice, b: Choice): boolean => {
    if (Math.abs(a.cost - b.cost) > EPS) return a.cost < b.cost;
    if (a.stillOver !== b.stillOver) return a.stillOver;
    const pa = PRIORITY_ORDER[slots[a.i].priority];
    const pb = PRIORITY_ORDER[slots[b.i].priority];
    if (pa !== pb) return pa < pb;
    if (slots[a.i].id !== slots[b.i].id) return slots[a.i].id < slots[b.i].id;
    return a.i < b.i;
  };

  while (setsOf(list) > maxSets) {
    let best: Choice | undefined;
    for (let i = 0; i < list.length; i++) {
      if (prescribedSets(list[i]) <= floor[i]) continue;
      const after = mapBudget((m) => week[m] - one[i][m]);
      const touched = MUSCLE_GROUPS.filter((m) => one[i][m] > 0);
      if (touched.some((m) => after[m] < minimumOf(targets[m]) - EPS)) continue;
      const cost = touched.reduce((n, m) => (targets[m] > 0 ? n + (shortOf(after, m) - shortOf(week, m)) / targets[m] : n), 0);
      const stillOver = drivers[i].length > 0 && drivers[i].every((m) => after[m] >= targets[m] - EPS);
      const choice = { i, cost, stillOver };
      if (!best || better(choice, best)) best = choice;
    }
    if (!best) break;
    const at = best.i;
    list[at] = withoutLastSet(list[at]);
    const prev = week;
    week = mapBudget((m) => prev[m] - one[at][m]);
  }

  const removed = slots.flatMap((s, i) => {
    const sets = prescribedSets(s) - prescribedSets(list[i]);
    return sets > 0 ? [{ id: s.id, sets }] : [];
  });
  return { slots: list.filter((s) => prescribedSets(s) > 0), removed };
}

// Voor de balkjes later: "7/10" per spier, met het merkje als het onder het minimum zit.
export function budgetLine(value: Budget, targets: Budget, muscle: MuscleGroup): { done: number; target: number; belowMin: boolean } {
  const done = value[muscle] ?? 0;
  const target = targets[muscle] ?? 0;
  return { done, target, belowMin: done < minimumOf(target) - EPS };
}
