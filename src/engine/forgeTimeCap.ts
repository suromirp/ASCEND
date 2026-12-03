// ASCEND: hoogstens zo lang per krachttraining (docs/beslissingen/2026-11-03-forge-tijdsgrens.md), en de kern
// zichtbaar (docs/beslissingen/2026-11-11-forge-kern-zichtbaar.md).
//
// Het advies is "Tonen, niet inkorten" (0): de hele training staat er, elke oefening toont zijn rol (`roleLabel`),
// en pas als de actieve klok over de referentie is (60 minuten, een beendag 75) en de kern erop zit, zegt één regel
// onder de klok dat wat nog komt bijwerk en extra is (`overTimeLine`). Wie zelf een grens kiest (instelling
// "Hoogstens per krachttraining": `AppSettings.forgeCapStrength` en `forgeCapLegs`, 45, 60, 75 of 90) houdt het
// inkorten. Forge rekent met de geleerde duur van de training per voorgeschreven werkset
// (engine/durationLearning.ts) en haalt, als het langer zou duren, eerst sets bijwerk weg, zoals
// "Minder tijd vandaag" de kern laat staan: eerst de extra oefeningen (`optional`), dan het bijwerk
// (`accessory`), de kern (`core`) nooit. Is de training al korter, dan verandert er niets.
//
// Het gaat alleen om de inhoud van één sessie in Forge: de planning, de geplande sessie en elk
// bestaand log blijven zoals ze zijn. Puur: geen React, geen opslag.

import type { ExercisePrescription, ExercisePriority, SessionTemplate } from '../models/training';
import { cleanExerciseName } from './exerciseMatch';
import { MOUNTAIN_MUSCLES } from './mountainMuscles';
import { servesMuscle } from './muscleVolume';
import { exerciseKey } from './strengthHistory';
import { isLegHeavyTemplate } from './scheduler';
import { joinNL } from '../utils/joinNL';
import type { Program } from '../models/program';
import { startLadderSets } from './beginnerPlan';
import { resolveStartBuild } from './beginnerStart';
import { capsTemplate, currentSessionCap } from './sessionCap';
import { calmStrengthCap } from './calmStart';
import { todayISO } from '../utils/dates';
import { trimByBudget, type Budget, type WhenStuck } from './muscleBudget';

// 0 is "Tonen, niet inkorten" (het advies, ook voor een oude back-up met Uit of zonder veld).
export const TIME_CAP_OPTIONS = [0, 45, 60, 75, 90] as const;
export type TimeCap = (typeof TIME_CAP_OPTIONS)[number];
const TIME_CAP_ADVICE: TimeCap = 0;
// De referentie voor de regel onder de klok als je niet inkort: 60 minuten, een beendag 75.
const REFERENCE_STRENGTH = 60;
const REFERENCE_LEGS = 75;

// De rol van een oefening in de training, één woord bij de oefening. De enige plek met deze namen.
const ROLE_LABEL: Record<ExercisePriority, string> = { core: 'Kern', accessory: 'Bijwerk', optional: 'Extra' };
export const roleLabel = (priority: ExercisePriority): string => ROLE_LABEL[priority];

// Een oefening houdt minstens zoveel sets voordat hij helemaal wegvalt.
const KEEP_SETS = 2;

const pick = (raw: unknown, fallback: TimeCap): TimeCap => TIME_CAP_OPTIONS.find((m) => m === raw) ?? fallback;

export function resolveTimeCap(raw: { forgeCapStrength?: unknown; forgeCapLegs?: unknown } | undefined | null): { strength: TimeCap; legs: TimeCap } {
  return { strength: pick(raw?.forgeCapStrength, TIME_CAP_ADVICE), legs: pick(raw?.forgeCapLegs, TIME_CAP_ADVICE) };
}

