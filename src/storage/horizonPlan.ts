// ASCEND: een verandering van het hoofddoel of van een planningsinstelling als
// voorstel met Akkoord (Warden Logica punten 1 en 2,
// docs/beslissingen/2026-10-23-planning-nooit-stil.md).
//
// computeHorizonPlan rekent de planningsronde met de verandering in het geheugen
// uit (database.ts#previewProgramHorizon) en zet het verschil om in een voorstel
// (engine/horizonChange.ts). Er wordt niets opgeslagen.
//
// applyHorizonPlanNow doet het na Akkoord: eerst opnieuw uitrekenen (is de
// planning intussen veranderd, dan "stale" en gebeurt er niets), dan het eigen
// voorstel dat erbij hoort (een sport uitgezet), dan de instelling of het doel,
// en dan dezelfde planningsronde echt. Zo krijg je precies wat je zag. Het geeft
// de rijen zoals ze waren terug, voor ongedaan maken.
//
// Gaat er onderweg iets mis, dan zet het alles terug zoals het vlak voor
// Akkoord was (de rijen, de instellingen, de doelen, het programma) en pas dan
// zegt het "niets aangepast". Lukt ook dat terugzetten niet, dan 'partial': de
// melding laat zien wat wel veranderde, met ongedaan maken (Warden Planning
// punt 2). Een voorbeeld zet nooit iets op de module: andere duren (Ambitie)
// gaan als `registers` mee in de ronde zelf (punt 3).
//
// De aanroeper (AppDataContext) zorgt dat dit in de wachtrij van de
// planningssync loopt, zodat er nooit twee rondes tegelijk schrijven.

import { resolveTestRest } from '../engine/testRest';
import { legFactorsOf } from '../engine/legIndexLearning';
import type { EngineEvent, PlanChangeItem, PlanChangeProposal } from '../models/planChange';
import type { PlannedSession, SessionTemplate } from '../models/training';
import type { Program } from '../models/program';
import type { TrainingGoal } from '../models/goals';
import type { GoalMilestone } from '../models/goals';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { GoalEngineConfig, Weekday } from '../models/goalEngineConfig';
import {
  GoalEngineConfigRepo, GoalMilestonesRepo, MetaRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo, TrainingGoalsRepo,
  previewProgramHorizon, syncProgramHorizon, type AppSettings, type HorizonOverrides, type HorizonRun,
} from './database';
import { applyPlanChangeItems } from '../engine/proposalEngine';
import { diffHorizon, type HorizonDiff } from '../engine/horizonChange';
import { acceptConflicts, applyResolution, conflictsForGoals, newConflicts, type GoalConflict } from '../engine/goalConflicts';
import { makeId } from '../utils/id';
import { addDays, formatDateNL, isoWeekday, mondayOfWeek, todayISO, weekdayShortNL } from '../utils/dates';
import { firstPlanLines, type FirstPlanText, type FirstWeekRow } from '../engine/firstPlan';
import { activeGoalDemandKeys } from '../engine/progressionDecisions';
import { computeForecastReplan } from '../engine/adaptiveReplanner';
import { ladderMinutesOf, resolveVariantDuration, withDurationScope, type DurationScope } from '../engine/substitutions';
import { durationScopeFor } from '../engine/durationScope';
import { capsTemplate, currentSessionCap, sessionCapLine, type CapCut } from '../engine/sessionCap';
import { withWavesConsent } from '../engine/noGoalWaves';
import { raceLeadInChangeLines } from '../engine/raceLeadInOffer';
import type { RaceLeadIn } from '../engine/raceLeadIn';
import { isWavePhase } from '../engine/programLayout';

