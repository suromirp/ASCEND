// ASCEND: een gemiste krachttraining samenvoegen met een andere van dezelfde week (I-382 stap 2, ontwerp
// `docs/onderzoek/Ontwerp samenvoegen en bijvullen 2026-12-12.md` hoofdstuk 5, besluit
// docs/beslissingen/2026-12-12-samenvoegen-basis.md). Puur: geen React, geen opslag, geen log.
//
// Wat het doet: van beide trainingen blijven alleen de samengestelde oefeningen over (squat, hinge, lunge, duwen en
// trekken, warmup.ts#COMPOUND_PATTERNS), eerst die van de gastheer, dan die van de gast. Past dat niet in de
// tijdsgrens, dan kort muscleBudget.ts#trimByBudget in op vulgraad per spier (de kern houdt twee sets). De 48 uur
// toetst de bestaande planregel (scheduler.ts#respectsHeavySpacing) met een rij die de zware assen van beide heeft.
// De uitkomst is een `forgeAdd` (soort merge) voor de gastheer: de sets per slot, vastgezet op het moment van Akkoord.
// `trim` en `addedExercises` zijn hier niet bruikbaar (besluit, punt 1): het inkorten is trimByBudget, de lijst staat
// op de rij en raakt geen sjabloon.

import type { ExercisePrescription, ForgeAdd, PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { MuscleGroup } from '../models/exercise';
import { addDays, daysBetween, mondayOfWeek } from '../utils/dates';
import { weekSoFarFor } from './budgetShadow';
import { toppedUpIds } from './sessionMerge';
import { learnedMinutesPerSet } from './durationLearning';
import { forgeSlotsFor } from './forgeSlots';
import { capForTemplate, type TimeCap } from './forgeTimeCap';
import { weekAimTargets } from './forgeSlim';
import { budgetLine, sessionValue, TARGET_MUSCLES, trimByBudget, type Budget } from './muscleBudget';
import { prescribedSets, setsOf } from './prescribedSets';
import { respectsHeavySpacing } from './scheduler';
import { leavesNextHardFresh, type AdviceInputs } from './adviceShared';
import { RACE_GUARD_DAYS, raceDatesOf } from './raceWindow';
import { resolveEffectiveStressProfile } from './stressProfile';
import { exerciseKey } from './strengthHistory';
import { isGymStrengthTemplate } from './templateRoles';
import { isCompound } from './warmup';
import { MERGE_CAP_ADVICE, resolveStrengthSettings, type MergeCap, type StrengthSettings } from './strengthSettings';

// Eén keer opwarmen per training (weekFromRules.ts, MIN_PER_SET.warmup): samenvoegen spaart de tweede.
export const MERGE_WARMUP_MINUTES = 8;
// Zonder geleerde duur: de duur van het sjabloon gedeeld door zijn sets, nooit minder dan dit per set.
const MIN_MINUTES_PER_SET = 2;
// Je tijdsgrens op geen grens: dan geldt voor samenvoegen deze bovengrens (de hoogste keuze van de tijdsgrens).
export const MERGE_CAP_FALLBACK = 90;

export { MERGE_CAP_ADVICE, MERGE_CAPS, type MergeCap } from './strengthSettings';

export interface MergeContext {
  sessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  logs: readonly SessionLog[];
  model: StrengthSettings | undefined;
  // Je eigen schatting van de duur per sjabloon (settings.sessionDurationEstimates).
  durations?: Partial<Record<string, number>>;
  timeCap: { strength: TimeCap; legs: TimeCap };
  today: string;
  openDraft?: string;
}

export type MergeRefusal = 'geen_kracht' | 'al_samengevoegd' | 'al_bijgevuld' | 'andere_week' | 'gastheer_niet_open' | 'geen_lifts' | 'te_lang' | 'rust_48' | 'afbouw' | 'uit';

export interface MergePlan {
  guest: PlannedSession;
  host: PlannedSession;
  guestTemplate: SessionTemplate;
  hostTemplate: SessionTemplate;
  // De oefeningen van de samengevoegde training, in volgorde, met de sets die Forge toont.
  slots: (ExercisePrescription & { from: string })[];
  // Wat apart zou gaan (beide trainingen volledig) en wat het samen kost, in minuten.
  minutes: { before: number; after: number };
  // De grens waarmee gerekend is, in minuten.
  limit: number;
  // Doelspieren die deze week onder hun minimum eindigen, met hoeveel sets ze dan van hun doel af zitten.
  short: { muscle: MuscleGroup; sets: number }[];
}

const templateMap = (ctx: Pick<MergeContext, 'templates'>) => new Map(ctx.templates.map((t) => [t.id, t]));

const fullMinutesOf = (t: SessionTemplate, durations: MergeContext['durations']) => {
  const own = durations?.[t.id];
  return own && own > 0 ? own : t.durationVariants.full;
};

// Een samengestelde oefening: het bewegingspatroon, niet het etiket kern (ontwerp hoofdstuk 2).
export function isCompoundSlot(slot: Pick<ExercisePrescription, 'id' | 'exerciseName'>): boolean {
  const exercise = exerciseKey(slot.id, slot.exerciseName).exercise;
  return !!exercise && isCompound(exercise);
}

// De minuten per werkset: geleerd uit je logs van de gastheer, anders de duur van het sjabloon min opwarmen gedeeld
// door zijn sets.
function minutesPerSet(template: SessionTemplate, slots: readonly ExercisePrescription[], ctx: MergeContext): number {
  const learned = learnedMinutesPerSet(template, [...ctx.logs]);
  if (learned && learned > 0) return learned;
  const sets = setsOf(slots);
  const full = fullMinutesOf(template, ctx.durations);
  return sets > 0 ? Math.max(MIN_MINUTES_PER_SET, (full - MERGE_WARMUP_MINUTES) / sets) : 3;
}

// De grens in minuten: je tijdsgrens voor een beendag (een samengevoegde training heeft meestal een beenlift),
// of de eigen keuze voor samenvoegen. Op geen grens: 90.
export function mergeLimit(host: SessionTemplate, guest: SessionTemplate, ctx: Pick<MergeContext, 'timeCap'>, date: string, choice: MergeCap): number {
  if (choice !== 'grens') return choice;
  const legs = resolveEffectiveStressProfile(guest).lowerBodyLoad === 'heavy' ? guest : host;
  const own = capForTemplate(legs, ctx.timeCap, undefined, date);
  return own > 0 ? own : MERGE_CAP_FALLBACK;
}

// Een rij die de zware assen van beide sjablonen draagt, voor de 48 uur (ontwerp hoofdstuk 5).
export function combinedTemplate(host: SessionTemplate, guest: SessionTemplate): SessionTemplate {
  const a = resolveEffectiveStressProfile(host);
  const b = resolveEffectiveStressProfile(guest);
  const heavier = <K extends keyof typeof a>(k: K) => (a[k] === 'heavy' || b[k] === 'heavy' ? 'heavy' : a[k]) as (typeof a)[K];
  return { ...host, baseStressProfile: { ...a, upperBodyLoad: heavier('upperBodyLoad'), lowerBodyLoad: heavier('lowerBodyLoad') } };
}

// Een gastheer die kan: een andere open gymkrachtrij van dezelfde week, vandaag of later, zonder log, zonder een
// lopend concept in Forge (dan ben je hem al aan het doen) en zonder eerdere toevoeging.
export function isOpenHost(host: PlannedSession, guest: PlannedSession, ctx: MergeContext, loggedIds: ReadonlySet<string | undefined>): MergeRefusal | null {
  const t = templateMap(ctx).get(host.templateId);
  if (!t || !isGymStrengthTemplate(t)) return 'geen_kracht';
  if (host.id === guest.id || mondayOfWeek(host.scheduledDate) !== mondayOfWeek(guest.scheduledDate)) return 'andere_week';
  if ((host.status !== 'planned' && host.status !== 'moved') || host.scheduledDate < ctx.today || loggedIds.has(host.id)
    || host.forgeAdd !== undefined || host.mergedInto !== undefined || ctx.openDraft === host.id) return 'gastheer_niet_open';
  return null;
}

// Het plan voor één gast en één gastheer, of de reden waarom niet. Toetst niet of de gast gemist is: dat doet de
// aanroeper met catchUpEligibility (mergeProposal.ts#mergeOfferFor).
export function planMerge(guest: PlannedSession, host: PlannedSession, ctx: MergeContext, choice: MergeCap = MERGE_CAP_ADVICE): MergePlan | MergeRefusal {
  const byId = templateMap(ctx);
  const guestTemplate = byId.get(guest.templateId);
  const hostTemplate = byId.get(host.templateId);
  if (!guestTemplate || !hostTemplate || !isGymStrengthTemplate(guestTemplate)) return 'geen_kracht';
  // Een gast die al eens samengevoegd werd, gaat niet nog eens in een andere training: anders kunnen twee gastheren
  // dezelfde lifts dragen (Warden M3). Vervalt die samenvoeging, dan leest hij weer als gemist en kan inhalen nog.
  if (guest.mergedInto !== undefined) return 'al_samengevoegd';
  // Een gast waarvan de sets al bijgevuld zijn (I-387) gaat niet ook nog op in een andere training: dan telt hij dubbel.
  // Alleen zolang het bijvullen geldt (sessionMerge.ts#toppedUpIds): vervalt het, dan mag samenvoegen weer.
  const loggedIds = new Set(ctx.logs.map((l) => l.plannedSessionId));
  if (toppedUpIds(ctx.sessions, loggedIds, ctx.today).has(guest.id)) return 'al_bijgevuld';
  const open = isOpenHost(host, guest, ctx, loggedIds);
  if (open) return open;

  const date = host.scheduledDate;
  const hostAll = forgeSlotsFor(hostTemplate, ctx.model, date);
  const guestAll = forgeSlotsFor(guestTemplate, ctx.model, date);
  const keys = new Set<string>();
  const ids = new Set<string>();
  const pick = (slots: readonly ExercisePrescription[], from: string) => slots.filter(isCompoundSlot).flatMap((s) => {
    const key = exerciseKey(s.id, s.exerciseName).key;
    // Dezelfde oefening in beide: één keer, die van de gastheer. Hetzelfde slot-id met een andere oefening kan niet in
    // één training: dan valt die van de gast weg.
    if (keys.has(key) || ids.has(s.id)) return [];
    keys.add(key);
    ids.add(s.id);
    return [{ ...s, from }];
  });
  const kept = [...pick(hostAll, hostTemplate.id), ...pick(guestAll, guestTemplate.id)];
  if (!kept.some((s) => s.from === guestTemplate.id)) return 'geen_lifts';

  const perSet = minutesPerSet(hostTemplate, hostAll, ctx);
  const limit = mergeLimit(hostTemplate, guestTemplate, ctx, date, choice);
  const maxSets = Math.max(0, Math.floor((limit - MERGE_WARMUP_MINUTES) / perSet));
  const weekArgs = { planned: ctx.sessions.filter((s) => s.id !== guest.id), templates: ctx.templates, model: ctx.model ?? {}, date, today: ctx.today, logs: ctx.logs, plannedSessionId: host.id };
  const weekSoFar = weekSoFarFor(weekArgs);
  const targets = weekAimTargets({ model: ctx.model, logs: ctx.logs, date });
  let slots = kept;
  if (setsOf(kept) > maxSets) {
    const trimmed = trimByBudget({ slots: kept, maxSets, targets, weekSoFar, whenStuck: resolveStrengthSettings(ctx.model).forgeWhenStuck });
    if (trimmed.over > 0) return 'te_lang';
    const from = new Map(kept.map((s) => [s.id, s.from]));
    slots = trimmed.slots.map((s) => ({ ...s, from: from.get(s.id)! }));
  }

  // De 48 uur: de rij van de gastheer met de zware assen van beide, tegen de rest van de planning en je logs.
  const others = ctx.sessions.filter((s) => s.id !== guest.id) as PlannedSession[];
  const recent = ctx.logs.filter((l) => l.completedDate >= addDays(date, -3) && l.completedDate <= addDays(date, 3)) as SessionLog[];
  // Met de samengevoegde rij en met elk sjabloon apart: een losse beendag die de planning daar weigert (een test of race
  // de dag erna), weigert hij ook samengevoegd (Warden M1).
  const map = byId as Map<string, SessionTemplate>;
  if (![combinedTemplate(hostTemplate, guestTemplate), hostTemplate, guestTemplate].every((t) => respectsHeavySpacing(date, t, others, map, recent, host.id))) return 'rust_48';
  // De beenregel rond een harde loop of tocht kort erna (adviceShared.ts#leavesNextHardFresh), voor elk beensjabloon.
  const legInputs = { logs: [...ctx.logs] } as Pick<AdviceInputs, 'logs'> as AdviceInputs;
  if (![hostTemplate, guestTemplate].every((t) => leavesNextHardFresh(legInputs, map, date, { ...host, templateId: t.id }, others))) return 'rust_48';
  // De afbouw voor een race (de week ervoor, engine/raceWindow.ts) en de racedag: geen zwaardere training dan gepland.
  if (raceDatesOf(ctx.sessions, map).some((r) => date <= r && daysBetween(date, r) <= RACE_GUARD_DAYS)) return 'afbouw';

  const before = Math.round(fullMinutesOf(hostTemplate, ctx.durations) + fullMinutesOf(guestTemplate, ctx.durations));
  const after = Math.round(MERGE_WARMUP_MINUTES + setsOf(slots) * perSet);
  const week = sessionValue(slots);
  const total = Object.fromEntries(TARGET_MUSCLES.map((m) => [m, (weekSoFar[m] ?? 0) + (week[m] ?? 0)])) as Budget;
  const short = TARGET_MUSCLES.flatMap((m) => {
    const line = budgetLine(total, targets, m);
    return line.belowMin ? [{ muscle: m, sets: Math.round(line.target - line.done) }] : [];
  }).filter((s) => s.sets > 0).sort((a, b) => b.sets - a.sets);
  return { guest, host, guestTemplate, hostTemplate, slots, minutes: { before, after }, limit, short };
}

// De gastheer voor deze gast: de eerste rij in de week (op datum) waarvoor het plan lukt. Geen gastheer: undefined.
export function bestMerge(guest: PlannedSession, ctx: MergeContext, choice: MergeCap = MERGE_CAP_ADVICE): MergePlan | undefined {
  const candidates = ctx.sessions
    .filter((s) => s.id !== guest.id && mondayOfWeek(s.scheduledDate) === mondayOfWeek(guest.scheduledDate) && s.scheduledDate >= ctx.today)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
  for (const host of candidates) {
    const plan = planMerge(guest, host, ctx, choice);
    if (typeof plan !== 'string') return plan;
  }
  return undefined;
}

// Wat de gastheer bij Akkoord meekrijgt (models/training.ts#ForgeAdd): de hele lijst van de samengevoegde training,
// per slot het sjabloon waar het vandaan komt en de sets, vastgezet.
export function forgeAddFor(plan: MergePlan, proposalId: string, at: string): ForgeAdd {
  return {
    kind: 'merge',
    proposalId,
    at,
    from: [plan.guest.id],
    keepOnly: 'compound',
    add: plan.slots.map((s) => ({ slot: s.id, templateId: s.from, sets: prescribedSets(s) })),
    minutes: plan.minutes,
  };
}