// De grens voor deze training: een beendag herkend aan zijn belasting (zwaar voor de benen, zoals de
// planner en Lichter bij vermoeide benen hem lezen), nooit aan een id. 0 is geen grens. De tijd per training uit de
// start of Planning (engine/sessionCap.ts, I-247) geldt ook hier, en in de rustige instap de krachtduur van die week
// (engine/calmStart.ts#calmStrengthCap, I-264: 35 en 45 minuten, dezelfde grens als Week): de laagste ervan.
export function capForTemplate(
  template: SessionTemplate,
  setting: { strength: TimeCap; legs: TimeCap },
  session: number = currentSessionCap(),
  date: string = todayISO(),
): number {
  if (template.type !== 'strength') return 0;
  const own = isLegHeavyTemplate(template) ? setting.legs : setting.strength;
  const plan = capsTemplate(template) ? session : 0;
  const calm = capsTemplate(template) ? calmStrengthCap(template.type, date) ?? 0 : 0;
  const caps = [own, plan, calm].filter((c) => c > 0);
  return caps.length > 0 ? Math.min(...caps) : 0;
}

// De werksets van een voorschrift. Een voorschrift kent alleen werksets: de opwarmsets maakt Forge er
// zelf bij, en wat er gelogd wordt telt via isWorkSet.
export const prescribedSets = (slot: Pick<ExercisePrescription, 'sets' | 'setTargets'>): number =>
  Math.max(0, slot.setTargets && slot.setTargets.length > 0 ? slot.setTargets.length : slot.sets);

// De referentie voor de regel onder de klok, in minuten: een gekozen grens, anders 60 of op een beendag 75.
// Een training die geen krachttraining is heeft er geen (0).
export function referenceMinutes(template: SessionTemplate, setting: { strength: TimeCap; legs: TimeCap }, date: string = todayISO()): number {
  if (template.type !== 'strength') return 0;
  const cap = capForTemplate(template, setting, currentSessionCap(), date);
  if (cap > 0) return cap;
  return isLegHeavyTemplate(template) ? REFERENCE_LEGS : REFERENCE_STRENGTH;
}

// "Je zit op 64 minuten. Wat nog komt is bijwerk en extra. Stoppen kan." Alleen als de actieve tijd (pauzes tellen
// niet, forgeSession.ts#activeSeconds) over de referentie is, elke werkset van de kern is afgevinkt, en er nog een
// open werkset van bijwerk of extra is. Het noemt alleen de rollen die nog open zijn.
export function overTimeLine(args: {
  activeSec: number;
  reference: number;
  exercises: readonly { slot: string; rows: readonly { kind: string; done: boolean }[] }[];
  priorityOf: (slot: string) => ExercisePriority;
}): string | undefined {
  const { activeSec, reference } = args;
  if (!(reference > 0) || activeSec <= reference * 60) return undefined;
  const open = new Set<ExercisePriority>();
  for (const ex of args.exercises) {
    const prio = args.priorityOf(ex.slot);
    const hasOpen = ex.rows.some((r) => r.kind === 'work' && !r.done);
    if (!hasOpen) continue;
    if (prio === 'core') return undefined;
    open.add(prio);
  }
  if (open.size === 0) return undefined;
  const what = open.size === 2 ? 'bijwerk en extra' : open.has('accessory') ? 'bijwerk' : 'extra';
  return `Je zit op ${Math.floor(activeSec / 60)} minuten. Wat nog komt is ${what}. Stoppen kan.`;
}

export const setsOf = (list: readonly ExercisePrescription[]) => list.reduce((n, s) => n + prescribedSets(s), 0);

export function withoutLastSet(slot: ExercisePrescription): ExercisePrescription {
  if (slot.setTargets && slot.setTargets.length > 0) {
    const setTargets = slot.setTargets.slice(0, -1);
    return { ...slot, setTargets, sets: setTargets.length };
  }
  return { ...slot, sets: Math.max(0, slot.sets - 1) };
}

export interface TimeCapResult {
  slots: ExercisePrescription[];
  // De grens; 0 = geen.
  cap: number;
  // Hoe lang de training zou duren, en na het inkorten (in minuten, niet afgerond).
  fromMinutes: number;
  minutes: number;
  // Sets die wegvielen bij oefeningen die blijven, en de oefeningen die helemaal wegvielen.
  setsRemoved: number;
  dropped: string[];
  // Ook zonder bijwerk past de training niet onder de grens: de kern blijft staan.
  coreOver: boolean;
  // De voorschriften voor het inkorten en de minuten per werkset, voor capLineFor.
  from: ExercisePrescription[];
  perSet: number;
  // Forge slim (engine/forgeSlim.ts): ingekort op vulgraad per spier, niet op etiket. Dan kan ook de kern sets
  // inleveren (tot twee), en tellen capLineFor en capRemovedFor die mee.
  byBudget?: true;
}