export interface HorizonChangeInput {
  // The proposal's title ("Doeldatum naar 15 januari 2027").
  title: string;
  // Why, in one plain line, for every item.
  why: string;
  explanation: string;
  trigger: EngineEvent;
  settings?: Partial<AppSettings>;
  // Goals as they would be (a changed date, an archived goal, a new goal).
  goals?: TrainingGoal[];
  // A proposal of its own that goes first (a sport switched off): applied as
  // an accepted proposal, with its lock, before the planning run.
  startItems?: PlanChangeItem[];
  // The program as it would be: a rest week trained through or put back, a
  // week repeated or the repeat taken back (engine/weekLoadChange.ts).
  program?: Program;
  // Trainings of yours (a lock) that keep their length: they get it as a fixed
  // length, so the new load of the week passes them by.
  pinMinutes?: { id: string; minutes: number }[];
  // Lines for the proposal of its own, before the ones of the planning run.
  notes?: string[];
  // De aanloop naar het wedstrijdblok (engine/raceLeadInOffer.ts): de regels van het voorstel komen uit het verschil zelf.
  leadIn?: { entry: RaceLeadIn; blockStart: string };
  // The trainings that get another length, as the change itself names them
  // (all of them, not only the next two weeks). Without it: worked out here.
  lengths?: string[];
  // The first plan of an app that was empty (engine/firstPlan.ts): next to the
  // program, goal and settings above, what belongs to it. Written with Akkoord,
  // put back if anything goes wrong. A device that already has a program never
  // gets this.
  firstPlan?: FirstPlanExtras;
  // Een richting die het aantal keer kracht verandert (engine/directionStrength.ts): het actieve krachtblok
  // volgt in het aantal per week (en de overgebleven sjablonen komen vooraan); sjablonen en split blijven van jou. Alleen bij Akkoord, met ongedaan maken.
  strengthBlock?: { sessionsPerWeek: number; keepFirst: string[] };
}

interface FirstPlanExtras {
  // The ladder of the goal (a trek).
  milestones: GoalMilestone[];
  // The strength block, or none when you train without strength.
  strategy: StrengthProgramStrategy | null;
  // The days you can train on.
  allowedDays: Weekday[];
  // The rest day the plan is laid out for, so the sync does not lay it out again.
  restDay: number;
  // Wat de zinnen van het voorstel nodig hebben (engine/firstPlan.ts#firstPlanLines). Met dit veld maakt het voorstel
  // de zinnen over de week uit het voorbeeld zelf (I-14 stap 4), in plaats van `notes` van de aanroeper.
  text?: FirstPlanText;
}

export interface HorizonPlan {
  input: HorizonChangeInput;
  proposal: PlanChangeProposal;
  notes: string[];
  // Trainingen in de komende twee weken die alleen een andere lengte krijgen.
  lengths: string[];
  counts: HorizonDiff['counts'];
  // Goals that now come too close together because of this change (engine/goalConflicts.ts),
  // also said in `notes`. "Toch allebei" is withAcceptedConflicts; ASCEND's own suggestion is
  // withResolvedConflicts. Both give a new input for computeHorizonPlan.
  conflicts?: GoalConflict[];
  // The stored program the proposal was made against, when it changes the
  // program: another one at Akkoord means the plan changed in between.
  programWas?: string;
  // De duurregisters zoals de wijziging ze zou zetten (Tijd per training, ambitie): het voorstel toont de minuten
  // hiermee, dezelfde als Week na Akkoord (Lookout I-247 punt 1).
  registers?: DurationScope;
}

// What undo puts back: the settings and goals as they were just before
// Akkoord wrote them (read again then, not at the preview: Warden Planning punt 7).
interface HorizonRestore {
  settings?: Partial<AppSettings>;
  goals: TrainingGoal[];
  newGoalIds: string[];
  // The program as it was, when the change wrote another one.
  program?: Program;
  // The program as the change left it: undo puts `program` back only while it is still this one (I-306b).
  programAfter?: Program;
  // The active strength block as it was, when the change moved it along with a new week.
  strategies?: StrengthProgramStrategy[];
}

// Some steps of the planning run only settle in a second round (the race
// block makes a Saturday a hill session, the next round makes it the first
// hiking day of Expeditieklaar). The proposal shows where the planning ends
// up, and Akkoord runs the same rounds, so you get what you saw.
const ROUNDS = 3;
async function settledPreview(overrides: HorizonOverrides) {
  let run = await previewProgramHorizon(overrides);
  for (let i = 1; i < ROUNDS; i++) {
    const next = await previewProgramHorizon({ ...overrides, sessions: run.after });
    const same = JSON.stringify(next.after) === JSON.stringify(run.after);
    run = { ...next, before: run.before };
    if (same) break;
  }
  return run;
}

