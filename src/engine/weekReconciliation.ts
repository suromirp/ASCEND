// ASCEND — Week composition reconciliation (Weekly Prescription Builder
// architecture pass, Fase 3).
//
// Extracted from engine/strengthScheduling.ts#reconcileWeek/buildPlan —
// that module was already, structurally, exactly the pattern a Weekly
// Prescription Builder needs downstream: compare a week's current session-
// template composition against a target composition, emit 'add'/'remove'
// PlanChangeItems for the delta, and place the adds via
// engine/candidatePlacement.ts#searchWeeklyPlacement (Groep C's beam
// search, scored not first-fit). It was hardcoded to strength only — this
// file generalizes it behind a ReconciliationTarget so any "family" of
// session templates (strength via StrengthProgramStrategy, or a Weekly
// Prescription Line's own candidateTemplateIds) can reuse the identical
// mechanics. engine/strengthScheduling.ts now only builds a
// ReconciliationTarget from StrengthProgramStrategy and delegates here —
// behavior-preserving by construction (strengthScheduling.test.ts runs
// unmodified and must keep passing).

import type { PlannedSession, SessionTemplate, SessionLog, SessionType } from '../models/training';
import type { Program } from '../models/program';
import type { TrainingAvailability, TrainingStrategyProfile } from '../models/goalEngineConfig';
import type { PlanChangeAlternative, PlanChangeItem } from '../models/planChange';
import type { GoalOverview } from './goalOverview';
import { isDateAvailable } from './adaptiveReplanner';
import { isPlanLeaveDay } from './leave';
import { dayHasRoomFor, respectsHeavySpacing } from './scheduler';
import { hasRole, isTestOrRace } from './templateRoles';
import { resolveSessionContributions, type GoalDemand } from './sessionContribution';
import { computeDemand } from './demand';
import { orderRotation, type DatedPlacement } from './rotationOrder';
import { addDays, weekDates } from '../utils/dates';
import { makeId } from '../utils/id';
import { searchWeeklyPlacement, keyForPlacementRequest, weekCandidatesToAlternatives, type PlacementRequest, type WeeklyPlacementResult } from './candidatePlacement';

function isGoalUnderPressure(overviews: GoalOverview[]): boolean {
  return overviews.some(
    (o) => o.feasibility.status === 'challenging' || o.feasibility.status === 'unlikely' || o.focus.reasons.some((r) => r.component === 'phase'),
  );
}

interface SwapCandidate {
  session: PlannedSession;
  reason: string;
}

// Ranks the week's non-protected, off-target sessions by goal relevance
// (lowest first) and returns the first one both under the urgency-scaled
// threshold and usable on its own date for the template being placed there
// instead — evaluated with the CANDIDATE'S OWN session excluded from that
// check each time, since a candidate can itself be leg-heavy and must
// never be treated as conflicting with its own removal.
//
// What may veto a swap day is the same HARD gate the rest of this file uses:
// dayHasRoomFor (real availability and time budget) and respectsHeavySpacing
// (the 48 hours between heavy days for the same muscles, logged ones too).
// Softer load overlap stays candidatePlacement.ts's own scoring. Without the
// spacing gate the swap put Benen B on Saturday the day before the long run
// (I-354, testrapport planning bij blokwissel, 10 december).
//
// Never a swap candidate: a test or race (only ever moved via its own
// proposal), and a long run or hike, on any day of the week: the ruil gives up another training or says honestly
// that there is no day (I-360, docs/beslissingen/2026-12-13-ruil-haalt-lange-duurloop-niet-weg.md).
function pickSwapCandidate(
  weekSessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  targetTemplateIds: string[],
  protectedSessionIds: Set<string>,
  protectedTypes: Set<SessionType>,
  urgentThresholdPct: number,
  calmThresholdPct: number,
  goalOverviews: GoalOverview[],
  newTemplate: SessionTemplate,
  program: Program | null | undefined,
  dailyTimeBudget: TrainingAvailability['dailyTimeBudget'] | undefined,
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'] | undefined,
  keepInPlace?: ReconciliationTarget['keepInPlace'],
  // Today counts, a day before it does not: a session of a day that has
  // passed is never given up for a new one on that same day.
  asOf?: string,
  sessionLogs: SessionLog[] = [],
  // De trainingen vlak buiten deze week voor de 48 uur over de weekgrens (I-355).
  neighbours: PlannedSession[] = [],
  leaveShut: (date: string) => boolean = () => false,
): SwapCandidate | null {
  const candidates = weekSessions.filter((s) => {
    if (s.status === 'skipped' || protectedSessionIds.has(s.id) || targetTemplateIds.includes(s.templateId)) return false;
    if (asOf && s.scheduledDate < asOf) return false;
    // Een vrije dag blijft dicht: ook de terugval ruilt er niets naartoe (I-463).
    if (leaveShut(s.scheduledDate)) return false;
    const template = templateById.get(s.templateId);
    if (!template || isTestOrRace(template)) return false;
    if (hasRole(template, 'long')) return false;
    return !protectedTypes.has(template.type) && !keepInPlace?.(s, template);
  });
  if (candidates.length === 0) return null;

  const goalDemands: GoalDemand[] = goalOverviews.map((o) => ({ goalId: o.goal.id, demands: computeDemand(o.goal.requirements) }));
  const focusById = new Map(goalOverviews.map((o) => [o.goal.id, o.focus]));
  const contributions = resolveSessionContributions(candidates, [...templateById.values()], goalDemands);

  const ranked = candidates
    .map((session) => {
      const goalIds = contributions.filter((c) => c.plannedSessionId === session.id).map((c) => c.goalId);
      const relevancePct = goalIds.reduce((sum, goalId) => sum + (focusById.get(goalId)?.normalizedPct ?? 0), 0);
      return { session, relevancePct };
    })
    .sort((a, b) => a.relevancePct - b.relevancePct || a.session.scheduledDate.localeCompare(b.session.scheduledDate));

  const threshold = isGoalUnderPressure(goalOverviews) ? urgentThresholdPct : calmThresholdPct;

  for (const candidate of ranked) {
    if (candidate.relevancePct > threshold) break; // ranked ascending — nothing after this qualifies either
    const otherSessions = weekSessions.filter((s) => s.id !== candidate.session.id);
    if (!dayHasRoomFor(candidate.session.scheduledDate, newTemplate, otherSessions, templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf)) continue;
    if (!respectsHeavySpacing(candidate.session.scheduledDate, newTemplate, [...otherSessions, ...neighbours], templateById, sessionLogs)) continue;

    const template = templateById.get(candidate.session.templateId);
    const name = template?.name ?? candidate.session.templateId;
    const reason = candidate.relevancePct === 0
      ? `${name} draagt momenteel niet aantoonbaar bij aan een actief doel, deze dag is vrijgemaakt.`
      : `${name} draagt het minst bij aan je actieve doelen van de sessies deze week (${Math.round(candidate.relevancePct)}% Goal Focus), vrijgemaakt omdat een doel op dit moment onder druk staat of dichtbij is.`;
    return { session: candidate.session, reason };
  }

  return null;
}