// Wat Forge slim meegeeft: het richtdoel per spier en de rest van de week zonder deze sessie (muscleBudget.ts).
export interface CapBudget {
  targets: Budget;
  weekSoFar: Budget;
  whenStuck?: WhenStuck;
  // Bergoefeningen: bij gelijke vulgraad gaan andere sets eerst (muscleBudget.ts#trimByBudget, I3).
  keep?: (slot: ExercisePrescription) => boolean;
}
const EPS = 1e-9;

// Kort de voorschriften in tot ze onder de grens passen.
// De duur per werkset is `minutesPerSet` (geleerd uit je logs, durationLearning.ts#learnedMinutesPerSet),
// of anders `fullMinutes`, de verwachte duur van de hele training (`fullSlots`), gedeeld door de werksets
// ervan. Zo blijft de grens staan als je vaker ingekort traint en de geleerde duur korter wordt. Eerst gaat er telkens één set af van de oefening
// met de meeste sets boven de twee (bij gelijk de laatste), bij de extra oefeningen en daarna bij het
// bijwerk. Pas als alles op twee staat valt een hele oefening weg, eerst een extra, van achteren af.
// `keep` beschermt oefeningen (servesMountainMuscle bij een bergdoel): die leveren pas sets in als alle andere
// extra's en bijwerk op twee staan, gaan dan eerst naar één set en vallen als allerlaatste weg.
//
// Met `budget` (Forge slim, A3): dezelfde grens in werksets (zoveel als in de minuten passen), ingekort met
// muscleBudget.ts#trimByBudget. De kern houdt minstens twee sets, een hoofdspier blijft op zijn minimum zolang
// het past, en er komt nooit een set bij. `keep` is dan alleen de gelijkspelbreker: bij gelijke vulgraad gaat eerst
// een set van een oefening zonder keep.
export function capSlots(args: { slots: ExercisePrescription[]; fullSlots?: ExercisePrescription[]; fullMinutes: number; minutesPerSet?: number; cap: number; keep?: (slot: ExercisePrescription) => boolean; budget?: CapBudget }): TimeCapResult {
  const { slots, fullMinutes, cap } = args;
  const fullSets = setsOf(args.fullSlots ?? slots);
  const perSet = args.minutesPerSet !== undefined && args.minutesPerSet > 0 ? args.minutesPerSet : fullSets > 0 && fullMinutes > 0 ? fullMinutes / fullSets : 0;
  const minutesOf = (list: readonly ExercisePrescription[]) => perSet * setsOf(list);
  const fromMinutes = minutesOf(slots);
  const none: TimeCapResult = { slots, cap, fromMinutes, minutes: fromMinutes, setsRemoved: 0, dropped: [], coreOver: false, from: slots, perSet };
  if (!(cap > 0) || perSet === 0 || fromMinutes <= cap) return none;
  if (args.budget) return capByBudget(slots, cap, perSet, fromMinutes, args.keep && !args.budget.keep ? { ...args.budget, keep: args.keep } : args.budget);

  // null = weggevallen; de volgorde van de training blijft.
  const list: (ExercisePrescription | null)[] = [...slots];
  const dropped: string[] = [];
  const now = () => minutesOf(list.filter((s): s is ExercisePrescription => s !== null));
  const TIERS = ['optional', 'accessory'] as const;
  const isKept = (i: number) => !!args.keep?.(slots[i]);
  // Binnen een laag eerst de gewone oefeningen, de beschermde (bergspieren bij een bergdoel) als laatste.
  const inTier = (tier: (typeof TIERS)[number], keep: boolean) => list.flatMap((s, i) => (s && s.priority === tier && isKept(i) === keep ? [i] : []));
  // Telkens een set eraf bij de oefening met de meeste sets boven `floor` (bij gelijk de laatste).
  const trim = (indices: number[], floor: number): boolean => {
    let best = -1;
    for (const i of indices) if (prescribedSets(list[i]!) > floor && (best < 0 || prescribedSets(list[i]!) >= prescribedSets(list[best]!))) best = i;
    if (best < 0) return false;
    list[best] = withoutLastSet(list[best]!);
    return true;
  };
  const drop = (indices: number[]): boolean => {
    const i = indices.at(-1);
    if (i === undefined) return false;
    dropped.push(cleanExerciseName(list[i]!.exerciseName));
    list[i] = null;
    return true;
  };
  // Eerst sets eraf, laag voor laag, tot elke oefening er nog twee heeft. De beschermde oefeningen (bergspieren)
  // komen pas aan de beurt als alle andere van extra en bijwerk op twee staan, in welke laag ze ook zitten: een
  // kuitheffing die als extra in de training staat gaat niet weg voordat een gewone bijwerkoefening weg is.
  for (const keep of [false, true]) for (const tier of TIERS) while (now() > cap && trim(inTier(tier, keep), KEEP_SETS));
  // Pas dan hele oefeningen, laag voor laag en van achteren af: eerst de gewone, dan gaan de beschermde naar
  // één set, en pas als laatste vallen die weg.
  for (const tier of TIERS) while (now() > cap && drop(inTier(tier, false)));
  for (const tier of TIERS) while (now() > cap && trim(inTier(tier, true), 1));
  for (const tier of TIERS) while (now() > cap && drop(inTier(tier, true)));
  // Sets van een oefening die daarna toch helemaal wegviel tellen niet als losse sets.
  const kept = list.filter((s): s is ExercisePrescription => s !== null);
  const keptIds = new Set(kept.map((s) => s.id));
  const removedFromKept = slots.filter((s) => keptIds.has(s.id)).reduce((n, s) => n + prescribedSets(s), 0) - setsOf(kept);
  const minutes = minutesOf(kept);
  return { slots: kept, cap, fromMinutes, minutes, setsRemoved: removedFromKept, dropped, coreOver: minutes > cap, from: slots, perSet };
}

