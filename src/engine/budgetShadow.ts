// ASCEND: schaduwmodus van het spierbudget (docs/ontwerp/Forge slim ontwerp 2026-12-02.md, bouwstap 2 en paragraaf
// 14.6). Per sessie draaien het oude inkorten (forgeTimeCap.ts#capSlots, op etiket) en het nieuwe
// (muscleBudget.ts#trimByBudget, op vulgraad tegen het richtdoel) naast elkaar, op dezelfde grens, en komt per spier
// terug wat de week na het oude en na het nieuwe inkorten geeft, met een redencode (14.4).
//
// De week komt altijd uit forgeSlotsFor (A4): een opgeslagen programma met cycli vult de sessie, en alleen zonder
// programma het sjabloon. Nooit rechtstreeks uit `template.exercises`.
//
// Puur en deterministisch, en nergens zichtbaar: alleen de tests en één ontwikkelregel in de console
// (components/forge/useBudgetShadowLog.ts, achter utils/debugFlag.ts). Forge zelf blijft op capSlots.

import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import { addDays, mondayOfWeek } from '../utils/dates';
import { forgeSlotsFor } from './forgeSlots';
import { mergedGuestIds, topUpLapsedFor } from './sessionMerge';
import { capSlots, prescribedSets, setsOf } from './forgeTimeCap';
import { BUDGET_ADVICE, fillByBudget, referenceTargets, sessionValue, stepTargets, trimByBudget, weekValue, type Budget, type FillResult, type TrimReason, type WhenStuck } from './muscleBudget';
import { muscleVolumeByWeek } from './muscleVolume';

const EPS = 1e-9;

// De redencodes van 14.4 die per spier kunnen gelden. `onder_minimum` en `tekort`: het nieuwe inkorten laat de spier
// meer houden dan het oude, omdat hij onder zijn minimum zou komen (oud) of verder onder zijn doel zit.
export type ShadowReason = TrimReason | 'onder_minimum' | 'tekort';

export interface MuscleDiff {
  muscle: MuscleGroup;
  // De week (rest plus deze sessie) na het oude en na het nieuwe inkorten, in fractionele harde sets.
  old: number;
  new: number;
  target: number;
  reason: ShadowReason;
}

export interface SessionShadow {
  templateId: string;
  date: string;
  // De grens in werksets; Infinity is geen grens.
  maxSets: number;
  before: number;
  oldSets: number;
  newSets: number;
  oldSlots: ExercisePrescription[];
  newSlots: ExercisePrescription[];
  // Alleen doelspieren (richtdoel boven 0) waar oud en nieuw verschillen, in de volgorde van MUSCLE_GROUPS.
  diffs: MuscleDiff[];
  // Uit trimByBudget: trede 2 en 3 (14.2, I6). `grens_niet_haalbaar` als het nieuwe er na trede 3 nog boven blijft.
  broken: MuscleGroup[];
  over: number;
  limit?: 'grens_niet_haalbaar';
}

export interface ShadowSessionArgs {
  templateId: string;
  date: string;
  // De voorschriften zoals capSlots ze krijgt (na variant en beginnersladder), en de volle training.
  slots: ExercisePrescription[];
  fullSlots?: ExercisePrescription[];
  fullMinutes: number;
  minutesPerSet?: number;
  // De tijdsgrens in minuten (0 is geen).
  cap: number;
  // Een proefgrens in werksets voor de vergelijking: gaat voor `cap`. Het oude inkorten krijgt dan zoveel minuten als
  // die sets kosten.
  maxSets?: number;
  keep?: (slot: ExercisePrescription) => boolean;
  // Het richtdoel (D5: inkorten rekent ertegen); standaard het advies.
  targets?: Budget;
  // De rest van de week zonder deze sessie: gedaan en gepland.
  weekSoFar: Budget;
  whenStuck?: WhenStuck;
}

const perSetOf = (a: Pick<ShadowSessionArgs, 'slots' | 'fullSlots' | 'fullMinutes' | 'minutesPerSet'>): number => {
  if (a.minutesPerSet !== undefined && a.minutesPerSet > 0) return a.minutesPerSet;
  const sets = setsOf(a.fullSlots ?? a.slots);
  return sets > 0 && a.fullMinutes > 0 ? a.fullMinutes / sets : 0;
};

function reasonFor(m: MuscleGroup, oldWeek: Budget, newWeek: Budget, targets: Budget, trim: ReturnType<typeof trimByBudget>): ShadowReason {
  if (trim.broken.includes(m)) return 'rand_gebroken';
  if (newWeek[m] > oldWeek[m]) return oldWeek[m] < Math.min(BUDGET_ADVICE.minimum, targets[m]) - EPS ? 'onder_minimum' : 'tekort';
  const named = [...trim.steps].reverse().find((s) => s.muscle === m);
  if (named) return named.reason;
  return newWeek[m] >= targets[m] - EPS ? 'overschot' : 'volst';
}