// What one caller (strengthScheduling.ts, or the Weekly Prescription
// Builder) considers "this week's desired composition" — every strategy-
// specific/goal-specific concern lives here, never inside
// reconcileWeekComposition itself.
export interface ReconciliationTarget {
  // Which of this week's existing sessions belong to the "family" being
  // reconciled at all. strengthScheduling.ts passes
  // (s,t) => t.type === 'strength'; the Weekly Prescription Builder passes
  // (s,t) => candidateTemplateIds.includes(t.id) per line.
  isInFamily: (session: PlannedSession, template: SessionTemplate) => boolean;
  targetTemplateIds: string[]; // desired composition this week, priority order
  removeReason: (template: SessionTemplate) => string;
  addReason: (template: SessionTemplate) => string; // compromised-prefix, if any, is prepended by the caller of reconcileWeekComposition
  protectedTypes: Set<SessionType>; // never a swap candidate, regardless of relevance
  urgentSwapThresholdPct: number;
  calmSwapThresholdPct: number;
  source: string; // PlanChangeItem.generatedBy value
  // STRENGTH BLOCK REFLOW — opt-in (strengthScheduling.ts only; the Weekly
  // Prescription Builder's lines are per-goal-capability, not one
  // interchangeable block, so it leaves this unset). When there's a genuine
  // change (missingTemplateIds non-empty) AND this is true, every already-
  // on-target, still-movable (not logged/protected) family session is
  // pulled OUT of fixed context alongside the missing ones and the WHOLE
  // family batch is re-placed jointly via searchWeeklyPlacement — instead
  // of only ever searching for a home for the newly-added template while
  // the rest of the block sits pinned. Confirmed via direct reproduction
  // (production report, Sept 2026): with only the new template in toPlace,
  // it can be hard-forced onto the one remaining free day even when that
  // day sits adjacent to another on-target heavy session, while a joint
  // reflow of the same 4-template block found a materially lower-cost
  // arrangement (totalCost 0.6 vs 1.0) that avoided any 1-day heavy-heavy
  // adjacency entirely — the optimizer was never wrong, it just never got
  // to see the sessions it would have needed to move. Falls back to the
  // existing missing-only behavior if the joint batch itself can't be
  // placed (unplaceable/search-limited) — reflow is strictly an
  // improvement attempt on WHERE the block's sessions land, never a risk
  // of ending up worse than the non-reflow result, and it never changes
  // WHAT the block's composition is.
  reflowOnChange?: boolean;
  // Interchangeable sessions of the family (Bovenlichaam A / Bovenlichaam B) keep their
  // own order within a week: A before B (engine/rotationOrder.ts). Opt-in,
  // strength only.
  keepRotationOrder?: boolean;
  // De weekdag die een sjabloon liever krijgt (0 is maandag; het Krachtblok uit de wizard, I-393). Alleen een gelijke
  // stand in de plaatsing beslist hierop (candidatePlacement.ts#PlacementRequest.preferredWeekday).
  preferredWeekdayOf?: (templateId: string) => number | undefined;
  // Sessions that are never removed for being off-target, even when the
  // target doesn't list them (the weekly prescription leaves the user's own
  // weekly pattern alone; it only adds to it).
  keepInPlace?: (session: PlannedSession, template: SessionTemplate) => boolean;
}