// Forge slim: inkorten op vulgraad binnen de grens. Een oefening die op nul sets komt valt weg.
function capByBudget(slots: ExercisePrescription[], cap: number, perSet: number, fromMinutes: number, budget: CapBudget): TimeCapResult {
  const maxSets = Math.floor(cap / perSet + EPS);
  const trim = trimByBudget({ slots, maxSets, targets: budget.targets, weekSoFar: budget.weekSoFar, whenStuck: budget.whenStuck, ...(budget.keep ? { keep: budget.keep } : {}) });
  const keptIds = new Set(trim.slots.map((s) => s.id));
  const dropped = slots.filter((s) => !keptIds.has(s.id)).map((s) => cleanExerciseName(s.exerciseName));
  const setsRemoved = slots.filter((s) => keptIds.has(s.id)).reduce((n, s) => n + prescribedSets(s), 0) - setsOf(trim.slots);
  const minutes = perSet * setsOf(trim.slots);
  return { slots: trim.slots, cap, fromMinutes, minutes, setsRemoved, dropped, coreOver: minutes > cap + EPS, from: slots, perSet, byBudget: true };
}

// De beginnersstart op heel licht (engine/beginnerPlan.ts#startLadderSets): hoogstens `maxSets` werksets. Eerst vallen
// extra oefeningen weg, van achteren af (week 3 is zo de korte versie met volle sets), dan gaat er telkens een set af
// bij de oefening met de meeste sets (bij gelijk de laatste): bijwerk tot twee, de kern tot twee, daarna alles tot
// een. Pas dan valt bijwerk weg, van achteren af. De kern valt nooit weg. Alleen de inhoud van deze sessie in Forge.
export function capWorkSets(slots: ExercisePrescription[], maxSets: number): ExercisePrescription[] {
  if (setsOf(slots) <= maxSets) return slots;
  const list: (ExercisePrescription | null)[] = [...slots];
  const total = () => setsOf(list.filter((s): s is ExercisePrescription => s !== null));
  const of = (tiers: readonly ExercisePriority[]) => list.flatMap((s, i) => (s && tiers.includes(s.priority) ? [i] : []));
  const dropLast = (tiers: readonly ExercisePriority[]): boolean => {
    const i = of(tiers).at(-1);
    if (i === undefined) return false;
    list[i] = null;
    return true;
  };
  const trim = (tiers: readonly ExercisePriority[], floor: number): boolean => {
    let best = -1;
    for (const i of of(tiers)) if (prescribedSets(list[i]!) > floor && (best < 0 || prescribedSets(list[i]!) >= prescribedSets(list[best]!))) best = i;
    if (best < 0) return false;
    list[best] = withoutLastSet(list[best]!);
    return true;
  };
  while (total() > maxSets && dropLast(['optional']));
  while (total() > maxSets && trim(['accessory'], KEEP_SETS));
  while (total() > maxSets && trim(['core'], KEEP_SETS));
  while (total() > maxSets && trim(['accessory', 'core'], 1));
  while (total() > maxSets && dropLast(['accessory']));
  return list.filter((s): s is ExercisePrescription => s !== null);
}