// Eén sessie in de schaduw. Het oude inkorten is precies capSlots zoals Forge hem nu draait; het nieuwe is
// trimByBudget op dezelfde grens, omgerekend naar werksets (zoveel sets als in de minuten passen).
export function shadowSession(a: ShadowSessionArgs): SessionShadow {
  const targets = a.targets ?? referenceTargets();
  const perSet = perSetOf(a);
  const trial = a.maxSets !== undefined && Number.isFinite(a.maxSets);
  const cap = trial ? (perSet > 0 ? perSet : 1) * a.maxSets! : a.cap;
  const minutesPerSet = trial && !(perSet > 0) ? 1 : a.minutesPerSet;
  const maxSets = trial ? a.maxSets! : cap > 0 && perSet > 0 ? Math.floor(cap / perSet + EPS) : Infinity;
  const old = capSlots({ slots: a.slots, fullSlots: a.fullSlots, fullMinutes: a.fullMinutes, minutesPerSet, cap, keep: a.keep });
  const trim = trimByBudget({ slots: a.slots, maxSets, targets, weekSoFar: a.weekSoFar, whenStuck: a.whenStuck });
  const oldWeek = Object.fromEntries(Object.entries(sessionValue(old.slots)).map(([m, v]) => [m, v + a.weekSoFar[m as MuscleGroup]])) as Budget;
  const newWeek = Object.fromEntries(Object.entries(sessionValue(trim.slots)).map(([m, v]) => [m, v + a.weekSoFar[m as MuscleGroup]])) as Budget;
  const diffs = MUSCLE_GROUPS.filter((m) => targets[m] > 0 && Math.abs(oldWeek[m] - newWeek[m]) > EPS).map((m) => ({
    muscle: m,
    old: oldWeek[m],
    new: newWeek[m],
    target: targets[m],
    reason: reasonFor(m, oldWeek, newWeek, targets, trim),
  }));
  return {
    templateId: a.templateId,
    date: a.date,
    maxSets,
    before: setsOf(a.slots),
    oldSets: setsOf(old.slots),
    newSets: setsOf(trim.slots),
    oldSlots: old.slots,
    newSlots: trim.slots,
    diffs,
    broken: trim.broken,
    over: trim.over,
    ...(trim.over > 0 ? { limit: 'grens_niet_haalbaar' as const } : {}),
  };
}

type Model = Parameters<typeof forgeSlotsFor>[1];

export interface ShadowDay {
  template: Pick<SessionTemplate, 'id' | 'exercises'>;
  date: string;
  cap?: number;
  fullMinutes?: number;
  minutesPerSet?: number;
  maxSets?: number;
}

// A4: de krachttrainingen van een week, elk via forgeSlotsFor (programma met cycli, stappen, toevoegingen).
export function weekSlots(days: readonly ShadowDay[], model: Model): ExercisePrescription[][] {
  return days.map((d) => forgeSlotsFor(d.template, model, d.date));
}

export interface WeekShadow {
  // De volle week zoals gepland, per spier.
  planned: Budget;
  sessions: SessionShadow[];
  // Aanvullen (14.3) op dezelfde week, alleen ter vergelijking: per dag in volgorde, tot het werkdoel (D4) vanaf de
  // geplande week, binnen de grens van die dag.
  fill: FillResult[];
}

// Een week in de schaduw: per sessie het oude en nieuwe inkorten met de rest van de week als `weekSoFar` (de andere
// dagen zoals gepland, I1), en aanvullen van dag tot dag.
export function shadowWeek(args: { days: readonly ShadowDay[]; model: Model; targets?: Budget; keep?: (slot: ExercisePrescription) => boolean; whenStuck?: WhenStuck }): WeekShadow {
  const targets = args.targets ?? referenceTargets();
  const slots = weekSlots(args.days, args.model);
  const values = slots.map(sessionValue);
  const planned = weekValue(slots);
  const sessions = args.days.map((d, k) =>
    shadowSession({
      templateId: d.template.id,
      date: d.date,
      slots: slots[k],
      fullMinutes: d.fullMinutes ?? 0,
      minutesPerSet: d.minutesPerSet,
      cap: d.cap ?? 0,
      maxSets: d.maxSets,
      keep: args.keep,
      targets,
      weekSoFar: Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, planned[m] - values[k][m]])) as Budget,
      whenStuck: args.whenStuck,
    }),
  );
  const work = stepTargets(planned, targets);
  const filled = slots.map((s) => [...s]);
  const fill: FillResult[] = [];
  for (let k = 0; k < args.days.length; k++) {
    const d = args.days[k];
    const rest = weekValue(filled.filter((_, j) => j !== k));
    const perSet = perSetOf({ slots: slots[k], fullMinutes: d.fullMinutes ?? 0, minutesPerSet: d.minutesPerSet });
    const maxSets = d.maxSets ?? ((d.cap ?? 0) > 0 && perSet > 0 ? Math.floor(d.cap! / perSet + EPS) : Infinity);
    const r = fillByBudget({ slots: filled[k], maxSets, targets: work, reference: targets, weekSoFar: rest });
    filled[k] = r.slots;
    fill.push(r);
  }
  return { planned, sessions, fill };
}