// Het eerste plan met de beschikbaarheid die Akkoord schrijft (I-14 stap 4): de opstartstap beschikbaarheid
// (state/strengthAndReplan.ts#runForecastReplan) verschuift na Akkoord wat in de vervolgweken op een dag staat waarop je
// niet kunt. Het voorbeeld doet hetzelfde, met dezelfde toets en dezelfde functie, zodat het laat zien wat er komt.
async function withAvailability(run: HorizonRun, first: FirstPlanExtras, changedGoals: TrainingGoal[] | undefined, templates: SessionTemplate[]): Promise<HorizonRun> {
  const goals = goalsAfter(await TrainingGoalsRepo.getAll(), changedGoals);
  if (activeGoalDemandKeys(goals).length === 0) return run;
  const [config, logs] = await Promise.all([GoalEngineConfigRepo.get(), SessionLogsRepo.getAll()]);
  const { proposal } = computeForecastReplan({ plannedSessions: run.after, templates, availability: { ...config.availability, allowedDays: first.allowedDays }, asOf: todayISO(), logs });
  if (proposal.changes.length === 0) return run;
  const { sessions, unsupported } = applyPlanChangeItems(proposal.changes, run.after);
  return unsupported.length > 0 ? run : { ...run, after: sessions };
}

// De week waarvan het eerste voorstel zegt "per week": de eerste volle week zonder een rij van vóór het voorstel (een
// eigen rij maakt één week anders dan de rest). Is er binnen twaalf weken geen, dan de eerste volle week, en de zin
// zegt dat het die week is (`only`).
const CLEAN_WEEKS = 12;
function textWeek(before: PlannedSession[], today: string): { from: string; only: boolean } {
  const first = addDays(mondayOfWeek(today), 7);
  for (let i = 0; i < CLEAN_WEEKS; i++) {
    const from = addDays(first, i * 7);
    const until = addDays(from, 6);
    if (!before.some((s) => s.status !== 'skipped' && s.scheduledDate >= from && s.scheduledDate <= until)) return { from, only: false };
  }
  return { from: first, only: true };
}

// De rijen van die week in het voorbeeld zoals Week ze toont: een recovery-rij is de rustdag.
function weekRows(after: PlannedSession[], templates: SessionTemplate[], from: string): FirstWeekRow[] {
  const until = addDays(from, 6);
  const byId = new Map(templates.map((t) => [t.id, t]));
  return after
    .filter((s) => s.status !== 'skipped' && s.scheduledDate >= from && s.scheduledDate <= until && byId.has(s.templateId))
    .map((s) => { const t = byId.get(s.templateId)!; return { weekday: isoWeekday(s.scheduledDate), name: t.name, strength: t.type === 'strength', rest: t.type === 'recovery' }; });
}

// The plan with the fixed lengths of the trainings that keep theirs.
function withPins(sessions: PlannedSession[], pins: HorizonChangeInput['pinMinutes']): PlannedSession[] {
  if (!pins?.length) return sessions;
  const byId = new Map(pins.map((p) => [p.id, p.minutes]));
  return sessions.map((s) => (byId.has(s.id) && s.plannedMinutes === undefined ? { ...s, plannedMinutes: byId.get(s.id) } : s));
}

async function diffFor(input: HorizonChangeInput, registers?: DurationScope) {
  const [stored, logs, templates] = await Promise.all([PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll()]);
  let drafts = 0;
  // A fixed length that only keeps what a training already had is not a
  // change to show: the diff starts from the plan with it.
  const base = withPins(stored, input.pinMinutes);
  const start = input.startItems?.length
    ? applyPlanChangeItems(input.startItems, base, () => `horizon-draft-${++drafts}`, { by: 'proposal', at: 'preview' }).sessions
    : (base !== stored ? base : undefined);
  const settled = await settledPreview({ settings: input.settings, goals: input.goals, sessions: start, registers, program: input.program, milestones: input.firstPlan?.milestones });
  const run = input.firstPlan ? await withAvailability(settled, input.firstPlan, input.goals, templates) : settled;
  const diff = diffHorizon({ before: base, after: run.after, logs, templates, today: todayISO(), goalDay: run.anchor, reason: input.why, ...(run.rollEnd ? { rollEnd: run.rollEnd } : {}) });
  // The proposal's own items keep their own reason.
  const own = new Map((input.startItems ?? []).filter((i) => i.plannedSessionId).map((i) => [i.plannedSessionId!, i]));
  const items = diff.items.map((i) => (i.plannedSessionId && own.get(i.plannedSessionId)?.reason ? { ...i, reason: own.get(i.plannedSessionId)!.reason } : i));
  // Een rij die erbij komt in de startweken krijgt in het voorstel de lengte van de ladder, dezelfde als Week na Akkoord.
  const byTemplate = new Map(templates.map((t) => [t.id, t]));
  const withLadder = items.map((i) => {
    const t = i.action === 'add' && i.newSessionDraft && i.plannedMinutes === undefined ? byTemplate.get(i.newSessionDraft.templateId) : undefined;
    if (!t || !i.newSessionDraft) return i;
    const minutes = withDurationScope(registers, () => ladderMinutesOf(t, i.newSessionDraft!.scheduledDate, run.program));
    return minutes === undefined ? i : { ...i, plannedMinutes: minutes };
  });
  return { diff: { ...diff, items: withLadder }, stored, run, templates };
}