// De voorschriften van een krachttraining op `date` in de beginnersstart: de sets van die week van de ladder, gemeten
// aan de werksets van het gewone plan (`fullSlots`). Buiten de ladder, bij Gewoon of zonder Akkoord op de ladder blijft
// alles staan.
export function startLadderSlots(
  slots: ExercisePrescription[],
  fullSlots: readonly ExercisePrescription[],
  args: { program: Pick<Program, 'startDate' | 'phases'> | null | undefined; date: string; settings: { beginnerBuild?: unknown; beginnerLadder?: unknown } },
): ExercisePrescription[] {
  const max = startLadderSets(args.program, args.date, resolveStartBuild(args.settings), setsOf(fullSlots));
  return max === undefined ? slots : capWorkSets(slots, max);
}

const roundTo5 = (m: number) => Math.max(5, Math.round(m / 5) * 5);

// De ene rustige regel in Forge, alleen als er iets wegviel.
// "Ingekort tot ongeveer 60 minuten: 2 sets bijwerk vallen weg."
// Slim: "Ingekort tot ongeveer 45 minuten: Curl valt weg, en 4 sets verdeeld over de rest."
export function timeCapLine(r: TimeCapResult): string | undefined {
  if (r.setsRemoved === 0 && r.dropped.length === 0) return undefined;
  const parts: string[] = [];
  if (r.dropped.length > 0) parts.push(`${joinNL(r.dropped)} ${r.dropped.length === 1 ? 'valt' : 'vallen'} weg${r.setsRemoved > 0 ? ',' : ''}`);
  if (r.setsRemoved > 0) {
    // Bij Slim kan ook de kern sets inleveren: dan geen etiket. De sets komen dan van meerdere oefeningen, en de
    // regel zegt dat het om de rest samen gaat, zodat hij niet botst met "2 sets weg" bij één oefening (Lookout r9).
    const sets = `${r.setsRemoved} ${r.setsRemoved === 1 ? 'set' : 'sets'}${r.byBudget ? '' : ' bijwerk'}`;
    const verb = `${r.setsRemoved === 1 ? 'valt' : 'vallen'} weg`;
    if (r.byBudget) parts.push(r.dropped.length > 0 ? `en ${sets} ${r.setsRemoved === 1 ? 'van een andere oefening' : 'verdeeld over de rest'}` : `${sets} ${verb}${r.setsRemoved === 1 ? '' : ', verdeeld over de oefeningen'}`);
    else parts.push(r.dropped.length > 0 ? `net als ${sets}` : `${sets} ${verb}`);
  }
  const head = `Ingekort tot ongeveer ${roundTo5(r.minutes)} minuten: ${parts.join(' ')}.`;
  return r.coreOver ? `${head} De kernsets blijven staan, ook al kom je dan boven de ${r.cap}.` : head;
}

