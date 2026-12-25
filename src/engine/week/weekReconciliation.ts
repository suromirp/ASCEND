// Compares the trainings of a week with a target composition, turns the difference into `PlanChangeItem`s and places
// what is added with `searchWeeklyPlacement`. The family of trainings comes from a `ReconciliationTarget`, so strength
// (`strengthScheduling`) and each line of the weekly prescription share the same mechanics.

import type { PlannedSession, SessionTemplate, SessionLog, SessionType } from '../../models/training';
import type { Program } from '../../models/program';
import type { TrainingAvailability, TrainingStrategyProfile } from '../../models/goalEngineConfig';
import type { PlanChangeAlternative, PlanChangeItem } from '../../models/planChange';
import type { GoalOverview } from '../goals/goalOverview';
import { isDateAvailable } from './openDays';
import { isPlanLeaveDay } from './leave';
import { respectsHeavySpacing } from '../planning/scheduler';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { resolveSessionContributions, type GoalDemand } from '../planning/sessionContribution';
import { computeDemand } from '../goals/demand';
import { orderRotation, type DatedPlacement } from '../forge/session/rotationOrder';
import { addDays, weekDates } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { searchWeeklyPlacement, keyForPlacementRequest, weekCandidatesToAlternatives, type PlacementRequest, type WeeklyPlacementResult } from '../planning/candidatePlacement';

function isGoalUnderPressure(overviews: GoalOverview[]): boolean {
  return overviews.some(
    (o) => o.feasibility.status === 'challenging' || o.feasibility.status === 'unlikely' || o.focus.reasons.some((r) => r.component === 'phase'),
  );
}

interface SwapCandidate {
  session: PlannedSession;
  reason: string;
}

