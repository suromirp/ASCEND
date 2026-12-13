// ASCEND: bijvullen (I-387, besluit docs/beslissingen/2026-12-12-bijvullen.md, ontwerp
// `docs/onderzoek/Ontwerp samenvoegen en bijvullen 2026-12-12.md` hoofdstuk 3 en 6). Een gemiste krachttraining laat
// sets liggen; een latere krachttraining van dezelfde week kan een deel terugkrijgen, alleen als het logisch kan, en
// alleen met Akkoord (engine/topUpProposal.ts). Puur: geen React, geen opslag, geen log.
//
// Het tekort per spier is het kleinste van wat de gemiste training gaf (verlies) en weekdoel min week. Terug: onder de
// kern helemaal, erboven voor een deel (instelling, advies de helft), naar beneden afgerond. De sets kiest
// muscleBudget.ts#fillByBudget; een uitkomst die elders sets weghaalt wordt nooit voorgesteld. Grenzen: hoogstens 10 per
// spier per training (fillByBudget), hoogstens zoveel procent extra sets, alles moet de tijdsgrens van Forge overleven
// (forgeShown), geen spier die de dag ervoor of erna al werk krijgt (ongeveer 48 uur), beensets niet voor een harde loop
// of tocht en niet in de afbouw voor een race. Niet bij het krachtdoel Kracht en nooit over de weekgrens.