export interface WeekReconciliation {
  items: PlanChangeItem[];
  // True only when hard capacity (availability + dayHasRoomFor, including
  // the swap-a-low-relevance-session last resort) genuinely proves there
  // was no valid day left this week. Training-load overlap (lowerBodyLoad
  // included) is a soft cost handled entirely inside searchWeeklyPlacement
  // — it can make a placement 'compromised', but it can never by itself be
  // the reason noFreeDay is true.
  noFreeDay: boolean;
  // The overlevende, niet-gekozen complete weekkandidaten uit de batch
  // searchWeeklyPlacement-aanroep, direct herbruikbaar als
  // PlanChangeProposal.alternatives. Empty when the batch wasn't used
  // (unplaceable/search-limited fell back to the per-template loop) or no
  // alternatives survived.
  alternatives: PlanChangeAlternative[];
}

// The actual per-week reconciliation. `protectedSessionIds` is how a
// committed-range caller keeps this from ever proposing to remove a
// session that's already been logged.
// Het verzoek met de voorkeursdag van het doel erbij, als die er is.
function withPreference(target: ReconciliationTarget, request: PlacementRequest): PlacementRequest {
  const want = target.preferredWeekdayOf?.(request.template.id);
  return want === undefined ? request : { ...request, preferredWeekday: want };
}

// "Upper A (3)" en "Upper A" zijn dezelfde training in een andere versie van het blok.
function baseName(name: string | undefined): string {
  return (name ?? '').replace(/\s*\(\d+\)\s*$/, '').trim().toLowerCase();
}