// The minutes of every open training in the next two weeks, as the screens
// show them (the planning registers, engine/substitutions.ts).
function upcomingMinutes(sessions: PlannedSession[], templates: SessionTemplate[], program: Program | null | undefined, today: string): Map<string, number> {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const until = addDays(today, 13);
  const out = new Map<string, number>();
  for (const s of sessions) {
    const t = byId.get(s.templateId);
    if (!t || s.status === 'skipped' || s.scheduledDate < today || s.scheduledDate > until || t.type === 'recovery') continue;
    out.set(s.id, s.plannedMinutes ?? resolveVariantDuration(t, 'full', s.scheduledDate, program));
  }
  return out;
}

// De tijd per training (engine/sessionCap.ts, I-247): kort de grens een training van het plan in, dan zegt het voorstel
// dat in één zin, nooit stil. Alleen bij het eerste plan, een nieuwe grens of een ander doel; daarbuiten is het al gezegd.
async function sessionCapNote(input: HorizonChangeInput, registers: DurationScope | undefined, sessions: PlannedSession[], templates: SessionTemplate[], program: Program | null | undefined, today: string): Promise<string | undefined> {
  if (!input.firstPlan && !input.goals?.length && !(input.settings && 'sessionCap' in input.settings)) return undefined;
  const cap = registers?.sessionCap ?? currentSessionCap();
  if (!(cap > 0)) return undefined;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const cuts: CapCut[] = withDurationScope({ ...(registers ?? {}), sessionCap: 0 }, () => sessions.flatMap((s) => {
    const t = byId.get(s.templateId);
    if (!t || s.status === 'skipped' || s.scheduledDate < today || s.plannedMinutes || t.type === 'recovery' || !capsTemplate(t)) return [];
    const wanted = resolveVariantDuration(t, 'full', s.scheduledDate, program);
    return wanted > cap ? [{ name: t.name, wanted }] : [];
  }));
  const goals = [...(input.goals ?? []), ...(await TrainingGoalsRepo.getAll())];
  return sessionCapLine(cap, cuts, goals.some((g) => g.status === 'active'));
}

const dayNL = (iso: string) => `${weekdayShortNL(iso).toLowerCase()} ${formatDateNL(iso)}`;

export interface HorizonDeps {
  // Sets the planning registers from what is stored (AppDataContext). Never
  // with values that are not stored: a preview passes its registers to the
  // run itself (HorizonOverrides.registers).
  prime?: () => Promise<void>;
  // The planning run after Akkoord (tests pass one that fails).
  sync?: typeof syncProgramHorizon;
}

// The duration registers as they would be with these settings, or nothing
// when the change has no settings (then the stored registers are right).
async function scopeFor(input: HorizonChangeInput): Promise<DurationScope | undefined> {
  if (!input.settings) return undefined;
  const [settings, logs, templates, programs] = await Promise.all([SettingsRepo.get(), SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll()]);
  const merged = { ...settings, ...input.settings };
  return { ...durationScopeFor(merged, logs, templates, programs[0], todayISO()), hardSameDay: !!merged.hardSameDay, longRunThenLegs: !!merged.longRunThenLegs, weekendBlock: merged.weekendBlock !== false, testRest: resolveTestRest(merged.testRest), legFactor: legFactorsOf(merged).safe };
}

// The goals as the change would leave them: the stored ones, the changed ones in their place, new ones added.
function goalsAfter(stored: TrainingGoal[], changed: TrainingGoal[] | undefined): TrainingGoal[] {
  const replaced = new Map((changed ?? []).map((g) => [g.id, g]));
  return [...stored.map((g) => replaced.get(g.id) ?? g), ...(changed ?? []).filter((g) => !stored.some((s) => s.id === g.id))];
}