import type { Program } from '../models/program';
import type { ForgeAdd, ForgeAddItem, PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { AppSettings } from '../storage/database';
import { addDays, daysBetween, mondayOfWeek } from '../utils/dates';
import { leavesNextHardFresh, type AdviceInputs } from './adviceShared';
import { weekSoFarFor } from './budgetShadow';
import { forgeShown } from './forgeShown';
import { forgeSlotsFor } from './forgeSlots';
import { capForTemplate, resolveTimeCap } from './forgeTimeCap';
import { weekAimTargets, type SlimWeek } from './forgeSlim';
import { FILL_SLOT_PREFIX, fillByBudget, sessionValue, TARGET_MUSCLES, VOLUME_PROFILE, type Budget } from './muscleBudget';
import { muscleVolumeOfLog } from './muscleVolume';
import { prescribedSets, setsOf } from './prescribedSets';
import { RACE_GUARD_DAYS, raceDatesOf } from './raceWindow';
import { mergedGuestIds, topUpLapsedFor, toppedUpIds } from './sessionMerge';
import { resolveEffectiveStressProfile } from './stressProfile';
import { resolveStrengthSettings, TOP_UP_ABOVE_SHARE } from './strengthSettings';
import { isGymStrengthTemplate } from './templateRoles';

const EPS = 1e-9;
// De benen voor de beenregel en de afbouw: wat een harde loop of tocht de dag erna raakt.
const LEG_MUSCLES: ReadonlySet<MuscleGroup> = new Set(['quadriceps', 'hamstrings', 'glutes', 'calves']);
// Ongeveer 48 uur: een spier die de dag ervoor of erna al minstens zoveel harde sets krijgt, krijgt niets erbij.
const NEIGHBOUR_SETS = 1;

type ShownSettings = Partial<Pick<AppSettings, 'strengthModel' | 'sessionDurationEstimates' | 'forgeCapStrength' | 'forgeCapLegs' | 'beginnerBuild' | 'beginnerLadder'>>;

export interface TopUpContext {
  sessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  logs: readonly SessionLog[];
  settings: ShownSettings;
  program: Program | null | undefined;
  today: string;
  openDraft?: string;
  // De strategie en de vorm van het blok op een dag (forgeSlim.ts#slimStrategy), zodat het weekdoel gelijk is aan dat
  // van Forge en Week per spier.
  slimOf?: (date: string) => Pick<SlimWeek, 'strategyId' | 'block'>;
}

export type TopUpRefusal = 'uit' | 'kracht' | 'geen_kracht' | 'al_samengevoegd' | 'al_bijgevuld' | 'andere_week' | 'niet_open' | 'geen_tekort' | 'geen_ruimte';

export interface TopUpPlan {
  missed: PlannedSession;
  host: PlannedSession;
  missedTemplate: SessionTemplate;
  hostTemplate: SessionTemplate;
  // Wat de ontvangende rij bij Akkoord krijgt (models/training.ts#ForgeAddItem, soort topup).
  items: ForgeAddItem[];
  // Per spier hoeveel sets erbij, grootste eerst.
  muscles: { muscle: MuscleGroup; sets: number }[];
  // Werksets van de ontvangende training voor en na.
  sets: { before: number; after: number };
  // Je tijdsgrens voor die training in minuten (forgeTimeCap.ts#capForTemplate); 0 is geen grens. Zonder grens geldt
  // alleen de grens in procent.
  limit: number;
}

const templateMap = (ctx: Pick<TopUpContext, 'templates'>) => new Map(ctx.templates.map((t) => [t.id, t]));
const isOpenRow = (s: PlannedSession) => s.status === 'planned' || s.status === 'moved';

function weekOf(ctx: TopUpContext, date: string, plannedSessionId: string): SlimWeek {
  return { plannedSessionId, planned: ctx.sessions, templates: ctx.templates, today: ctx.today, ...(ctx.slimOf?.(date) ?? {}) };
}

function shownSlots(t: SessionTemplate, row: Pick<PlannedSession, 'id' | 'scheduledDate'> & Partial<Pick<PlannedSession, 'forgeAdd'>>, ctx: TopUpContext) {
  return forgeShown({ template: t, date: row.scheduledDate, program: ctx.program, settings: ctx.settings, logs: [...ctx.logs], week: weekOf(ctx, row.scheduledDate, row.id), row }).capped.slots;
}

// Wat de gemiste training deze week zou hebben gegeven: de waarde van wat Forge die dag getoond zou hebben.
export function lossOf(missed: PlannedSession, ctx: TopUpContext): Budget {
  const t = templateMap(ctx).get(missed.templateId);
  return t ? sessionValue(shownSlots(t, missed, ctx)) : sessionValue([]);
}

// Terug per spier (besluit, regel 3 en 4): tekort = het kleinste van verlies en doel min week; onder de kern helemaal,
// erboven `share`, naar beneden afgerond. De kern is 4 (VOLUME_PROFILE.groei), of het doel als dat lager is.
export function setsBack(args: { loss: number; aim: number; week: number; share: number }): number {
  const short = Math.max(0, Math.min(args.loss, args.aim - args.week));
  if (short < EPS) return 0;
  const core = Math.min(VOLUME_PROFILE.groei.kern, args.aim);
  const below = Math.max(0, Math.min(short, core - args.week));
  const above = short - below;
  return Math.floor(below + Math.floor(above * args.share + EPS) + EPS);
}

// Wat een spier op een dag al krijgt: gedaan (logs) en gepland (open krachtrijen), zonder deze twee rijen.
function dayValue(date: string, skip: ReadonlySet<string>, ctx: TopUpContext): Budget {
  const out = sessionValue([]);
  for (const log of ctx.logs) {
    if (log.completedDate !== date || (log.plannedSessionId && skip.has(log.plannedSessionId))) continue;
    const v = muscleVolumeOfLog(log).sets;
    for (const m of MUSCLE_GROUPS) out[m] += v[m] ?? 0;
  }
  const byId = templateMap(ctx);
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId));
  const merged = mergedGuestIds(ctx.sessions, logged, ctx.today);
  const topUpLapsed = topUpLapsedFor(ctx.sessions, logged, ctx.today);
  for (const s of ctx.sessions) {
    const t = byId.get(s.templateId);
    if (s.scheduledDate !== date || skip.has(s.id) || !t || t.type !== 'strength' || !isOpenRow(s) || logged.has(s.id) || merged.has(s.id)) continue;
    // Met de rij: een samengevoegde of bijgevulde buurdag telt met wat Forge daar toont.
    const v = sessionValue(forgeSlotsFor(t, ctx.settings.strengthModel, date, { row: s, templateOf: (id) => byId.get(id), merged, topUpLapsed }));
    for (const m of MUSCLE_GROUPS) out[m] += v[m];
  }
  return out;
}

// Een ontvangende rij die kan: een andere open gymkrachtrij van dezelfde week, vandaag of later, zonder log, zonder
// lopend concept en zonder eerdere toevoeging.
function openHost(host: PlannedSession, missed: PlannedSession, ctx: TopUpContext, logged: ReadonlySet<string | undefined>): TopUpRefusal | null {
  const t = templateMap(ctx).get(host.templateId);
  if (!t || !isGymStrengthTemplate(t)) return 'geen_kracht';
  if (host.id === missed.id || mondayOfWeek(host.scheduledDate) !== mondayOfWeek(missed.scheduledDate)) return 'andere_week';
  if (!isOpenRow(host) || host.scheduledDate < ctx.today || logged.has(host.id) || host.forgeAdd !== undefined || host.mergedInto !== undefined || ctx.openDraft === host.id) return 'niet_open';
  return null;
}