export function reconcileWeekComposition(
  weekStart: string,
  target: ReconciliationTarget,
  plannedSessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  availability: TrainingAvailability,
  protectedSessionIds: Set<string>,
  goalOverviews: GoalOverview[],
  sessionLogs: SessionLog[],
  program: Program | null | undefined,
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'] | undefined,
  // Committed-range callers pass today: no placement ever lands on a day
  // that has already passed.
  asOf?: string,
): WeekReconciliation {
  // Een vrije dag, vakantie of tochtdag blijft dicht voor het krachtblok (I-463). De weekprescriptie heeft zijn eigen
  // toets (storage/weeklyPrescriptionStep.ts, dayRules) en houdt zijn gedrag.
  const leaveShut = (date: string) => !!target.reflowOnChange && isPlanLeaveDay(date);
  const items: PlanChangeItem[] = [];
  let noFreeDay = false;
  let alternatives: PlanChangeAlternative[] = [];

  // A mutable per-week working snapshot so an item this same batch just
  // added/removed is immediately visible to the next placement's
  // occupancy/conflict checks.
  let weekSessions = plannedSessions.filter((s) => s.weekStartDate === weekStart);
  // De zondag en maandag naast deze week tellen mee voor de 48 uur (I-355): Benen A op maandag hoort niet direct
  // op de lange duurloop van zondag te volgen. Alleen wat vlak om de grens ligt, en nooit wat overgeslagen is.
  const neighbours = plannedSessions.filter((s) => s.weekStartDate !== weekStart && s.status !== 'skipped' && s.scheduledDate >= addDays(weekStart, -4) && s.scheduledDate < addDays(weekStart, 11)
    // Een voorbije training zonder log is niet gebeurd en weegt niet mee.
    && !(asOf && s.scheduledDate < asOf && !sessionLogs.some((l) => l.plannedSessionId === s.id)));

  // Shared by the batch searchWeeklyPlacement call below AND the
  // per-template fallback loop — ONE hard-availability definition, reused
  // rather than reimplemented per call site. Closes over `weekSessions`
  // (the mutable let above) by reference, so it always sees the latest
  // working snapshot at call time, not a stale copy from when the factory
  // ran.
  const hardValidDatesProviderFor = (keyToTemplate: Map<string, SessionTemplate>) =>
    (template: SessionTemplate, tentativePlacements: { sessionOrDraft: string; date: string }[]) => {
      const tentativeAsSessions: PlannedSession[] = tentativePlacements.map((p, i) => ({
        id: p.sessionOrDraft,
        templateId: keyToTemplate.get(p.sessionOrDraft)?.id ?? p.sessionOrDraft,
        scheduledDate: p.date,
        weekStartDate: weekStart,
        status: 'planned' as const,
        order: 1000 + i,
      }));
      return weekDates(weekStart).filter(
        (date) =>
          (!asOf || date >= asOf) &&
          isDateAvailable(date, availability) &&
          !leaveShut(date) &&
          dayHasRoomFor(date, template, [...weekSessions, ...tentativeAsSessions], templateById, program, availability.dailyTimeBudget, sameDayPairingPreference, asOf) &&
          respectsHeavySpacing(date, template, [...weekSessions, ...tentativeAsSessions, ...neighbours], templateById, sessionLogs),
      );
    };

  // Turns one complete joint placement of family sessions (existing ones
  // keyed by their id, new ones by a draft key) into items: an existing
  // session that keeps its date is left untouched, one that moves becomes
  // remove + add, a new one becomes add.
  const emitJointPlacement = (
    placements: DatedPlacement[],
    keyToTemplate: Map<string, SessionTemplate>,
    sessionById: Map<string, PlannedSession>,
    fixedSessions: PlannedSession[],
    compromisedPrefix: string,
    baseLength: number,
    movedWhy: string,
  ): PlannedSession[] => {
    const placedById = placements.map((p, i) => ({ placement: p, id: makeId('planned'), index: i }));
    const finalWeekSessions: PlannedSession[] = [...fixedSessions];

    for (const { placement, id, index } of placedById) {
      const template = keyToTemplate.get(placement.sessionOrDraft);
      if (!template) continue;
      const existing = sessionById.get(placement.sessionOrDraft);

      if (existing && existing.scheduledDate === placement.date) {
        // Chosen exactly where it already was — leave it untouched, no
        // items emitted, so an unchanged block still stays idempotent.
        finalWeekSessions.push(existing);
        continue;
      }

      const existingOnDate = finalWeekSessions.filter((s) => s.status !== 'skipped' && s.scheduledDate === placement.date).map((s) => s.id);
      const siblingNewIds = placedById.filter((o) => o.placement.date === placement.date && o.id !== id).map((o) => o.id);
      const coPlacedWithSessionIds = [...existingOnDate, ...siblingNewIds];

      if (existing) {
        // A real move, not remove + add: remove would leave the old one
        // behind in the week as "overgeslagen" (production feedback: Bovenlichaam B
        // showed a red cross on Friday while it had only moved to Sunday).
        items.push({
          plannedSessionId: existing.id,
          action: 'move',
          fromDate: existing.scheduledDate,
          toDate: placement.date,
          reason: `${compromisedPrefix}Krachtblok-herverdeling: ${template.name} ${movedWhy}`,
          generatedBy: [target.source],
          coPlacedWithSessionIds: coPlacedWithSessionIds.length > 0 ? coPlacedWithSessionIds : undefined,
        });
        // The system's own move: it stays the system's (engine/proposalEngine.ts#movedStatus).
        finalWeekSessions.push({ ...existing, scheduledDate: placement.date, status: existing.lock || existing.status === 'moved' ? 'moved' : 'planned', movedFromDate: existing.movedFromDate ?? existing.scheduledDate });
        continue;
      } else {
        items.push({
          action: 'add',
          newSessionDraft: { templateId: template.id, scheduledDate: placement.date, weekStartDate: weekStart },
          reason: `${compromisedPrefix}${addReasonOf(template)}`,
          generatedBy: [target.source],
          coPlacedWithSessionIds: coPlacedWithSessionIds.length > 0 ? coPlacedWithSessionIds : undefined,
        });
      }
      finalWeekSessions.push({ id, templateId: template.id, scheduledDate: placement.date, weekStartDate: weekStart, status: 'planned', order: baseLength + index });
    }

    return finalWeekSessions;
  };

  const familySessions = weekSessions.filter((s) => {
    if (s.status === 'skipped') return false;
    const template = templateById.get(s.templateId);
    return !!template && target.isInFamily(s, template);
  });
  const onTarget = familySessions.filter((s) => target.targetTemplateIds.includes(s.templateId));
  const offTarget = familySessions.filter((s) => {
    if (target.targetTemplateIds.includes(s.templateId) || protectedSessionIds.has(s.id)) return false;
    const template = templateById.get(s.templateId);
    return !(template && target.keepInPlace?.(s, template));
  });

  // Wat het voorstel erbij zegt (I-357, I-358): een eerdere training van deze soort die deze week is overgeslagen, en
  // een training buiten het blok die blijft staan en dus meetelt. Alleen tekst, de plaatsing verandert niet.
  // Alleen wat jij zelf overgeslagen hebt (of de app na je antwoord): een rij die een vakantie of periode schrapte
  // (`leave`) of een Minder-keuze (`amount`) draagt zijn merk en heet niet overgeslagen.
  const skippedNames = new Set(weekSessions.filter((s) => s.status === 'skipped' && !s.leave && !s.amount).map((s) => s.templateId));
  const keptOutside = [...new Set(familySessions
    .filter((s) => !target.targetTemplateIds.includes(s.templateId) && protectedSessionIds.has(s.id))
    .map((s) => templateById.get(s.templateId)?.name)
    .filter((n): n is string => !!n))];
  const addReasonOf = (template: SessionTemplate) => [
    target.addReason(template),
    skippedNames.has(template.id) ? `De eerdere ${template.name} van deze week is overgeslagen; deze komt erbij.` : '',
    keptOutside.length > 0 ? `${[keptOutside.slice(0, -1).join(', '), keptOutside[keptOutside.length - 1]].filter(Boolean).join(' en ')} ${keptOutside.length === 1 ? 'blijft' : 'blijven'} deze week staan, buiten het blok, en telt mee.` : '',
  ].filter(Boolean).join(' ');

  for (const session of offTarget) {
    const template = templateById.get(session.templateId);
    items.push({
      plannedSessionId: session.id,
      action: 'remove',
      fromDate: session.scheduledDate,
      toDate: session.scheduledDate,
      reason: template ? target.removeReason(template) : `${session.templateId} hoort niet meer bij de gewenste samenstelling.`,
      generatedBy: [target.source],
    });
    weekSessions = weekSessions.map((s) => (s.id === session.id ? { ...s, status: 'skipped' as const } : s));
  }

  // A protected (already-logged) session still counts as "present" for
  // this template — never propose a duplicate placement on top of what
  // already happened.
  const presentTemplateIds = new Set(onTarget.map((s) => s.templateId));
  // Een training buiten het blok die je deze week al deed (zelfde naam, andere versie van het sjabloon) telt als
  // die van het blok: het blok zet er geen tweede bij (I-463). Alleen wat echt gelogd is.
  const coveredByLogged = new Set<string>();
  for (const s of familySessions) {
    if (!target.reflowOnChange || target.targetTemplateIds.includes(s.templateId) || !protectedSessionIds.has(s.id) || !sessionLogs.some((l) => l.plannedSessionId === s.id)) continue;
    const name = baseName(templateById.get(s.templateId)?.name);
    const id = name ? target.targetTemplateIds.find((t) => !presentTemplateIds.has(t) && !coveredByLogged.has(t) && baseName(templateById.get(t)?.name) === name) : undefined;
    if (id) coveredByLogged.add(id);
  }
  const missingTemplateIds = target.targetTemplateIds.filter((id) => !presentTemplateIds.has(id) && !coveredByLogged.has(id));

  // All missing templates are first optimized TOGETHER via
  // searchWeeklyPlacement (Groep C) — this is where the real win is:
  // multiple sessions scored jointly against a complete week candidate
  // instead of placed one at a time, greedily. Only when the FULL batch
  // can't be placed in one go (unplaceable/search-limited) does this fall
  // back to the original per-template loop below (including the swap
  // fallback), so each template still gets an individual chance instead of
  // the whole batch silently giving up.
  const missingTemplates = missingTemplateIds
    .map((id) => templateById.get(id))
    .filter((t): t is SessionTemplate => !!t);

  let templatesForIndividualPass = missingTemplates;

  if (missingTemplates.length > 0) {
    // Both candidates below are computed against this same, untouched
    // snapshot — neither may mutate `weekSessions` until AFTER the cost
    // comparison decides a winner, so computing the reflow candidate can
    // never bias or corrupt the missing-only candidate's own view of the
    // week, or vice versa.
    const baseWeekSessions = weekSessions;

    // ---- Candidate "missing-only": today's existing behavior — only the
    // newly-required templates move, every already-on-target family
    // session stays fixed exactly where it is. ----
    const missingOnlyToPlace: PlacementRequest[] = missingTemplates.map((template) => withPreference(target, { template, source: 'strength-missing' }));
    const missingOnlyKeyToTemplate = new Map(missingOnlyToPlace.map((req, i) => [keyForPlacementRequest(req, i), req.template]));
    const missingOnlyHardValidDates = (template: SessionTemplate, tentativePlacements: { sessionOrDraft: string; date: string }[]) => {
      const tentativeAsSessions: PlannedSession[] = tentativePlacements.map((p, i) => ({
        id: p.sessionOrDraft,
        templateId: missingOnlyKeyToTemplate.get(p.sessionOrDraft)?.id ?? p.sessionOrDraft,
        scheduledDate: p.date,
        weekStartDate: weekStart,
        status: 'planned' as const,
        order: 1000 + i,
      }));
      return weekDates(weekStart).filter(
        (date) =>
          (!asOf || date >= asOf) &&
          isDateAvailable(date, availability) &&
          !leaveShut(date) &&
          dayHasRoomFor(date, template, [...baseWeekSessions, ...tentativeAsSessions], templateById, program, availability.dailyTimeBudget, sameDayPairingPreference, asOf) &&
          respectsHeavySpacing(date, template, [...baseWeekSessions, ...tentativeAsSessions, ...neighbours], templateById, sessionLogs),
      );
    };
    const missingOnlyResult = searchWeeklyPlacement(missingOnlyToPlace, baseWeekSessions, missingOnlyHardValidDates, templateById, sessionLogs, new Map());

    // ---- Candidate "reflow" (opt-in, ReconciliationTarget.reflowOnChange):
    // every already-on-target, still-movable family session is pulled OUT
    // of fixed context and re-batched alongside the missing ones, so
    // searchWeeklyPlacement can discover a genuinely better arrangement of
    // the WHOLE block instead of only ever finding a home for what's new
    // while everything else stays pinned. See ReconciliationTarget's own
    // doc comment for the production reproduction that motivated this. ----
    let reflowResult: WeeklyPlacementResult | null = null;
    let reflowKeyToTemplate: Map<string, SessionTemplate> | null = null;
    let reflowSessionById: Map<string, PlannedSession> | null = null;
    let reflowFixedSessions: PlannedSession[] | null = null;

    if (target.reflowOnChange) {
      const reflowableExisting = onTarget.filter((s) => !protectedSessionIds.has(s.id));
      reflowFixedSessions = baseWeekSessions.filter((s) => !reflowableExisting.some((r) => r.id === s.id));
      reflowSessionById = new Map(reflowableExisting.map((s) => [s.id, s]));

      const existingRequests: PlacementRequest[] = reflowableExisting
        .map((s): PlacementRequest | null => {
          const template = templateById.get(s.templateId);
          return template ? withPreference(target, { template, source: 'strength-missing', sessionId: s.id }) : null;
        })
        .filter((r): r is PlacementRequest => !!r);
      const toPlace: PlacementRequest[] = [...existingRequests, ...missingOnlyToPlace];
      reflowKeyToTemplate = new Map(toPlace.map((req, i) => [keyForPlacementRequest(req, i), req.template]));
      const fixedForReflow = reflowFixedSessions;

      const hardValidDatesForReflow = (template: SessionTemplate, tentativePlacements: { sessionOrDraft: string; date: string }[]) => {
        const tentativeAsSessions: PlannedSession[] = tentativePlacements.map((p, i) => ({
          id: p.sessionOrDraft,
          templateId: reflowKeyToTemplate!.get(p.sessionOrDraft)?.id ?? p.sessionOrDraft,
          scheduledDate: p.date,
          weekStartDate: weekStart,
          status: 'planned' as const,
          order: 1000 + i,
        }));
        return weekDates(weekStart).filter(
          (date) =>
            (!asOf || date >= asOf) &&
            isDateAvailable(date, availability) &&
            !leaveShut(date) &&
            dayHasRoomFor(date, template, [...fixedForReflow, ...tentativeAsSessions], templateById, program, availability.dailyTimeBudget, sameDayPairingPreference, asOf) &&
            respectsHeavySpacing(date, template, [...fixedForReflow, ...tentativeAsSessions, ...neighbours], templateById, sessionLogs),
        );
      };
      reflowResult = searchWeeklyPlacement(toPlace, fixedForReflow, hardValidDatesForReflow, templateById, sessionLogs, new Map());
    }

    const costOf = (r: WeeklyPlacementResult | null) => (r && (r.status === 'clean' || r.status === 'compromised') ? r.bestFound.totalCost : Infinity);
    const missingOnlyCost = costOf(missingOnlyResult);
    const reflowCost = costOf(reflowResult);

    // Reflow only wins with a STRICTLY lower cost — a tie keeps the
    // missing-only candidate so an unchanged, already-optimal block never
    // gets gratuitously reshuffled for zero real benefit (the beam search
    // has no built-in preference for leaving things where they already
    // are among equal-cost candidates).
    if (reflowResult && reflowKeyToTemplate && reflowSessionById && reflowFixedSessions && reflowCost < missingOnlyCost && (reflowResult.status === 'clean' || reflowResult.status === 'compromised')) {
      templatesForIndividualPass = [];
      const compromisedPrefix = reflowResult.status === 'compromised' ? `Let op: ${reflowResult.compromisedReason} ` : '';
      alternatives = weekCandidatesToAlternatives(reflowResult.alternatives, (sessionOrDraft) => reflowKeyToTemplate!.get(sessionOrDraft), weekStart);

      const placements = target.keepRotationOrder
        ? orderRotation(reflowResult.bestFound.placements, (key) => reflowKeyToTemplate!.get(key))
        : reflowResult.bestFound.placements;
      const finalWeekSessions = emitJointPlacement(
        placements, reflowKeyToTemplate, reflowSessionById, reflowFixedSessions, compromisedPrefix, baseWeekSessions.length,
        'verplaatst voor een betere combinatie met de rest van de week.',
      );
      weekSessions = finalWeekSessions;
    } else if (missingOnlyResult.status === 'clean' || missingOnlyResult.status === 'compromised') {
      templatesForIndividualPass = [];
      const compromisedPrefix = missingOnlyResult.status === 'compromised' ? `Let op: ${missingOnlyResult.compromisedReason} ` : '';
      alternatives = weekCandidatesToAlternatives(missingOnlyResult.alternatives, (sessionOrDraft) => missingOnlyKeyToTemplate.get(sessionOrDraft), weekStart);

      // Rotation order: a new Bovenlichaam A must not land after a movable Bovenlichaam B
      // that is already planned (e.g. a clean start on Wednesday, when
      // Tuesday's Bovenlichaam A is already past). Swapping their dates keeps the
      // week exactly as valid; only then does an existing session move.
      let missingPlacements: DatedPlacement[] = missingOnlyResult.bestFound.placements;
      let rotationHandled = false;
      if (target.keepRotationOrder) {
        const movableExisting = onTarget.filter((s) => !protectedSessionIds.has(s.id) && (!asOf || s.scheduledDate >= asOf));
        const existingById = new Map(movableExisting.map((s) => [s.id, s]));
        const keyToTemplate = new Map(missingOnlyKeyToTemplate);
        for (const s of movableExisting) {
          const template = templateById.get(s.templateId);
          if (template) keyToTemplate.set(s.id, template);
        }
        const combined = [...movableExisting.map((s) => ({ sessionOrDraft: s.id, date: s.scheduledDate })), ...missingPlacements];
        const ordered = orderRotation(combined, (key) => keyToTemplate.get(key));
        const existingMoves = ordered.some((p) => existingById.has(p.sessionOrDraft) && existingById.get(p.sessionOrDraft)!.scheduledDate !== p.date);
        if (existingMoves) {
          weekSessions = emitJointPlacement(
            ordered, keyToTemplate, existingById, baseWeekSessions.filter((s) => !existingById.has(s.id)), compromisedPrefix, baseWeekSessions.length,
            'verplaatst zodat de sessies van je krachtblok in hun eigen volgorde blijven.',
          );
          rotationHandled = true;
        } else {
          missingPlacements = ordered.filter((p) => !existingById.has(p.sessionOrDraft));
        }
      }

      const newSessionIds = rotationHandled ? [] : missingPlacements.map((p, i) => ({ placement: p, id: makeId('planned'), index: i }));
      for (const { placement, id } of newSessionIds) {
        const template = missingOnlyKeyToTemplate.get(placement.sessionOrDraft);
        if (!template) continue;
        const existingOnDate = baseWeekSessions.filter((s) => s.status !== 'skipped' && s.scheduledDate === placement.date).map((s) => s.id);
        const siblingNewIds = newSessionIds.filter((o) => o.placement.date === placement.date && o.id !== id).map((o) => o.id);
        const coPlacedWithSessionIds = [...existingOnDate, ...siblingNewIds];
        items.push({
          action: 'add',
          newSessionDraft: { templateId: template.id, scheduledDate: placement.date, weekStartDate: weekStart },
          reason: `${compromisedPrefix}${addReasonOf(template)}`,
          generatedBy: [target.source],
          coPlacedWithSessionIds: coPlacedWithSessionIds.length > 0 ? coPlacedWithSessionIds : undefined,
        });
      }
      const addedSessions: PlannedSession[] = [];
      for (const { placement, id, index } of newSessionIds) {
        const template = missingOnlyKeyToTemplate.get(placement.sessionOrDraft);
        if (!template) continue;
        addedSessions.push({ id, templateId: template.id, scheduledDate: placement.date, weekStartDate: weekStart, status: 'planned', order: baseWeekSessions.length + index });
      }
      if (!rotationHandled) weekSessions = [...baseWeekSessions, ...addedSessions];
    }
    // Both candidates failed (unplaceable/search-limited): templatesForIndividualPass
    // stays the full missingTemplates list — fall back to the per-template
    // loop below.
  }

  // Reached only when the joint batch above couldn't place everything —
  // each remaining template still gets its own individual chance, via the
  // SAME single source of truth (searchWeeklyPlacement) rather than a
  // second, parallel placement rule. A single-item toPlace batch degrades
  // to exactly "find a hard-valid day with the lowest load-overlap cost",
  // which is what this loop needs.
  for (const template of templatesForIndividualPass) {
    const templateId = template.id;

    const toPlace: PlacementRequest[] = [withPreference(target, { template, source: 'strength-missing' })];
    const keyToTemplate = new Map(toPlace.map((req, i) => [keyForPlacementRequest(req, i), req.template]));
    const sessionPriorityWeightById = new Map<string, number>();
    const result = searchWeeklyPlacement(toPlace, weekSessions, hardValidDatesProviderFor(keyToTemplate), templateById, sessionLogs, sessionPriorityWeightById);

    if (result.status === 'clean' || result.status === 'compromised') {
      const compromisedPrefix = result.status === 'compromised' ? `Let op: ${result.compromisedReason} ` : '';
      const placement = result.bestFound.placements[0];
      const chosenDate = placement.date;
      const existingOnDate = weekSessions.filter((s) => s.status !== 'skipped' && s.scheduledDate === chosenDate).map((s) => s.id);
      items.push({
        action: 'add',
        newSessionDraft: { templateId, scheduledDate: chosenDate, weekStartDate: weekStart },
        reason: `${compromisedPrefix}${addReasonOf(template)}`,
        generatedBy: [target.source],
        coPlacedWithSessionIds: existingOnDate.length > 0 ? existingOnDate : undefined,
      });
      weekSessions = [
        ...weekSessions,
        { id: makeId('planned'), templateId, scheduledDate: chosenDate, weekStartDate: weekStart, status: 'planned' as const, order: weekSessions.length },
      ];
      continue;
    }

    // status === 'unplaceable' | 'search-limited' — no hard-valid day exists
    // (or the search couldn't find one, but a feasibility check didn't rule
    // it out either way; either way this template gets no day for free). See
    // if an existing, low-goal-relevance session is worth giving up for this
    // one instead of giving up outright: gated by the same hard checks as
    // every other day here (room and the 48 hours), never by softer overlap.
    const swapCandidate = pickSwapCandidate(
      weekSessions,
      templateById,
      target.targetTemplateIds,
      protectedSessionIds,
      target.protectedTypes,
      target.urgentSwapThresholdPct,
      target.calmSwapThresholdPct,
      goalOverviews,
      template,
      program,
      availability.dailyTimeBudget,
      sameDayPairingPreference,
      target.keepInPlace,
      asOf,
      sessionLogs,
      neighbours,
      leaveShut,
    );

    if (!swapCandidate) {
      // Both the direct search and the swap fallback failed to find any
      // hard-valid day — this is a genuine hard-capacity exhaustion, never
      // a load-overlap veto (that can only ever produce 'compromised'
      // above, handled before this point is ever reached).
      noFreeDay = true;
      continue; // no honest placement this week — never force an unavailable slot
    }

    items.push({
      plannedSessionId: swapCandidate.session.id,
      action: 'remove',
      fromDate: swapCandidate.session.scheduledDate,
      toDate: swapCandidate.session.scheduledDate,
      reason: swapCandidate.reason,
      generatedBy: [target.source],
    });
    weekSessions = weekSessions.map((s) => (s.id === swapCandidate.session.id ? { ...s, status: 'skipped' as const } : s));

    // The add names the row it replaces: whoever lets the add go, lets this
    // remove go with it (engine/weeklyPrescriptionDiff.ts#withoutOrphanedRemovals).
    items.push({
      action: 'add',
      newSessionDraft: { templateId, scheduledDate: swapCandidate.session.scheduledDate, weekStartDate: weekStart },
      reason: addReasonOf(template),
      generatedBy: [target.source],
      replacesSessionId: swapCandidate.session.id,
    });
    weekSessions = [
      ...weekSessions,
      { id: makeId('planned'), templateId, scheduledDate: swapCandidate.session.scheduledDate, weekStartDate: weekStart, status: 'planned' as const, order: weekSessions.length },
    ];
  }

  return { items, noFreeDay, alternatives };
}