// The least relevant session for the goal that may give up its day: under the threshold, and with its day usable for
// the new template. The candidate itself is left out of that check, because it may be heavy for the legs and must not
// clash with its own removal. Only hard gates veto a day: `dayHasRoomFor` and `respectsHeavySpacing`, the 48 hours.
// Without the spacing gate a leg day could land on the day before the long run. Softer overlap is scored in
// `candidatePlacement`. Never a candidate: a test, a race, a long run or a hike.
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
  // Today counts, a day before it does not: a session of a day that has passed is never given up for a new one on that
  // same day.
  asOf?: string,
  sessionLogs: SessionLog[] = [],
  // The trainings just outside this week, for the 48 hours across the week boundary.
  neighbours: PlannedSession[] = [],
  leaveShut: (date: string) => boolean = () => false,
): SwapCandidate | null {
  const candidates = weekSessions.filter((s) => {
    if (s.status === 'skipped' || protectedSessionIds.has(s.id) || targetTemplateIds.includes(s.templateId)) return false;
    if (asOf && s.scheduledDate < asOf) return false;
    // A free day stays closed: the fallback swaps nothing onto it either.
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
    // Sorted from low to high, so nothing after this one qualifies either.
    if (candidate.relevancePct > threshold) break;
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

/**
 * What one caller sees as the desired composition of this week. Everything specific to a strategy or goal lives
 * here and never in `reconcileWeekComposition`.
 */
export interface ReconciliationTarget {
  // Which sessions of this week belong to the family that is reconciled.
  isInFamily: (session: PlannedSession, template: SessionTemplate) => boolean;
  // The desired composition of this week, in order of priority.
  targetTemplateIds: string[];
  removeReason: (template: SessionTemplate) => string;
  // The caller of `reconcileWeekComposition` puts a prefix for a compromise in front, when there is one.
  addReason: (template: SessionTemplate) => string;
  protectedTypes: Set<SessionType>;
  urgentSwapThresholdPct: number;
  calmSwapThresholdPct: number;
  source: string;
  // When something is missing, place the whole family again together instead of only the new training. Otherwise a new
  // training can be forced onto the one free day next to another heavy session, while moving the others gives a better
  // week. When the joint placement fails, only the missing ones are placed. It changes where the sessions land and
  // never what the composition is. Only for strength: the lines of the weekly prescription are not one interchangeable
  // block.
  reflowOnChange?: boolean;
  // Days closed for this family alone, such as a period without a gym. What such a period let lapse is not placed again.
  shutOn?: (date: string) => boolean;
  // Strength only: never two trainings of the family on one day, however much time that day has.
  onePerDay?: boolean;
  // Strength only: Bovenlichaam A comes before Bovenlichaam B within a week.
  keepRotationOrder?: boolean;
  // The weekday a template prefers, 0 is Monday. It only decides a tie in the placement.
  preferredWeekdayOf?: (templateId: string) => number | undefined;
  // When not everything fits: which missing training gets a free day first, given what the week holds already. Without it
  // the order of the target.
  firstWhenShort?: (missing: SessionTemplate[], present: SessionTemplate[]) => SessionTemplate[];
  // Sessions that are never removed for being off target. The weekly prescription leaves your own weekly pattern alone
  // and only adds to it.
  keepInPlace?: (session: PlannedSession, template: SessionTemplate) => boolean;
}

export interface WeekReconciliation {
  items: PlanChangeItem[];
  // True only when hard capacity proves that no valid day was left this week, also after trying a swap. Overlap in
  // training load is a soft cost: it can make a placement 'compromised' but never be the reason for this.
  noFreeDay: boolean;
  // The complete week candidates that survived but were not chosen, for `PlanChangeProposal.alternatives`. Empty when
  // the joint placement was not used.
  alternatives: PlanChangeAlternative[];
}

// The request with the preferred day of the target, when there is one.
function withPreference(target: ReconciliationTarget, request: PlacementRequest): PlacementRequest {
  const want = target.preferredWeekdayOf?.(request.template.id);
  return want === undefined ? request : { ...request, preferredWeekday: want };
}

// "Upper A (3)" and "Upper A" are the same training in another version of the block.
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
  // Callers for the committed range pass today, so no placement lands on a day that has passed.
  asOf?: string,
): WeekReconciliation {
  // A free day, holiday or trek day stays closed for the strength block. The weekly prescription checks `dayRules`.
  const leaveShut = (date: string) => (!!target.reflowOnChange && isPlanLeaveDay(date)) || !!target.shutOn?.(date);
  const items: PlanChangeItem[] = [];
  let noFreeDay = false;
  let alternatives: PlanChangeAlternative[] = [];

  // A working copy per week, so what this batch just added or removed is visible to the checks of the next placement.
  let weekSessions = plannedSessions.filter((s) => s.weekStartDate === weekStart);
  // The days just outside this week count for the 48 hours, so a leg day on Monday does not follow directly on the long
  // run of Sunday. Never what is skipped.
  const neighbours = plannedSessions.filter((s) => s.weekStartDate !== weekStart && s.status !== 'skipped' && s.scheduledDate >= addDays(weekStart, -4) && s.scheduledDate < addDays(weekStart, 11)
    // A past training without a log did not happen and does not count.
    && !(asOf && s.scheduledDate < asOf && !sessionLogs.some((l) => l.plannedSessionId === s.id)));

  // One definition of a valid day for every search below. `sessions` is read when it is called, so the loop per template
  // always sees the latest working copy.
  const hardValidDates = (keyToTemplate: Map<string, SessionTemplate>, sessions: () => PlannedSession[]) =>
    (template: SessionTemplate, tentativePlacements: { sessionOrDraft: string; date: string }[]) => {
      const others = [...sessions(), ...tentativePlacements.map((p, i): PlannedSession => ({
        id: p.sessionOrDraft,
        templateId: keyToTemplate.get(p.sessionOrDraft)?.id ?? p.sessionOrDraft,
        scheduledDate: p.date,
        weekStartDate: weekStart,
        status: 'planned',
        order: 1000 + i,
      }))];
      return weekDates(weekStart).filter(
        (date) =>
          (!asOf || date >= asOf) &&
          isDateAvailable(date, availability) &&
          !leaveShut(date) &&
          !familyTakes(date, others) &&
          dayHasRoomFor(date, template, others, templateById, program, availability.dailyTimeBudget, sameDayPairingPreference, asOf) &&
          respectsHeavySpacing(date, template, [...others, ...neighbours], templateById, sessionLogs),
      );
    };
  // With `onePerDay`: a day that has a training of the family takes no second one.
  const familyTakes = (date: string, sessions: PlannedSession[]): boolean =>
    !!target.onePerDay && sessions.some((s) => s.status !== 'skipped' && s.scheduledDate === date && isFamily(s));
  const isFamily = (s: PlannedSession): boolean => {
    const template = templateById.get(s.templateId);
    return !!template && target.isInFamily(s, template);
  };

  // Turns one joint placement into items. An existing session that keeps its date is left alone, one that moves becomes
  // a 'move' and a new one an 'add'.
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
        // It stays where it was, so there is no item and an unchanged block gives no proposal.
        finalWeekSessions.push(existing);
        continue;
      }

      const existingOnDate = finalWeekSessions.filter((s) => s.status !== 'skipped' && s.scheduledDate === placement.date).map((s) => s.id);
      const siblingNewIds = placedById.filter((o) => o.placement.date === placement.date && o.id !== id).map((o) => o.id);
      const coPlacedWithSessionIds = [...existingOnDate, ...siblingNewIds];

      if (existing) {
        // A real move and not remove plus add: remove would leave the old row in the week as "overgeslagen".
        items.push({
          plannedSessionId: existing.id,
          action: 'move',
          fromDate: existing.scheduledDate,
          toDate: placement.date,
          reason: `${compromisedPrefix}Krachtblok-herverdeling: ${template.name} ${movedWhy}`,
          generatedBy: [target.source],
          coPlacedWithSessionIds: coPlacedWithSessionIds.length > 0 ? coPlacedWithSessionIds : undefined,
        });
        // The system's own move stays the system's (`movedStatus`).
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

  const familySessions = weekSessions.filter((s) => s.status !== 'skipped' && isFamily(s));
  const onTarget = familySessions.filter((s) => target.targetTemplateIds.includes(s.templateId));
  const offTarget = familySessions.filter((s) => {
    if (target.targetTemplateIds.includes(s.templateId) || protectedSessionIds.has(s.id)) return false;
    const template = templateById.get(s.templateId);
    return !(template && target.keepInPlace?.(s, template));
  });

  // What the proposal says besides: an earlier training of this kind that was skipped this week, and a training outside
  // the block that stays and so counts. Only what you skipped yourself: a row that a period dropped (`leave`) or that
  // went with less training (`amount`) carries its own mark.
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

  // A logged session counts as present for this template, so there is never a second one on top of it.
  const presentTemplateIds = new Set(onTarget.map((s) => s.templateId));
  // A training outside the block that you already did this week, with the same name in another version of the template,
  // counts as the one of the block. Only what is really logged.
  const coveredByLogged = new Set<string>();
  for (const s of familySessions) {
    if (!target.reflowOnChange || target.targetTemplateIds.includes(s.templateId) || !protectedSessionIds.has(s.id) || !sessionLogs.some((l) => l.plannedSessionId === s.id)) continue;
    const name = baseName(templateById.get(s.templateId)?.name);
    const id = name ? target.targetTemplateIds.find((t) => !presentTemplateIds.has(t) && !coveredByLogged.has(t) && baseName(templateById.get(t)?.name) === name) : undefined;
    if (id) coveredByLogged.add(id);
  }
  const lapsed = weekSessions.filter((s) => s.status === 'skipped' && s.leave?.role === 'dropped' && target.shutOn?.(s.leave.from ?? s.scheduledDate) && templateById.get(s.templateId)?.type === 'strength').length;
  const missing = target.targetTemplateIds.filter((id) => !presentTemplateIds.has(id) && !coveredByLogged.has(id));
  // Never fewer than what goes off the plan here, so a smaller block does not empty the rest of the week.
  const missingTemplateIds = missing.slice(0, Math.max(missing.length - lapsed, offTarget.length, 0));

  // All missing templates are placed together first, so they are scored against the whole week. Only when that fails
  // does the loop per template below give each its own chance, with the swap as a fallback.
  const missingTemplates = missingTemplateIds
    .map((id) => templateById.get(id))
    .filter((t): t is SessionTemplate => !!t);

  let templatesForIndividualPass = target.firstWhenShort?.(missingTemplates, onTarget.flatMap((s) => templateById.get(s.templateId) ?? [])) ?? missingTemplates;

  if (missingTemplates.length > 0) {
    // Both candidates are worked out on this same snapshot. Neither may change `weekSessions` before the comparison
    // picks a winner, or one would influence the other.
    const baseWeekSessions = weekSessions;

    // Candidate one: only the missing templates are placed and the rest of the family stays where it is.
    const missingOnlyToPlace: PlacementRequest[] = missingTemplates.map((template) => withPreference(target, { template, source: 'strength-missing' }));
    const missingOnlyKeyToTemplate = new Map(missingOnlyToPlace.map((req, i) => [keyForPlacementRequest(req, i), req.template]));
    const missingOnlyResult = searchWeeklyPlacement(missingOnlyToPlace, baseWeekSessions, hardValidDates(missingOnlyKeyToTemplate, () => baseWeekSessions), templateById, sessionLogs, new Map());

    // Candidate two, with `reflowOnChange`: every session of the family that may still move is placed again together
    // with the missing ones.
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

      reflowResult = searchWeeklyPlacement(toPlace, fixedForReflow, hardValidDates(reflowKeyToTemplate, () => fixedForReflow), templateById, sessionLogs, new Map());
    }

    const costOf = (r: WeeklyPlacementResult | null) => (r?.status === 'clean' ? r.lowestCost ?? r.bestFound.totalCost : r?.status === 'compromised' ? r.bestFound.totalCost : Infinity);
    const missingOnlyCost = costOf(missingOnlyResult);
    const reflowCost = costOf(reflowResult);

    // The second candidate only wins with a strictly lower cost. The search has no preference for leaving things in
    // place, so a tie would shuffle a good block for nothing.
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

      // A new Bovenlichaam A must not land after a movable Bovenlichaam B that is already planned, for example when the
      // block starts in the middle of the week. Swapping their dates keeps the week just as valid, and only then does
      // an existing session move.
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
    // When both candidates failed, `templatesForIndividualPass` still holds every missing template for the loop below.
  }

  // Only reached when the joint placement could not place everything. It uses the same search with one item, so there
  // is no second placement rule.
  for (const template of templatesForIndividualPass) {
    const templateId = template.id;

    const toPlace: PlacementRequest[] = [withPreference(target, { template, source: 'strength-missing' })];
    const keyToTemplate = new Map(toPlace.map((req, i) => [keyForPlacementRequest(req, i), req.template]));
    const sessionPriorityWeightById = new Map<string, number>();
    const result = searchWeeklyPlacement(toPlace, weekSessions, hardValidDates(keyToTemplate, () => weekSessions), templateById, sessionLogs, sessionPriorityWeightById);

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

    // No valid day was found. Before giving up, look for a session with a low relevance for the goal that may give up
    // its day, behind the same hard checks and never because of softer overlap.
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
      (date) => leaveShut(date) || familyTakes(date, weekSessions),
    );

    if (!swapCandidate) {
      // The search and the swap both found no valid day. That is a lack of capacity and never a veto on load, which can
      // only give 'compromised' above.
      noFreeDay = true;
      // Never force an unavailable day.
      continue;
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

    // The add names the row it replaces: who drops the add, drops this remove with it (`withoutOrphanedRemovals`).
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
  noFreeDayWeeks: string[]; // Mondays
}

/**
 * The same reconciliation over more weeks. The texts of the proposal stay with the caller, because they belong to
 * the strategy.
 */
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
  const noFreeDayWeeks: string[] = [];

  for (const weekStart of weekStarts) {
    const week = reconcileWeekComposition(
      weekStart, target, plannedSessions, templateById, availability, protectedSessionIds, goalOverviews, sessionLogs, program, sameDayPairingPreference, asOf,
    );
    items.push(...week.items);
    alternatives.push(...week.alternatives);
    if (week.noFreeDay) noFreeDayWeeks.push(weekStart);
  }

  return { items, alternatives, noFreeDayWeeks };
}