// Toetsen die voor elke ontvanger gelden: aan, geen krachtdoel, een gymkrachttraining, niet samengevoegd en niet al
// bijgevuld. Of de training gemist is toetst de aanroeper (catchUpEligibility, zoals Inhalen).
export function topUpRefusal(missed: PlannedSession, ctx: TopUpContext): TopUpRefusal | null {
  const s = resolveStrengthSettings(ctx.settings.strengthModel);
  if (!s.topUpMissed) return 'uit';
  if (s.strengthAim === 'kracht') return 'kracht';
  const t = templateMap(ctx).get(missed.templateId);
  if (!t || !isGymStrengthTemplate(t)) return 'geen_kracht';
  if (missed.mergedInto !== undefined || mergedGuestIds(ctx.sessions, new Set(ctx.logs.map((l) => l.plannedSessionId)), ctx.today).has(missed.id)) return 'al_samengevoegd';
  // Alleen zolang het bijvullen geldt: vervalt het (ontvanger overgeslagen of voorbij zonder log), dan mag het opnieuw.
  if (toppedUpIds(ctx.sessions, new Set(ctx.logs.map((l) => l.plannedSessionId)), ctx.today).has(missed.id)) return 'al_bijgevuld';
  return null;
}

// Het plan voor één gemiste training en één ontvanger, of de reden waarom niet.
export function planTopUp(missed: PlannedSession, host: PlannedSession, ctx: TopUpContext, loss: Budget = lossOf(missed, ctx)): TopUpPlan | TopUpRefusal {
  const first = topUpRefusal(missed, ctx);
  if (first) return first;
  const byId = templateMap(ctx);
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId));
  const open = openHost(host, missed, ctx, logged);
  if (open) return open;
  const missedTemplate = byId.get(missed.templateId)!;
  const hostTemplate = byId.get(host.templateId)!;
  const s = resolveStrengthSettings(ctx.settings.strengthModel);
  const model = ctx.settings.strengthModel;
  const date = host.scheduledDate;

  const slots = shownSlots(hostTemplate, host, ctx);
  const others = ctx.sessions.filter((r) => r.id !== missed.id);
  const weekSoFar = weekSoFarFor({ planned: others, templates: ctx.templates, model: model ?? {}, date, today: ctx.today, logs: ctx.logs, plannedSessionId: host.id });
  const own = sessionValue(slots);
  const aim = weekAimTargets({ model, logs: ctx.logs, date, week: weekOf(ctx, date, host.id) });
  const skip = new Set([missed.id, host.id]);
  const before = dayValue(addDays(date, -1), skip, ctx);
  const after = dayValue(addDays(date, 1), skip, ctx);
  // Een tweede krachttraining op dezelfde dag telt ook: die spier krijgt dan al werk.
  const same = dayValue(date, skip, ctx);
  const share = TOP_UP_ABOVE_SHARE[s.topUpAbove];

  // De beenregel: een harde loop of tocht kort erna (adviceShared.ts#leavesNextHardFresh, met deze rij als beenzware
  // dag) en de afbouw voor een race. Faalt hij, dan krijgen de benen niets.
  const legTemplate: SessionTemplate = { ...hostTemplate, baseStressProfile: { ...resolveEffectiveStressProfile(hostTemplate), lowerBodyLoad: 'heavy' } };
  const legMap = new Map(byId);
  legMap.set(hostTemplate.id, legTemplate);
  const legInputs = { logs: [...ctx.logs] } as Pick<AdviceInputs, 'logs'> as AdviceInputs;
  const raceNear = raceDatesOf(ctx.sessions, byId as Map<string, SessionTemplate>).some((r) => date <= r && daysBetween(date, r) <= RACE_GUARD_DAYS);
  const legsOk = !raceNear && leavesNextHardFresh(legInputs, legMap, date, host, others.filter((r) => r.id !== host.id) as PlannedSession[]);

  const back = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
  for (const m of TARGET_MUSCLES) {
    if (before[m] >= NEIGHBOUR_SETS - EPS || after[m] >= NEIGHBOUR_SETS - EPS || same[m] >= NEIGHBOUR_SETS - EPS) continue;
    if (LEG_MUSCLES.has(m) && !legsOk) continue;
    const n = setsBack({ loss: loss[m] ?? 0, aim: aim[m] ?? 0, week: (weekSoFar[m] ?? 0) + own[m], share });
    if (n >= 1) back[m] = n;
  }
  if (!MUSCLE_GROUPS.some((m) => back[m] > 0)) return 'geen_tekort';
  const targets = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, back[m] > 0 ? (weekSoFar[m] ?? 0) + own[m] + back[m] : 0])) as Budget;

  const base = setsOf(slots);
  // Naar beneden: hoogstens 20 procent is nooit 21,7 (Warden).
  const extra = Math.floor((base * s.topUpExtra) / 100 + EPS);
  for (let maxSets = base + extra; maxSets > base; maxSets--) {
    const r = fillByBudget({ slots, maxSets, targets, weekSoFar });
    // Bijvullen haalt nooit elders sets weg (ontwerp hoofdstuk 3) en voegt per spier niets toe boven 10 (fillByBudget B2).
    if (r.added.length === 0) break;
    if (r.removed.length > 0) continue;
    const present = new Set(slots.map((x) => x.id));
    const items: ForgeAddItem[] = r.added.map((a) => (present.has(a.id) ? { slot: a.id, plus: a.sets } : { exerciseId: a.id.slice(FILL_SLOT_PREFIX.length), sets: a.sets }));
    if (!survives(r.slots, hostTemplate, host, items, missed, ctx)) continue;
    const perMuscle = new Map<MuscleGroup, number>();
    for (const step of r.steps) perMuscle.set(step.muscle, (perMuscle.get(step.muscle) ?? 0) + step.sets);
    const muscles = [...perMuscle].map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets - a.sets || MUSCLE_GROUPS.indexOf(a.muscle) - MUSCLE_GROUPS.indexOf(b.muscle));
    const limit = capForTemplate(hostTemplate, resolveTimeCap({ forgeCapStrength: ctx.settings.forgeCapStrength, forgeCapLegs: ctx.settings.forgeCapLegs }), undefined, date);
    return { missed, host, missedTemplate, hostTemplate, items, muscles, sets: { before: base, after: setsOf(r.slots) }, limit };
  }
  return 'geen_ruimte';
}