export interface WeeksReconciliation {
  items: PlanChangeItem[];
  alternatives: PlanChangeAlternative[];
  noFreeDayWeekCount: number;
}

// The weekly-loop mechanics shared by any caller reconciling multiple
// weeks against the same ReconciliationTarget shape — strengthScheduling.ts's
// own PlanChangeProposal shaping (issue/consequences/explanation/trigger
// text) stays there, since that's strategy-specific copy, not mechanics.
export function reconcileWeeksComposition(
  weekStarts: string[],
  target: ReconciliationTarget,
  plannedSessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  availability: TrainingAvailability,
  protectedSessionIds: Set<string>,
  goalOverviews: GoalOverview[],
  sessionLogs: SessionLog[],
  program: Program | null | undefined,
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'] | undefined,
  asOf?: string,
): WeeksReconciliation {
  const items: PlanChangeItem[] = [];
  const alternatives: PlanChangeAlternative[] = [];
  let noFreeDayWeekCount = 0;

  for (const weekStart of weekStarts) {
    const week = reconcileWeekComposition(
      weekStart, target, plannedSessions, templateById, availability, protectedSessionIds, goalOverviews, sessionLogs, program, sameDayPairingPreference, asOf,
    );
    items.push(...week.items);
    alternatives.push(...week.alternatives);
    if (week.noFreeDay) noFreeDayWeekCount++;
  }

  return { items, alternatives, noFreeDayWeekCount };
}
