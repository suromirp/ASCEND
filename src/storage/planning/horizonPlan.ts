// A change of the main goal or a planning setting as a proposal. `computeHorizonPlan` runs the planning in memory
// and stores nothing; horizonApply.ts writes it after "Akkoord".
// The caller must run this in the queue of the planning sync, so two runs never write at once.

import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { GoalMilestonesRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo } from '../core/database';
import { firstPlanSummary } from './firstPlanSummary';
import { fixedRacesFor } from './fixedRaces';
import { NO_PLAN_CHANGE, WHAT_STAYS, describeCounts } from '../../engine/goals/horizonChange';
import { acceptConflicts, applyResolution, conflictsForGoals, newConflicts, type GoalConflict } from '../../engine/goals/goalConflicts';
import { isPlainWalk } from '../../engine/history/sports';
import { makeId } from '../../utils/id';
import { addDays, isoWeekday, mondayOfWeek, todayISO } from '../../utils/dates';
import { painLine, type StartComplaint } from '../../engine/planning/startNow';
import { painSpotAdvice } from '../../engine/body/painProposal';
import { firstPlanLines, type FirstWeekRow } from '../../engine/planning/firstPlan';
import { plannedMinutesOf, resolveVariantDuration, withDurationScope, withFixedMinutesOf, type DurationScope } from '../../engine/planning/substitutions';
import { currentRaceLadder, hikeChangeLine } from '../../engine/today/calmStart';
import { lengthKnown } from '../../engine/planning/passedLengths';
import { capsTemplate, currentSessionCap, sessionCapLine, type CapCut } from '../../engine/planning/sessionCap';
import { withWavesConsent } from '../../engine/goals/noGoalWaves';
import { withEaseBack, withoutTooClose } from '../../engine/running/easeBack';
import { inDutch } from '../../text/language';
import { steadyPoints } from '../../engine/running/steadyRuns';
import { thresholdBlocks } from '../../engine/forge/session/thresholdBlocks';
import { namesQuietWeek, racePrepLines } from '../../engine/running/raceLeadInOffer';
import { longRunWeeks } from '../../engine/running/raceBuildUpOffer';
import { parseRaceLeadIn, type RaceLeadIn } from '../../engine/running/raceLeadIn';
import { firstHikeNote } from './firstHikeNote';
import { growsFurther, hikesAhead } from '../../engine/planning/trekRoute';
import { planReachNotes } from './planReachNotes';
import { roadPlan } from './roadPlan';
import { listedUntil } from '../../engine/planning/changeImpact';
import { otherLengthOnly, sameLengthIds } from '../../engine/planning/changeCounts';
import { lengthChanges } from '../../engine/planning/lengthChanges';
import { changedByYou } from '../../engine/planning/yourMoves';
import { goalKindOf } from '../../engine/goals/goalLabels';
import { goalsAfter, goalsAsStored } from '../../engine/goals/goalsAfter';
import { goalConsentFor } from './goalConsent';
import { sameDaysHikes } from './routeConsent';
import { sameDaysLine, weekendNotes, withSmallerWeekends } from './weekendConsent';
import { isWavePhase } from '../../engine/planning/programLayout';
import { diffFor, scopeFor, settledPreview } from './horizonDiff';
import type { HorizonChangeInput, HorizonDeps, HorizonPlan } from './horizonTypes';

export { applyHorizonPlanNow, horizonLogWorthy } from './horizonApply';
export type { HorizonApplyResult, HorizonApplyStatus, HorizonChangeInput, HorizonPlan } from './horizonTypes';

// The first full week without a row from before the proposal, because such a row makes that week different from the
// rest. Without one in these weeks it takes the first full week, and `only` makes the text say so.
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

// As Week shows them: a recovery row is the rest day.
function weekRows(after: PlannedSession[], templates: SessionTemplate[], from: string): FirstWeekRow[] {
  const until = addDays(from, 6);
  const byId = new Map(templates.map((t) => [t.id, t]));
  return after
    .filter((s) => s.status !== 'skipped' && s.scheduledDate >= from && s.scheduledDate <= until && byId.has(s.templateId))
    .map((s) => { const t = byId.get(s.templateId)!; return { weekday: isoWeekday(s.scheduledDate), name: t.name, strength: t.type === 'strength', rest: t.type === 'recovery', walk: isPlainWalk(t) }; });
}