// Alles wat erbij komt moet blijven staan na de tijdsgrens van Forge: dezelfde berekening als Forge en Vandaag.
function survives(expected: ReturnType<typeof fillByBudget>['slots'], t: SessionTemplate, host: PlannedSession, items: ForgeAddItem[], missed: PlannedSession, ctx: TopUpContext): boolean {
  const forgeAdd: ForgeAdd = { kind: 'topup', proposalId: 'toets', at: ctx.today, from: [missed.id], add: items };
  const shown = shownSlots(t, { ...host, forgeAdd }, ctx);
  return expected.every((e) => {
    const got = shown.find((x) => x.id === e.id);
    return !!got && prescribedSets(got) >= prescribedSets(e);
  });
}

// De ontvanger voor deze gemiste training: de rij die de meeste sets terugkrijgt, bij gelijk de vroegste.
export function bestTopUp(missed: PlannedSession, ctx: TopUpContext): TopUpPlan | undefined {
  if (topUpRefusal(missed, ctx)) return undefined;
  const loss = lossOf(missed, ctx);
  if (!TARGET_MUSCLES.some((m) => loss[m] >= 1 - EPS)) return undefined;
  const candidates = ctx.sessions
    .filter((s) => s.id !== missed.id && mondayOfWeek(s.scheduledDate) === mondayOfWeek(missed.scheduledDate) && s.scheduledDate >= ctx.today)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
  let best: TopUpPlan | undefined;
  for (const host of candidates) {
    const plan = planTopUp(missed, host, ctx, loss);
    if (typeof plan === 'string') continue;
    const gain = plan.sets.after - plan.sets.before;
    if (!best || gain > best.sets.after - best.sets.before) best = plan;
  }
  return best;
}

// Wat de ontvangende rij bij Akkoord meekrijgt: de sets erbij en de nieuwe oefeningen, vastgezet.
export function topUpForgeAdd(plan: TopUpPlan, proposalId: string, at: string): ForgeAdd {
  return { kind: 'topup', proposalId, at, from: [plan.missed.id], add: plan.items };
}


// Het aanbod voor een gemiste training in Week (naast mergeOfferFor): alleen als inhalen mag (`eligible`, dezelfde toets
// als Inhalen: catchUpEligibility), de dag voorbij is en Kracht bijhouden aan staat.
export function topUpOfferFor(session: PlannedSession, eligible: boolean, strengthOn: boolean, ctx: TopUpContext): TopUpPlan | undefined {
  if (!eligible || !strengthOn || session.scheduledDate >= ctx.today) return undefined;
  return bestTopUp(session, ctx);
}