// The collisions of goals this change brings (docs/beslissingen/2026-10-26-planning-met-labels.md):
// the ones after the change that were not there before. Only a change that touches goals.
async function goalConflictsOf(input: HorizonChangeInput, today: string): Promise<GoalConflict[]> {
  if (!input.goals?.length) return [];
  const [stored, storedMilestones] = await Promise.all([TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll()]);
  const ladder = new Set([...storedMilestones, ...(input.firstPlan?.milestones ?? [])].map((m) => m.goalId));
  return newConflicts(conflictsForGoals(stored, ladder, today), conflictsForGoals(goalsAfter(stored, input.goals), ladder, today));
}

// "Toch allebei": the same change, and the goal that had to give way remembers the date of the other
// one, so the notice does not come back while that date stays.
export async function withAcceptedConflicts(input: HorizonChangeInput, conflicts: GoalConflict[]): Promise<HorizonChangeInput> {
  const all = goalsAfter(await TrainingGoalsRepo.getAll(), input.goals);
  const patched = acceptConflicts(all, conflicts);
  return { ...input, goals: goalsAfter(input.goals ?? [], patched) };
}

// ASCEND's own suggestion for the collisions (a shorter taper, a label lower): the same change with it.
export async function withResolvedConflicts(input: HorizonChangeInput, conflicts: GoalConflict[]): Promise<HorizonChangeInput> {
  let all = goalsAfter(await TrainingGoalsRepo.getAll(), input.goals);
  const touched = new Set<string>();
  for (const c of conflicts) {
    all = all.map((g) => (g.id === c.goalId ? applyResolution(g, c.resolution) : g));
    touched.add(c.goalId);
  }
  return { ...input, goals: goalsAfter(input.goals ?? [], all.filter((g) => touched.has(g.id))) };
}

// Geen rij verandert, wel de lengte (een rustiger instap, engine/reentry.ts): dan zegt de kop dat, niet "Je planning
// hoeft niet te veranderen" (Lookout, 14 november).
function lengthsOnly(items: number, lengths: string[]): string | undefined {
  if (items > 0 || lengths.length === 0) return undefined;
  const n = lengths.length;
  return `${n === 1 ? '1 training krijgt' : `${n} trainingen krijgen`} een andere lengte. Wat je al deed en wat je zelf vastzette blijft staan.`;
}

export async function computeHorizonPlan(given: HorizonChangeInput, deps: HorizonDeps = {}): Promise<HorizonPlan> {
  const today = todayISO();
  if (deps.prime) await deps.prime();
  const [stored, templates, programs] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll()]);
  const minutesNow = upcomingMinutes(stored, templates, programs[0], today);
  // Een voorstel over je doelen, je richting of je golf laat het plan zonder doel vooraf zien: zijn
  // Akkoord is ook het Akkoord op neutrale golven (engine/noGoalWaves.ts). Loopt het plan daarna toch
  // niet in golven, dan hoort het Akkoord er niet bij en gaat het er weer af; de uitkomst is dezelfde.
  let input = withWavesConsent(given);
  const registers = await scopeFor(input);
  const done = await diffFor(input, registers);
  if (input !== given && !done.run.program?.phases.some((p) => isWavePhase(p.id))) input = given;
  const diff = done.diff;
  // Synchronous, so the registers of the preview are back before anything
  // else reads them.
  const minutesThen = withDurationScope(registers, () => upcomingMinutes(done.run.after, templates, done.run.program, today));
  const lengths: string[] = [];
  const names = new Map(templates.map((t) => [t.id, t.name]));
  for (const s of [...done.run.after].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))) {
    const was = minutesNow.get(s.id);
    const now = minutesThen.get(s.id);
    if (was === undefined || now === undefined || was === now || diff.items.some((i) => i.plannedSessionId === s.id)) continue;
    lengths.push(`${names.get(s.templateId) ?? 'Training'} op ${dayNL(s.scheduledDate)}: ${was} naar ${now} minuten`);
  }
  const proposal: PlanChangeProposal = {
    id: makeId('planchange'),
    trigger: input.trigger,
    issue: input.title,
    changes: diff.items,
    alternatives: [],
    consequences: lengthsOnly(diff.items.length, input.lengths ?? lengths) ?? diff.consequences,
    explanation: input.explanation,
    createdAt: new Date().toISOString(),
  };
  const conflicts = await goalConflictsOf(input, today);
  const conflictNotes = conflicts.flatMap((c) => [c.message, c.suggestion]);
  // Het eerste voorstel noemt de week van het voorbeeld, niet de vorm die de vragen kozen: wat het noemt staat daarna in Week.
  const text = input.firstPlan?.text;
  const week = text ? textWeek(stored, today) : undefined;
  const own = text && week ? firstPlanLines(text, weekRows(done.run.after, templates, week.from), week.only, (input.settings?.restDayMode ?? (await SettingsRepo.get()).restDayMode) ?? 'rest') : (input.notes ?? []);
  const leadInLines = input.leadIn ? raceLeadInChangeLines(input.leadIn, diff.items, stored, done.run.after, templates) : [];
  const capNote = await sessionCapNote(input, registers, done.run.after, templates, done.run.program, today);
  return {
    input, proposal, notes: [...own, ...leadInLines, ...(capNote ? [capNote] : []), ...conflictNotes, ...diff.notes], lengths: input.lengths ?? lengths, counts: diff.counts,
    ...(conflicts.length > 0 ? { conflicts } : {}),
    ...(input.program ? { programWas: JSON.stringify(programs[0] ?? null) } : {}),
    ...(registers ? { registers } : {}),
  };
}