// The longest run between the start of the preparation and the race, in minutes.
function longestBefore(prep: RaceLeadIn, sessions: PlannedSession[], templates: SessionTemplate[], program: Program | null | undefined): number {
  const long = templates.find((t) => t.id === 'tpl_long_run');
  if (!long) return 0;
  return withFixedMinutesOf(sessions, () => Math.max(0, ...sessions
    .filter((s) => s.templateId === long.id && s.status !== 'skipped' && s.scheduledDate >= prep.from && s.scheduledDate < prep.raceDate)
    .map((s) => plannedMinutesOf(s, long, program))));
}

// The hikes of a beginner grow from the start of the ladder and from the races beside it, so another goal or a new ladder
// can give them all another length while the rows stay. The list of lengths leaves these to this line after two weeks.
// Rows already in the changes go untold.
function hikeNote(input: HorizonChangeInput, before: PlannedSession[], after: PlannedSession[], templates: SessionTemplate[], programs: { was: Program | null | undefined; now: Program | null | undefined }, registers: DurationScope | undefined, today: string, inItems: ReadonlySet<string | undefined>): string | undefined {
  if (input.firstPlan || !(input.goals?.length || (input.settings && 'calmLadder' in input.settings))) return undefined;
  if (!(registers ? registers.raceLadder : currentRaceLadder())?.hikes && !currentRaceLadder()?.hikes) return undefined;
  const hike = templates.find((t) => t.id === 'tpl_mountain_hike');
  if (!hike) return undefined;
  const minutesOf = (sessions: PlannedSession[], program: Program | null | undefined) => withFixedMinutesOf(sessions, () => new Map(sessions
    .filter((s) => s.templateId === hike.id && s.status !== 'skipped' && s.scheduledDate >= today)
    .map((s) => [`${s.id} ${s.scheduledDate}`, plannedMinutesOf(s, hike, program)])));
  const was = minutesOf(before, programs.was);
  const now = withDurationScope(registers, () => minutesOf(after, programs.now));
  const changed = [...now].filter(([key, minutes]) => was.has(key) && was.get(key) !== minutes).map(([key]) => key.split(' ')[0]);
  const [a, b] = [Math.max(0, ...was.values()), Math.max(0, ...now.values())];
  return a === b && changed.every((id) => inItems.has(id)) ? undefined : hikeChangeLine(changed.length, a, b);
}