// De regel bij wat er echt op het scherm staat. Een heropend concept houdt wat je al deed (mergeDraft): een
// oefening die bij het inkorten wegviel maar met afgevinkte sets in de sessie staat, valt dan niet weg, en een
// oefening die de volle sets hield telt niet als ingekort. Per plek telt het verschil tussen het voorschrift
// en de werksets in de sessie, alleen bij extra oefeningen en bijwerk; de kern wordt nooit ingekort.
// Aanroepen met de eerste stand van de sessie.
export function capLineFor(r: TimeCapResult, workout: readonly { slot: string; rows: readonly { kind: string }[] }[]): string | undefined {
  if (r.setsRemoved === 0 && r.dropped.length === 0) return undefined;
  const bySlot = new Map(workout.map((e) => [e.slot, e]));
  let setsRemoved = 0;
  let sets = 0;
  let coreSets = 0;
  const dropped: string[] = [];
  for (const slot of r.from) {
    const ex = bySlot.get(slot.id);
    // Bij Slim (byBudget) telt ook de kern mee: die kan sets inleveren, tot twee.
    const counts = slot.priority !== 'core' || !!r.byBudget;
    if (!ex) {
      if (counts) dropped.push(cleanExerciseName(slot.exerciseName));
      continue;
    }
    const work = ex.rows.filter((row) => row.kind === 'work').length;
    sets += work;
    if (slot.priority === 'core') coreSets += work;
    if (counts) setsRemoved += Math.max(0, prescribedSets(slot) - work);
  }
  // Alleen als de kern zelf al boven de grens komt; een oefening die je zelf liet staan is geen kern.
  return timeCapLine({ ...r, setsRemoved, dropped, minutes: r.perSet * sets, coreOver: r.perSet * coreSets > r.cap });
}

// Hoeveel sets van deze oefening de tijdsgrens wegnam en die nog weg zijn: het verschil tussen het voorschrift
// en wat het inkorten overliet, min wat jij er sindsdien bij zette (werksets nu in de sessie, plus de sets die
// jij zelf weghaalde en kunt terugzetten). Zo zegt de oefening zelf wat er wegviel, en Set toevoegen telt mee.
// Bij Vast wordt de kern nooit ingekort, dus daar is het altijd 0.
// `effSlots` zijn de voorschriften na Lichter (legDayEase.ts#easeSlots): een set die Lichter wegnam telt niet als
// "weg door je tijdsgrens", dus het nu-aantal wordt tegen de voorschriften van het scherm gehouden.
export function capRemovedFor(r: Pick<TimeCapResult, 'from' | 'slots' | 'byBudget'>, ex: { slot: string; rows: readonly { kind: string }[]; dropped?: readonly unknown[] }, effSlots?: readonly ExercisePrescription[]): number {
  const before = r.from.find((s) => s.id === ex.slot);
  const after = r.slots.find((s) => s.id === ex.slot);
  const shown = effSlots?.find((s) => s.id === ex.slot) ?? after;
  // Bij Slim kan de kern sets inleveren (tot twee), dan telt hij hier mee.
  if (!before || !after || (before.priority === 'core' && !r.byBudget)) return 0;
  const removed = prescribedSets(before) - prescribedSets(after);
  const now = ex.rows.filter((row) => row.kind === 'work').length + (ex.dropped?.length ?? 0);
  return Math.max(0, removed - Math.max(0, now - prescribedSets(shown ?? after)));
}

// "1 set weg door je tijdsgrens", bij de oefening zelf.
export const capRemovedLine = (n: number): string => `${n === 1 ? '1 set' : `${n} sets`} weg door je tijdsgrens`;

// Een oefening die een bergspier bedient met minstens 0,5 (kuit, scheen, bilspieren; engine/mountainMuscles.ts,
// engine/muscleVolume.ts#servesMuscle), of een evenwichtsoefening (de rij Enkel en evenwicht).
// Alleen bij een bergdoel met "Spieren voor de berg" aan geeft Forge dit als `keep` aan capSlots.
//
// Tot I-240 stap 1 was dit "de bergspier is hoofdspier". De drempel 0,5 beschermt zeven oefeningen meer, die een
// bergspier als helper hebben: front squat, hack squat, leg press quad-biased (bilspieren 0,5) en de vier
// heupabducties (bilspieren 0,5). De evenwichtsoefeningen hebben de kuit nu alleen licht (0,25) en blijven beschermd
// via hun patroon. De lijst staat vast in forgeTimeCap.test.ts. Besluit:
// docs/beslissingen/2026-12-01-spiergewichten-gedrag-gelijk.md.
export function servesMountainMuscle(slot: Pick<ExercisePrescription, 'id' | 'exerciseName'>): boolean {
  const exercise = exerciseKey(slot.id, slot.exerciseName).exercise;
  return !!exercise && (exercise.pattern === 'balance' || MOUNTAIN_MUSCLES.some((m) => servesMuscle(exercise, m)));
}