// De rest van de week voor de ontwikkelregel in Forge (A4, I1: vulgraad is gedaan plus gepland). Gedaan: de krachtlogs
// van deze week tot en met `date`, zonder de log van deze sessie zelf.
export function doneThisWeek(logs: readonly SessionLog[], date: string, plannedSessionId?: string): Budget {
  const monday = mondayOfWeek(date);
  const mine = (l: SessionLog) => plannedSessionId !== undefined && l.plannedSessionId === plannedSessionId;
  const week = muscleVolumeByWeek(logs.filter((l) => l.completedDate >= monday && l.completedDate <= date && !mine(l))).find((w) => w.weekStart === monday);
  return Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, week?.sets[m] ?? 0])) as Budget;
}

// Gepland: de open krachtrijen van deze week, behalve deze sessie, elk via forgeSlotsFor op zijn eigen dag (A4). Open is
// gepland of verplaatst, nog zonder log en niet voor vandaag (een gemiste rij telt niet meer mee).
export function plannedThisWeek(args: {
  planned: readonly (Pick<PlannedSession, 'id' | 'templateId' | 'scheduledDate' | 'status'> & Partial<Pick<PlannedSession, 'forgeAdd' | 'mergedInto' | 'catchUp'>>)[];
  templates: readonly Pick<SessionTemplate, 'id' | 'type' | 'exercises'>[];
  model: Model;
  date: string;
  today: string;
  logs: readonly SessionLog[];
  plannedSessionId?: string;
}): Budget {
  const monday = mondayOfWeek(args.date);
  const sunday = addDays(monday, 6);
  const logged = new Set(args.logs.map((l) => l.plannedSessionId).filter((x): x is string => !!x));
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  const open = args.planned.filter((s) => {
    const t = byId.get(s.templateId);
    return t?.type === 'strength' && (s.status === 'planned' || s.status === 'moved') && s.id !== args.plannedSessionId && !logged.has(s.id) && s.scheduledDate >= monday && s.scheduledDate <= sunday && s.scheduledDate >= args.today;
  });
  // Een gastheer met een samenvoeging (I-382) telt met zijn samengevoegde lijst, zodat Forge, Vandaag en Week gelijk tellen.
  const merged = mergedGuestIds(args.planned, logged, args.today);
  const topUpLapsed = topUpLapsedFor(args.planned, logged, args.today);
  return weekValue(open.map((s) => forgeSlotsFor(byId.get(s.templateId)!, args.model, s.scheduledDate, { row: s, templateOf: (id) => byId.get(id), merged, topUpLapsed })));
}

// Gedaan plus gepland: de `weekSoFar` voor deze sessie.
export function weekSoFarFor(args: Parameters<typeof plannedThisWeek>[0]): Budget {
  const done = doneThisWeek(args.logs, args.date, args.plannedSessionId);
  const planned = plannedThisWeek(args);
  return Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, done[m] + planned[m]])) as Budget;
}

const num = (n: number) => (Math.round(n * 100) / 100).toString();

// De ontwikkelregel: één regel per sessie, alleen in de console. Geen tekst voor de gebruiker.
export function shadowLine(s: SessionShadow): string {
  const head = `Schaduw ${s.templateId} ${s.date}: grens ${Number.isFinite(s.maxSets) ? `${s.maxSets} sets` : 'geen'}, van ${s.before} naar oud ${s.oldSets}, nieuw ${s.newSets}`;
  const diffs = s.diffs.map((d) => `${d.muscle} ${num(d.old)} > ${num(d.new)} van ${num(d.target)} (${d.reason})`);
  const tail = [...(s.broken.length > 0 ? [`rand gebroken: ${s.broken.join(', ')}`] : []), ...(s.limit ? [`${s.limit}, ${s.over} erboven`] : [])];
  return [head, ...(diffs.length > 0 ? diffs : ['geen verschil per spier']), ...tail].join('; ');
}

// Zoveel sets per oefening, kort: "mf-bench-press 3, ex6 2".
export const slotsLine = (slots: readonly ExercisePrescription[]): string => slots.map((s) => `${s.id} ${prescribedSets(s)}`).join(', ');