export type HorizonApplyResult =
  | { status: 'stale' }
  // Something went wrong, and everything is back as it was: nothing changed.
  | { status: 'failed' }
  // Done ('applied' or 'unchanged'), or half done and putting it back failed
  // too ('partial'): then the notice with undo shows what did change.
  | { status: 'applied' | 'unchanged' | 'partial'; before: PlannedSession[]; addedIds: string[]; restore: HorizonRestore };

// What the screen hears: one of the results, or 'pending' when Akkoord is still
// running after the caller was let go (the notice follows when it is done).
// Of een toegepast voorstel in het logboek van wijzigingen komt: als er rijen veranderden, als het programma
// veranderde (een rustweek doortrainen), of als alleen lengtes veranderden (een rustiger instap, engine/reentry.ts).
export function horizonLogWorthy(plan: Pick<HorizonPlan, 'lengths'>, result: { status: string; restore: { program?: unknown } }): boolean {
  return result.status !== 'unchanged' || !!result.restore.program || plan.lengths.length > 0;
}

export type HorizonApplyStatus = HorizonApplyResult['status'] | 'pending';

const comparable = (items: PlanChangeItem[]) => JSON.stringify(items);

// Everything Akkoord may write, read just before it writes (Warden Planning
// punten 2 en 7): the plan, the settings object as stored, the goals it
// replaces, the program (its phases), the milestones and the rest day the
// run laid out.
interface Snapshot {
  sessions: PlannedSession[];
  settingsRaw: unknown;
  restore: HorizonRestore;
  programs: Program[];
  milestones: GoalMilestone[];
  appliedRestDay: unknown;
  // Only for a first plan: what was there before it wrote its extras.
  extras?: { config: GoalEngineConfig; strategies: StrengthProgramStrategy[]; strategyFlag: unknown };
}

async function takeSnapshot(input: HorizonChangeInput, sessions: PlannedSession[]): Promise<Snapshot> {
  const [settingsRaw, settings, goals, programs, milestones, appliedRestDay] = await Promise.all([
    MetaRepo.get('settings'), SettingsRepo.get(), TrainingGoalsRepo.getAll(), ProgramsRepo.getAll(), GoalMilestonesRepo.getAll(), MetaRepo.get('appliedRestDay'),
  ]);
  const storedGoals = new Map(goals.map((g) => [g.id, g]));
  const restore: HorizonRestore = {
    ...(input.settings ? { settings: Object.fromEntries(Object.keys(input.settings).map((k) => [k, settings[k as keyof AppSettings]])) as Partial<AppSettings> } : {}),
    goals: (input.goals ?? []).map((g) => storedGoals.get(g.id)).filter((g): g is TrainingGoal => !!g),
    newGoalIds: (input.goals ?? []).filter((g) => !storedGoals.has(g.id)).map((g) => g.id),
    ...(input.program && programs[0] ? { program: programs[0] } : {}),
  };
  if (input.strengthBlock) restore.strategies = (await StrengthProgramStrategiesRepo.getAll()).filter((st) => st.status === 'active' || st.status === 'ending');
  const extras = input.firstPlan || input.strengthBlock
    ? { config: await GoalEngineConfigRepo.get(), strategies: await StrengthProgramStrategiesRepo.getAll(), strategyFlag: await MetaRepo.get('strengthProgramDefaultSeeded') }
    : undefined;
  return { sessions, settingsRaw, restore, programs, milestones, appliedRestDay, ...(extras ? { extras } : {}) };
}