// When the limit shortens a training the proposal says so, never silently. Only for a first plan, a new limit or
// another goal, because otherwise it was said before.
async function sessionCapNote(input: HorizonChangeInput, registers: DurationScope | undefined, sessions: PlannedSession[], templates: SessionTemplate[], program: Program | null | undefined, today: string): Promise<string | undefined> {
  // Getting stronger and staying fit ask no long training, so another goal's limit is no news there.
  const asks = input.goals?.some((g) => !['stronger', 'fit'].includes(goalKindOf(g) ?? ''));
  if (!input.firstPlan && !asks && !(input.settings && 'sessionCap' in input.settings)) return undefined;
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

// Only the collisions that were not there before the change.
async function goalConflictsOf(input: HorizonChangeInput, today: string): Promise<GoalConflict[]> {
  if (!input.goals?.length) return [];
  const [stored, storedMilestones] = await Promise.all([TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll()]);
  const ladder = new Set([...storedMilestones, ...(input.firstPlan?.milestones ?? [])].map((m) => m.goalId));
  return newConflicts(conflictsForGoals(stored, ladder, today), conflictsForGoals(goalsAfter(stored, input.goals), ladder, today));
}

/**
 * Keeps both goals. The goal that had to give way remembers the date of the other one, so the notice stays away
 * while that date holds.
 */
export async function withAcceptedConflicts(input: HorizonChangeInput, conflicts: GoalConflict[]): Promise<HorizonChangeInput> {
  const all = goalsAfter(await TrainingGoalsRepo.getAll(), input.goals);
  const patched = acceptConflicts(all, conflicts);
  return { ...input, goals: goalsAfter(input.goals ?? [], patched) };
}

/** Takes the suggestion for each collision, such as a shorter taper or a lower label. */
export async function withResolvedConflicts(input: HorizonChangeInput, conflicts: GoalConflict[]): Promise<HorizonChangeInput> {
  let all = goalsAfter(await TrainingGoalsRepo.getAll(), input.goals);
  const touched = new Set<string>();
  for (const c of conflicts) {
    all = all.map((g) => (g.id === c.goalId ? applyResolution(g, c.resolution) : g));
    touched.add(c.goalId);
  }
  return { ...input, goals: goalsAfter(input.goals ?? [], all.filter((g) => touched.has(g.id))) };
}

export async function computeHorizonPlan(asked: HorizonChangeInput, deps: HorizonDeps = {}): Promise<HorizonPlan> {
  const today = todayISO();
  if (deps.prime) await deps.prime();
  const [stored, templatesNow, templates, programs] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SessionTemplatesRepo.getAll(asked.settings), ProgramsRepo.getAll()]);
  const goalsBefore = await TrainingGoalsRepo.getAll();
  const logs = await SessionLogsRepo.getAll();
  const given = withEaseBack(asked, { sessions: stored, goalsBefore, goalsAfter: goalsAsStored(goalsBefore, asked.goals), logs, templates: templatesNow, settings: { ...(await SettingsRepo.get()), ...asked.settings }, today });
  // A proposal about a goal, a direction or a wave also carries the approval for neutral waves. When the plan turns
  // out not to run in waves, that approval does not belong to it and comes off again; the outcome is the same.
  const own = deps.keepWeekends ? given : await withSmallerWeekends(given, programs[0], today);
  let input = withWavesConsent(own);
  const consent = await goalConsentFor(input, today);
  const agrees = Object.keys(consent.settings).length > 0;
  if (agrees) input = { ...input, settings: { ...input.settings, ...consent.settings } };
  let registers = await scopeFor(input);
  let done = await diffFor(input, registers);
  if (input !== own && !done.run.program?.phases.some((p) => isWavePhase(p.id))) {
    input = agrees ? { ...own, settings: { ...own.settings, ...consent.settings } } : own;
    // The hikes of a beginner read that approval too (engine/running/ladderRaces.ts).
    const without = await scopeFor(input);
    if (JSON.stringify(without?.raceLadder) !== JSON.stringify(registers?.raceLadder)) {
      registers = without;
      done = await diffFor(input, registers);
    }
  }
  const calmer = withoutTooClose(input, done.run.after, templates, logs);
  if (calmer) {
    input = calmer;
    done = await diffFor(input, registers);
  }
  // An Akkoord on waves that this change uses up goes with the change, so that undoing it gives it back.
  if (done.run.wavesSpent) input = { ...input, settings: { ...input.settings, noGoalWaves: undefined } };
  const diff = done.diff;
  const yours = changedByYou(stored, logs, today, await PlanChangeProposalsRepo.getAll());
  const hikes = hikeNote(input, stored, done.run.after, templates, { was: programs[0], now: done.run.program }, registers, today, new Set(diff.items.map((i) => i.plannedSessionId)));
  const changed = lengthChanges({ sessions: stored, templates: templatesNow, program: programs[0] }, { sessions: done.run.after, templates, program: done.run.program, scope: registers }, { today, listedUntil: listedUntil(diff.items, today), logged: new Set(logs.map((l) => l.plannedSessionId)), told: new Set(hikes ? ['tpl_mountain_hike'] : []), named: new Set(input.lengthIds) });
  const lengths = [...(input.lengths ?? []), ...changed.lines];
  const minutesIn = (rows: readonly PlannedSession[], of: readonly SessionTemplate[], program: Program | null | undefined) => (id: string) => {
    const row = rows.find((s) => s.id === id);
    const t = row && of.find((x) => x.id === row.templateId);
    return row && t && t.type !== 'recovery' && lengthKnown(row) ? plannedMinutesOf(row, t, program) : undefined;
  };
  const minutesNow = minutesIn(stored, templatesNow, programs[0]);
  const minutesAfter: typeof minutesNow = (id) => withDurationScope(registers, () => withFixedMinutesOf(done.run.after, () => minutesIn(done.run.after, templates, done.run.program)(id)));
  // With nothing else to name, the sheet still lists them (ProposalSheet.tsx), so they count too.
  const found = sameLengthIds(diff.items, minutesNow, minutesAfter);
  const unseen = found.length === diff.items.length && lengths.length === 0 ? [] : found;
  const counted = new Set([...changed.rows.map((r) => r.id), ...diff.items.map((i) => i.plannedSessionId)].filter((id) => !unseen.includes(id ?? '')));
  const loads = (input.lengthIds ?? []).filter((id) => !counted.has(id)).length;
  const proposal: PlanChangeProposal = {
    id: makeId('planchange'),
    trigger: input.trigger,
    issue: input.title,
    changes: diff.items,
    alternatives: [],
    consequences: (input.firstPlan && firstPlanSummary(diff, templates)) || describeCounts({ ...diff.counts, moved: diff.counts.moved - unseen.length }, otherLengthOnly(diff.items, changed.rows), loads),
    explanation: input.explanation,
    createdAt: new Date().toISOString(),
  };
  const conflicts = await goalConflictsOf(input, today);
  const fixedRaces = await fixedRacesFor(input, goalsAfter, stored, done.run.anchor, today);
  if (fixedRaces.goes) proposal.consequences = proposal.consequences.replace(WHAT_STAYS, fixedRaces.goes);
  const conflictNotes = conflicts.flatMap((c) => [c.message, c.suggestion]);
  // The first proposal names the week of the preview and not the shape you chose, so what it says is what Week
  // shows.
  const text = input.firstPlan?.text;
  const week = text ? textWeek(stored, today) : undefined;
  const settingsNow = await SettingsRepo.get();
  const hurts = (complaint: StartComplaint, asOf: string) => withDurationScope(registers, () => painSpotAdvice({
    asOf, injuries: [{ ...complaint, id: 'start' }], logs, plannedSessions: done.run.after, templates, program: done.run.program, respondedIds: new Set<string>(), illnessEpisodes: settingsNow.illnessEpisodes,
  })).length > 0;
  const lines = text && week ? [...firstPlanLines(text, weekRows(done.run.after, templates, week.from), week.only, input.settings?.restDayMode ?? settingsNow.restDayMode ?? 'rest'), ...painLine(text.pain, today, text.starts ?? today, hurts)] : (input.notes ?? []);
  const weekends = await weekendNotes(input, programs[0], { program: done.run.program, planned: done.run.after }, templates, registers, today);
  const next = { program: done.run.program, templates, sessions: done.run.after, scope: registers };
  const routeLines = consent.routeLines({ program: programs[0], templates: templatesNow, sessions: stored }, next);
  const road = hikesAhead(next, today);
  // Without anything to say about it, it is no part of this proposal. A later one can still ask. With the route of a trek
  // it is when a hike then grows further, because only in those steps can one go above the written plan, and the route names
  // what the hikes become.
  if (own !== given && weekends.length === 0) {
    const without = await computeHorizonPlan(given, { ...deps, keepWeekends: true });
    if (routeLines.length === 0 || !growsFurther(without.road, road)) return without;
  }
  const { leadIn } = input;
  const raceName = goalsBefore.find((g) => g.id === leadIn?.goalId)?.name ?? '';
  // Better days for a preparation you have already: what changes stands in the points.
  const was = parseRaceLeadIn((await SettingsRepo.get()).raceLeadIn);
  const spread = !!leadIn?.steady && !!was && !was.steady && JSON.stringify({ ...was, steady: leadIn.steady }) === JSON.stringify(leadIn);
  // The points say what changes, so the sentence above them counts nothing.
  if (spread && !proposal.consequences.includes(NO_PLAN_CHANGE)) proposal.consequences = WHAT_STAYS;
  const points = leadIn?.steady ? inDutch(() => steadyPoints(leadIn, raceName,
    { sessions: stored, blocks: thresholdBlocks(leadIn, stored, templatesNow, programs[0]) },
    { sessions: done.run.after, blocks: withDurationScope(registers, () => thresholdBlocks(leadIn, done.run.after, templates, done.run.program)) }, templates)) : [];
  const leadInLines = leadIn && !spread ? inDutch(() => racePrepLines(leadIn, raceName, stored, done.run.after, templates, {
    was: longestBefore(leadIn, stored, templates, programs[0]),
    now: withDurationScope(registers, () => longestBefore(leadIn, done.run.after, templates, done.run.program)),
  }, points.some((p) => p.rule === 'spread'))) : [];
  const capNote = await sessionCapNote(input, registers, done.run.after, templates, done.run.program, today);
  const roads = await roadPlan(input.goals?.find((g) => g.id === deps.roadTo), done, settledPreview, today, logs, { program: programs[0], templates: templatesNow, sessions: stored });
  const reachLines = await planReachNotes({ goals: input.goals, said: !!text?.saysTooSoon || !!input.settings?.calmStart, afterBreak: !!input.settings?.reentryWeeks }, { goals: goalsBefore, program: programs[0], templates: templatesNow, sessions: stored }, done, settledPreview, today, logs);
  const step = await firstHikeNote(input, stored, done.run.after, templates, { was: programs[0], now: done.run.program }, registers, today);
  const raceLines = consent.raceLines({ program: programs[0], templates: templatesNow, sessions: stored }, { ...next, ...(leadIn && namesQuietWeek(leadIn.raceDate, stored, done.run.after) ? { quietToldFor: leadIn.goalId } : {}) });
  const longRuns = (leadIn && !spread) || (raceLines.length > 0 && !input.goals) ? longRunWeeks({ program: programs[0], templates: templatesNow, sessions: stored }, next, goalsAsStored(goalsBefore, input.goals), today) : [];
  const walkLines = consent.walkLines(stored, done.run.after, templates);
  const sameDays = routeLines.length > 0 ? sameDaysHikes() : weekends.length > 0 ? sameDaysLine() : undefined;
  return {
    input: sameDays ? { ...input, sameDays: input.sameDays ?? sameDays } : input, proposal, notes: [...lines, ...reachLines, ...consent.trekLines, ...walkLines, ...routeLines, ...weekends.filter((line) => !lines.some((l) => l.split('. ')[0] === line.split('. ')[0])), ...(step ? [step.line] : []), ...leadInLines, ...raceLines, ...(capNote ? [capNote] : []), ...conflictNotes, ...fixedRaces.notes, ...diff.notes], lengths, lengthRows: changed.rows, counts: diff.counts, ...(unseen.length > 0 ? { unseen } : {}),
    ...(sameDays ? { weekendsAdded: own !== given, alwaysAsk: true as const } : {}),
    ...(routeLines.length > 0 ? { hikesChange: true as const } : {}),
    ...(yours.size > 0 && diff.items.length > 0 ? { besideYours: true as const } : {}),
    ...(reachLines.length > 0 || consent.trekLines.length > 0 || walkLines.length > 0 || raceLines.length > 0 || routeLines.length > 0 || weekends.length > 0 || step ? { trekNotes: true as const } : {}),
    ...(reachLines.length > 0 ? { reach: reachLines } : {}),
    ...(conflicts.length > 0 ? { conflicts } : {}),
    ...(fixedRaces.asks ? { asksRaces: fixedRaces.asks } : {}),
    ...(input.program ? { programWas: JSON.stringify(programs[0] ?? null) } : {}),
    ...(registers ? { registers } : {}),
    ...(hikes ? { hikes } : {}),
    ...(points.length > 0 ? { points } : {}),
    ...roads,
    ...(step ? { bigStep: step } : {}),
    ...(done.run.program ? { programAfter: done.run.program } : {}),
    ...(longRuns.length > 0 ? { longRuns } : {}),
    ...(road.length > 0 ? { road } : {}),
  };
}