// Puts everything back exactly as the snapshot has it.
async function rollback(snap: Snapshot): Promise<void> {
  const now = await PlannedSessionsRepo.getAll();
  const was = new Map(snap.sessions.map((s) => [s.id, s]));
  for (const s of now) if (!was.has(s.id)) await PlannedSessionsRepo.delete(s.id);
  const nowById = new Map(now.map((s) => [s.id, s]));
  for (const s of snap.sessions) if (JSON.stringify(nowById.get(s.id)) !== JSON.stringify(s)) await PlannedSessionsRepo.put(s);
  await MetaRepo.set('settings', snap.settingsRaw);
  for (const g of snap.restore.goals) await TrainingGoalsRepo.put(g);
  for (const id of snap.restore.newGoalIds) await TrainingGoalsRepo.delete(id);
  // A program that was not there before (the first plan) goes again.
  const programsNow = await ProgramsRepo.getAll();
  for (const p of programsNow) if (!snap.programs.some((o) => o.id === p.id)) await ProgramsRepo.delete(p.id);
  for (const p of snap.programs) await ProgramsRepo.put(p);
  const milestonesNow = await GoalMilestonesRepo.getAll();
  for (const m of milestonesNow) if (!snap.milestones.some((o) => o.id === m.id)) await GoalMilestonesRepo.delete(m.id);
  for (const m of snap.milestones) await GoalMilestonesRepo.put(m);
  await MetaRepo.set('appliedRestDay', snap.appliedRestDay);
  if (snap.extras) {
    const strategiesNow = await StrengthProgramStrategiesRepo.getAll();
    for (const st of strategiesNow) if (!snap.extras.strategies.some((o) => o.id === st.id)) await StrengthProgramStrategiesRepo.delete(st.id);
    for (const st of snap.extras.strategies) await StrengthProgramStrategiesRepo.put(st);
    await GoalEngineConfigRepo.set({ availability: snap.extras.config.availability });
    await MetaRepo.set('strengthProgramDefaultSeeded', snap.extras.strategyFlag);
  }
}

async function changedSince(stored: PlannedSession[]): Promise<{ before: PlannedSession[]; addedIds: string[] }> {
  const after = await PlannedSessionsRepo.getAll();
  const afterById = new Map(after.map((s) => [s.id, s]));
  const storedIds = new Set(stored.map((s) => s.id));
  const before = stored.filter((s) => { const a = afterById.get(s.id); return !a || JSON.stringify(a) !== JSON.stringify(s); });
  const addedIds = after.filter((s) => !storedIds.has(s.id)).map((s) => s.id);
  return { before, addedIds };
}

export async function applyHorizonPlanNow(plan: HorizonPlan, deps: HorizonDeps = {}): Promise<HorizonApplyResult> {
  const { input } = plan;
  const sync = deps.sync ?? syncProgramHorizon;
  if (deps.prime) await deps.prime();
  // The plan may have changed since the proposal was shown: then not this.
  if (input.program && JSON.stringify((await ProgramsRepo.getAll())[0] ?? null) !== plan.programWas) return { status: 'stale' };
  const { diff, stored } = await diffFor(input, await scopeFor(input));
  if (comparable(diff.items) !== comparable(plan.proposal.changes)) return { status: 'stale' };

  const snap = await takeSnapshot(input, stored);
  try {
    if (input.startItems?.length) {
      const lock = { by: 'proposal' as const, proposalId: plan.proposal.id, at: new Date().toISOString() };
      const { sessions } = applyPlanChangeItems(input.startItems, stored, undefined, lock);
      const was = new Map(stored.map((s) => [s.id, s]));
      for (const s of sessions) if (!was.has(s.id) || JSON.stringify(was.get(s.id)) !== JSON.stringify(s)) await PlannedSessionsRepo.put(s);
      const kept = new Set(sessions.map((s) => s.id));
      for (const s of stored) if (!kept.has(s.id)) await PlannedSessionsRepo.delete(s.id);
    }
    if (input.pinMinutes?.length) {
      const was = new Map(stored.map((s) => [s.id, s]));
      for (const s of withPins(await PlannedSessionsRepo.getAll(), input.pinMinutes)) {
        if (JSON.stringify(was.get(s.id)) !== JSON.stringify(s)) await PlannedSessionsRepo.put(s);
      }
    }
    if (input.program) await ProgramsRepo.put(input.program);
    if (input.settings) await SettingsRepo.set(input.settings);
    const first = input.firstPlan;
    if (first) {
      for (const m of first.milestones) await GoalMilestonesRepo.put(m);
      const config = await GoalEngineConfigRepo.get();
      await GoalEngineConfigRepo.set({ availability: { ...config.availability, allowedDays: first.allowedDays } });
      // The flag keeps the old default strength block from turning up on the
      // next start. The block itself is written below, after the goals.
      await MetaRepo.set('strengthProgramDefaultSeeded', true);
      await MetaRepo.set('appliedRestDay', first.restDay);
    }
    for (const g of input.goals ?? []) await TrainingGoalsRepo.put(g);
    // The strength block starts now, after the goal and the availability it was
    // made for: its own time is the latest, so the review of the block does not
    // see a goal or availability "changed since the block began" and advise
    // straight away.
    if (first?.strategy) {
      const at = new Date().toISOString();
      await StrengthProgramStrategiesRepo.put({ ...first.strategy, createdAt: at, updatedAt: at });
    }
    if (input.strengthBlock) {
      const at = new Date().toISOString();
      for (const st of await StrengthProgramStrategiesRepo.getAll()) {
        if (st.status !== 'active' && st.status !== 'ending') continue;
        const first = input.strengthBlock.keepFirst.filter((id) => st.sessionTemplateIds.includes(id));
        await StrengthProgramStrategiesRepo.put({
          ...st, sessionsPerWeek: input.strengthBlock.sessionsPerWeek, updatedAt: at,
          sessionTemplateIds: [...first, ...st.sessionTemplateIds.filter((id) => !first.includes(id))],
        });
      }
    }
    // The registers follow the stored settings again, now with the change.
    if (deps.prime) await deps.prime();
    // A direction changes the program itself (Program.direction, the waves), also when no row moves. So does a
    // setting that only changes lengths through the phases (the beginnersstart, engine/beginnerStart.ts): the
    // preview saw the new phases, so the run lays them out now and not at the next opening (Q, 15 november).
    if (diff.items.length > 0 || plan.lengths.length > 0 || input.startItems?.length || input.program || input.trigger === 'direction_changed' || input.trigger === 'wave_review') {
      for (let i = 0; i < ROUNDS; i++) {
        const r = await sync({ releaseAnchors: true });
        if (r.added + r.swapped + r.removed === 0) break;
      }
    }
  } catch (err) {
    console.error('Voorstel toepassen mislukt, alles gaat terug:', err);
    try {
      await rollback(snap);
      if (deps.prime) await deps.prime();
      return { status: 'failed' };
    } catch (rollbackErr) {
      // Putting it back failed too: say what did change, with undo.
      console.error('Terugzetten mislukt:', rollbackErr);
      const changed = await changedSince(stored).catch(() => ({ before: stored, addedIds: [] as string[] }));
      return { status: 'partial', ...changed, restore: snap.restore };
    }
  }

  const { before, addedIds } = await changedSince(stored);
  // Veranderde de planningsronde het programma zelf (de fasen, bijvoorbeeld golven na een Akkoord), dan gaat het met
  // Ongedaan maken ook terug, niet alleen bij een voorstel dat een programma meegeeft (Lookout ronde 10).
  const programNow = (await ProgramsRepo.getAll())[0];
  const programWas = snap.programs[0];
  const base = !snap.restore.program && programWas && programNow && JSON.stringify(programNow) !== JSON.stringify(programWas)
    ? { ...snap.restore, program: programWas }
    : snap.restore;
  const restore = base.program && programNow ? { ...base, programAfter: programNow } : base;
  return { status: before.length + addedIds.length > 0 ? 'applied' : 'unchanged', before, addedIds, restore };
}

