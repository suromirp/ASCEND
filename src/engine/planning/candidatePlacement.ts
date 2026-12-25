// Chooses the days for the sessions of a week with a small, bounded beam search over complete weeks. Whether a day
// is open is a hard limit that the caller decides; training load is a soft cost, and the two never mix.

import type { PlannedSession, SessionTemplate, SessionLog } from '../../models/training';
import type { PlanChangeAlternative, PlanChangeItem } from '../../models/planChange';
import { resolveEffectiveStressProfile } from '../body/stressProfile';
import { isWeekendBlockOn, isWeekendBlockPair, prefersEachOther } from '../week/weekendBlock';
import { isoWeekday } from '../../utils/dates';
import { keyForPlacementRequest, preferenceMisses, preferredKeys, preferredWeek } from './preferredDays';
export { keyForPlacementRequest };

export type LoadOverlapAxis = 'lowerBodyLoad' | 'cardioLoad' | 'upperBodyLoad' | 'eccentricLoad' | 'impact';

const AXIS_NL: Record<LoadOverlapAxis, string> = {
  lowerBodyLoad: 'de benen',
  upperBodyLoad: 'het bovenlichaam',
  cardioLoad: 'je conditie',
  eccentricLoad: 'het dalen',
  impact: 'je gewrichten',
};

export interface LoadOverlapFinding {
  axis: LoadOverlapAxis;
  sessionAId: string;
  sessionBId: string;
  daysApart: number;
  penalty: number;
  // A finding is never removed by an override or a hint: it only gets this mark and penalty 0, so that it can still
  // be explained.
  suppressedForPlacement?: boolean;
}

// ASCEND_HEURISTIC(LOAD-AXIS-CONFIG): each axis has a weight and a decay of its own. The values are equal on
// purpose: a starting point and not a claim about physiology.
export interface LoadAxisConfig {
  baseWeight: number;
  // From the distance in days to the multiplier of the penalty; index 0 is the same day. From temporalDecay.length
  // days apart the axis no longer counts. Real recovery is gradual, so this is a simplification.
  temporalDecay: number[];
}

export const LOAD_AXIS_CONFIG: Record<LoadOverlapAxis, LoadAxisConfig> = {
  lowerBodyLoad: { baseWeight: 1, temporalDecay: [1, 0.5, 0.2] },
  upperBodyLoad: { baseWeight: 1, temporalDecay: [1, 0.5, 0.2] },
  cardioLoad: { baseWeight: 1, temporalDecay: [1, 0.5, 0.2] },
  eccentricLoad: { baseWeight: 1, temporalDecay: [1, 0.5, 0.2] },
  impact: { baseWeight: 1, temporalDecay: [1, 0.5, 0.2] },
};

const LOAD_OVERLAP_AXES: LoadOverlapAxis[] = ['lowerBodyLoad', 'cardioLoad', 'upperBodyLoad', 'eccentricLoad', 'impact'];

export interface PlanningTimePairingHint {
  sessionAId: string;
  sessionBId: string;
  dateA: string;
  dateB: string;
  // Required, because a missing axis could be read as "suppress everything". 'ALL' has to be asked for.
  axis: LoadOverlapAxis | 'ALL';
  reason: string;
  requestedBy: string;
}

interface WeekSession {
  id: string;
  templateId: string;
  date: string;
}

function daysBetweenDates(a: string, b: string): number {
  const da = new Date(a).getTime();
  const db = new Date(b).getTime();
  return Math.round(Math.abs(db - da) / (1000 * 60 * 60 * 24));
}

// A preferred pair suppresses every axis between the two, whichever of them names the other. With the weekend block
// off the exception no longer holds for the hills and the long run.
function hasPreferOverride(templateA: SessionTemplate, templateB: SessionTemplate): boolean {
  return prefersEachOther(templateA, templateB) && (isWeekendBlockOn() || !isWeekendBlockPair(templateA, templateB));
}

function matchingHintAxes(
  sessionA: WeekSession,
  sessionB: WeekSession,
  pairingHints: PlanningTimePairingHint[],
): Set<LoadOverlapAxis | 'ALL'> {
  const matches = new Set<LoadOverlapAxis | 'ALL'>();
  for (const hint of pairingHints) {
    const forward = hint.sessionAId === sessionA.id && hint.sessionBId === sessionB.id && hint.dateA === sessionA.date && hint.dateB === sessionB.date;
    const backward = hint.sessionAId === sessionB.id && hint.sessionBId === sessionA.id && hint.dateA === sessionB.date && hint.dateB === sessionA.date;
    if (forward || backward) matches.add(hint.axis);
  }
  return matches;
}

// The rule per axis exists only here: both the check of one candidate and the check of a whole week go through it.
function computePairFindings(
  sessionA: WeekSession,
  sessionB: WeekSession,
  templateById: Map<string, SessionTemplate>,
  pairingHints: PlanningTimePairingHint[],
): LoadOverlapFinding[] {
  if (sessionA.id === sessionB.id) return [];
  const templateA = templateById.get(sessionA.templateId);
  const templateB = templateById.get(sessionB.templateId);
  if (!templateA || !templateB) return [];

  const daysApart = daysBetweenDates(sessionA.date, sessionB.date);
  const suppressAllAxes = hasPreferOverride(templateA, templateB);
  const hintAxes = matchingHintAxes(sessionA, sessionB, pairingHints);
  const suppressAllViaHint = hintAxes.has('ALL');

  // Never read baseStressProfile directly: the resolver also gives a profile to a template that has none. An axis
  // that is not filled in stays absent.
  const profileA = resolveEffectiveStressProfile(templateA);
  const profileB = resolveEffectiveStressProfile(templateB);

  const findings: LoadOverlapFinding[] = [];
  for (const axis of LOAD_OVERLAP_AXES) {
    const config = LOAD_AXIS_CONFIG[axis];
    if (daysApart >= config.temporalDecay.length) continue;

    const levelA = profileA[axis];
    const levelB = profileB[axis];
    if (levelA !== 'heavy' || levelB !== 'heavy') continue;

    const penalty = config.baseWeight * config.temporalDecay[daysApart];
    const suppressed = suppressAllAxes || suppressAllViaHint || hintAxes.has(axis);
    findings.push({
      axis,
      sessionAId: sessionA.id,
      sessionBId: sessionB.id,
      daysApart,
      penalty: suppressed ? 0 : penalty,
      suppressedForPlacement: suppressed || undefined,
    });
  }
  return findings;
}

/**
 * One candidate against the sessions near it. The caller must collect `nearbySessions` across the borders of the
 * calendar week, because this file knows no weeks.
 */
export function findLoadOverlaps(
  candidateDate: string,
  candidateTemplate: SessionTemplate,
  candidateSessionId: string,
  nearbySessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  _recentLogs: SessionLog[],
  pairingHints: PlanningTimePairingHint[] = [],
): LoadOverlapFinding[] {
  const candidate: WeekSession = { id: candidateSessionId, templateId: candidateTemplate.id, date: candidateDate };
  const others: WeekSession[] = nearbySessions
    .filter((s) => s.status !== 'skipped' && s.id !== candidateSessionId)
    .map((s) => ({ id: s.id, templateId: s.templateId, date: s.scheduledDate }));

  const localTemplateById = new Map(templateById);
  if (!localTemplateById.has(candidateTemplate.id)) localTemplateById.set(candidateTemplate.id, candidateTemplate);

  const findings: LoadOverlapFinding[] = [];
  for (const other of others) {
    findings.push(...computePairFindings(candidate, other, localTemplateById, pairingHints));
  }
  return findings;
}

// The cost of one date and nothing more: no goal focus and no capacity, because the search decides. `daySessions`
// counts as well, so that two sessions on one day are seen.
export interface CandidateDateScore {
  date: string;
  // 0 is ideal, higher is worse.
  cost: number;
  loadFindings: LoadOverlapFinding[];
}

export function scoreCandidateDate(
  date: string,
  candidateTemplate: SessionTemplate,
  candidateSessionId: string,
  nearbySessions: PlannedSession[],
  daySessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  recentLogs: SessionLog[],
  pairingHints: PlanningTimePairingHint[] = [],
): CandidateDateScore {
  const byId = new Map<string, PlannedSession>();
  for (const s of [...nearbySessions, ...daySessions]) byId.set(s.id, s);
  const loadFindings = findLoadOverlaps(date, candidateTemplate, candidateSessionId, [...byId.values()], templateById, recentLogs, pairingHints);
  const cost = loadFindings.reduce((sum, f) => sum + f.penalty, 0);
  return { date, cost, loadFindings };
}

export interface PlacementRequest {
  template: SessionTemplate;
  source: 'strength-missing' | 'cascade';
  // Set when this is an existing session that moves. The caller must take it out of the fixed sessions first, or it
  // counts on its old and its new day at once.
  sessionId?: string;
  // The preferred weekday, 0 is Monday. It decides at equal cost. A week with every session on its preferred day also
  // wins while it costs at most EXAMPLE_ROOM more. The hard limits stay as they are.
  preferredWeekday?: number;
}

export interface WeekPlacementCandidate {
  placements: { sessionOrDraft: string; date: string }[];
  // 0 is ideal, and the lowest wins.
  totalCost: number;
  worstFinding: LoadOverlapFinding | null;
}

// "clean" and "compromised" both place every session. "unplaceable" is established and not guessed: `confirmedBy`
// says how. "search-limited" means that a valid placement exists but the search did not find it; never show that as
// unplaceable.
export type WeeklyPlacementResult =
  // `lowestCost` is there when the days of the example won: what the cheapest week would have cost.
  | { status: 'clean'; bestFound: WeekPlacementCandidate; lowestCost?: number; alternatives: WeekPlacementCandidate[]; searchWasTruncated: boolean }
  | { status: 'compromised'; bestFound: WeekPlacementCandidate; alternatives: WeekPlacementCandidate[]; compromisedReason: string; searchWasTruncated: boolean }
  | { status: 'unplaceable'; reason: string; confirmedBy: 'exhaustive-search' | 'feasibility-check'; partialCandidates?: WeekPlacementCandidate[] }
  | { status: 'search-limited'; reason: string; partialCandidates?: WeekPlacementCandidate[] };

// ASCEND_HEURISTIC(PLACEMENT-QUALITY-THRESHOLDS): starting points, not proven values.
const GOOD_ENOUGH_DATE_COST_THRESHOLD = 0.3;
// The penalty of one finding before weighing, so 1 is two heavy trainings for the same muscles on one day.
const SEVERE_FINDING_THRESHOLD = 1;
const COMPROMISED_WEEK_THRESHOLD = 2.5;
// What the days of the example may cost more than the best week: one heavy leg day two days from a long run, on all
// three leg axes. The search only sees heavy against heavy, so without this it puts a heavy and a light full body day
// next to each other to win that little.
const EXAMPLE_ROOM = 0.6;
const EPS = 1e-9;

function findingSentence(finding: LoadOverlapFinding): string {
  const days = finding.daysApart;
  return `Twee zware trainingen voor ${AXIS_NL[finding.axis]} ${days === 0 ? 'staan op dezelfde dag' : `liggen ${days} ${days === 1 ? 'dag' : 'dagen'} uit elkaar`}.`;
}

// A pair weighs as much as its most important session, so that a session with a high goal focus is not cheap to
// compromise because the other one scores low.
function weightForSession(sessionId: string, weightById: Map<string, number>): number {
  return weightById.get(sessionId) ?? 1;
}

/**
 * Calculated from the complete set of sessions every time, never kept up while searching, and each conflict counts
 * once. The same schedule therefore gives the same cost, whatever the order of placing.
 */
export function evaluateWeekCandidate(
  evaluatedSessions: WeekSession[],
  templateById: Map<string, SessionTemplate>,
  // Not used yet. The place for a decay that knows how hard a session was, as the spacing in the scheduler does.
  _recentLogs: SessionLog[],
  sessionPriorityWeightById: Map<string, number>,
  pairingHints: PlanningTimePairingHint[] = [],
): { totalCost: number; findings: LoadOverlapFinding[] } {
  const seen = new Map<string, LoadOverlapFinding>();
  for (let i = 0; i < evaluatedSessions.length; i++) {
    for (let j = i + 1; j < evaluatedSessions.length; j++) {
      const findings = computePairFindings(evaluatedSessions[i], evaluatedSessions[j], templateById, pairingHints);
      for (const finding of findings) {
        const [idA, idB] = [finding.sessionAId, finding.sessionBId].sort();
        const key = `${idA}|${idB}|${finding.axis}`;
        // The dates are left out of the key on purpose: a session occurs once in a week, so a pair has at most one
        // finding per axis.
        if (!seen.has(key)) seen.set(key, finding);
      }
    }
  }

  let totalCost = 0;
  const findings = [...seen.values()];
  for (const finding of findings) {
    const weight = Math.max(weightForSession(finding.sessionAId, sessionPriorityWeightById), weightForSession(finding.sessionBId, sessionPriorityWeightById));
    totalCost += finding.penalty * weight;
  }
  return { totalCost, findings };
}

/**
 * Answers only whether any complete placement exists within the hard limits, to confirm or refute 'unplaceable'.
 * Never use it to choose a placement. The provider gets the tentative placements, so that every step is checked
 * against them and not against the bare calendar.
 */
export function hasFeasibleHardPlacement(
  toPlace: PlacementRequest[],
  hardValidDatesProvider: (template: SessionTemplate, tentativePlacements: { sessionOrDraft: string; date: string }[]) => string[],
): boolean {
  function backtrack(index: number, tentative: { sessionOrDraft: string; date: string }[]): boolean {
    if (index >= toPlace.length) return true;
    const key = keyForPlacementRequest(toPlace[index], index);
    const dates = hardValidDatesProvider(toPlace[index].template, tentative);
    for (const date of dates) {
      if (backtrack(index + 1, [...tentative, { sessionOrDraft: key, date }])) return true;
    }
    return false;
  }
  return backtrack(0, []);
}

interface PartialCandidate {
  placements: { sessionOrDraft: string; date: string }[];
  placedIndices: Set<number>;
}

function partialToEvaluatedSessions(
  fixedExistingSessions: PlannedSession[],
  toPlace: PlacementRequest[],
  partial: PartialCandidate,
): WeekSession[] {
  const fixed: WeekSession[] = fixedExistingSessions.filter((s) => s.status !== 'skipped').map((s) => ({ id: s.id, templateId: s.templateId, date: s.scheduledDate }));
  const placed: WeekSession[] = partial.placements.map((p, i) => {
    const request = toPlace[[...partial.placedIndices][i]];
    return { id: p.sessionOrDraft, templateId: request.template.id, date: p.date };
  });
  return [...fixed, ...placed];
}

function pickMostConstrained(
  remainingIndices: number[],
  toPlace: PlacementRequest[],
  partial: PartialCandidate,
  fixedExistingSessions: PlannedSession[],
  hardValidDatesProvider: (template: SessionTemplate, tentativePlacements: { sessionOrDraft: string; date: string }[]) => string[],
  templateById: Map<string, SessionTemplate>,
  _recentLogs: SessionLog[],
  pairingHints: PlanningTimePairingHint[],
): number {
  const evaluatedSoFar = partialToEvaluatedSessions(fixedExistingSessions, toPlace, partial);

  let best = remainingIndices[0];
  let bestGoodCount = Infinity;
  let bestRegret = -Infinity;

  for (const idx of remainingIndices) {
    const request = toPlace[idx];
    const dates = hardValidDatesProvider(request.template, partial.placements);
    const costs = dates
      .map((date) => {
        const key = keyForPlacementRequest(request, idx);
        const virtual: WeekSession = { id: key, templateId: request.template.id, date };
        let cost = 0;
        for (const other of evaluatedSoFar) cost += computePairFindings(virtual, other, templateById, pairingHints).reduce((s, f) => s + f.penalty, 0);
        return cost;
      })
      .sort((a, b) => a - b);

    const goodCount = costs.filter((c) => c <= GOOD_ENOUGH_DATE_COST_THRESHOLD).length;
    const regret = costs.length >= 2 ? costs[1] - costs[0] : 0;

    if (goodCount < bestGoodCount || (goodCount === bestGoodCount && regret > bestRegret)) {
      best = idx;
      bestGoodCount = goodCount;
      bestRegret = regret;
    }
  }
  return best;
}

interface BeamRunResult {
  complete: PartialCandidate[];
  branchCandidatesPruned: boolean;
  beamCandidatesPruned: boolean;
}

function runBeamSearch(
  toPlace: PlacementRequest[],
  fixedExistingSessions: PlannedSession[],
  hardValidDatesProvider: (template: SessionTemplate, tentativePlacements: { sessionOrDraft: string; date: string }[]) => string[],
  templateById: Map<string, SessionTemplate>,
  recentLogs: SessionLog[],
  sessionPriorityWeightById: Map<string, number>,
  pairingHints: PlanningTimePairingHint[],
  beamWidth: number,
  branchFactor: number,
): BeamRunResult {
  let beam: PartialCandidate[] = [{ placements: [], placedIndices: new Set() }];
  const preferred = preferredKeys(toPlace);
  let branchCandidatesPruned = false;
  let beamCandidatesPruned = false;

  const total = toPlace.length;
  for (let step = 0; step < total; step++) {
    const nextBeam: PartialCandidate[] = [];

    for (const partial of beam) {
      const remaining = toPlace.map((_, i) => i).filter((i) => !partial.placedIndices.has(i));
      if (remaining.length === 0) continue;

      const chosenIdx = pickMostConstrained(remaining, toPlace, partial, fixedExistingSessions, hardValidDatesProvider, templateById, recentLogs, pairingHints);
      const request = toPlace[chosenIdx];
      const key = keyForPlacementRequest(request, chosenIdx);

      const evaluatedSoFar = partialToEvaluatedSessions(fixedExistingSessions, toPlace, partial);
      const dates = hardValidDatesProvider(request.template, partial.placements);
      const want = request.preferredWeekday;
      const miss = (date: string) => (want !== undefined && isoWeekday(date) - 1 !== want ? 1 : 0);
      const scored = dates
        .map((date) => {
          const virtual: WeekSession = { id: key, templateId: request.template.id, date };
          let cost = 0;
          for (const other of evaluatedSoFar) cost += computePairFindings(virtual, other, templateById, pairingHints).reduce((s, f) => s + f.penalty, 0);
          return { date, cost };
        })
        .sort((a, b) => a.cost - b.cost || miss(a.date) - miss(b.date));

      if (scored.length > branchFactor) branchCandidatesPruned = true;
      const branched = scored.slice(0, branchFactor);

      for (const { date } of branched) {
        nextBeam.push({
          placements: [...partial.placements, { sessionOrDraft: key, date }],
          placedIndices: new Set([...partial.placedIndices, chosenIdx]),
        });
      }
    }

    if (nextBeam.length === 0) {
      beam = [];
      break;
    }

    const withCost = nextBeam.map((candidate) => ({
      candidate,
      totalCost: evaluateWeekCandidate(partialToEvaluatedSessions(fixedExistingSessions, toPlace, candidate), templateById, recentLogs, sessionPriorityWeightById, pairingHints).totalCost,
    }));
    withCost.sort((a, b) => a.totalCost - b.totalCost || preferenceMisses(a.candidate.placements, preferred) - preferenceMisses(b.candidate.placements, preferred));

    if (withCost.length > beamWidth) beamCandidatesPruned = true;
    beam = withCost.slice(0, beamWidth).map((w) => w.candidate);
  }

  const complete = beam.filter((c) => c.placedIndices.size === total);
  return { complete, branchCandidatesPruned, beamCandidatesPruned };
}

function toWeekPlacementCandidate(
  partial: PartialCandidate,
  toPlace: PlacementRequest[],
  fixedExistingSessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  recentLogs: SessionLog[],
  sessionPriorityWeightById: Map<string, number>,
  pairingHints: PlanningTimePairingHint[],
): WeekPlacementCandidate {
  const { totalCost, findings } = evaluateWeekCandidate(
    partialToEvaluatedSessions(fixedExistingSessions, toPlace, partial),
    templateById,
    recentLogs,
    sessionPriorityWeightById,
    pairingHints,
  );
  // Two trainings that already stood together say nothing about this placement.
  const placed = new Set(partial.placements.map((p) => p.sessionOrDraft));
  const worstFinding = findings
    .filter((f) => !f.suppressedForPlacement && (placed.has(f.sessionAId) || placed.has(f.sessionBId)))
    .sort((a, b) => b.penalty - a.penalty)[0] ?? null;
  return { placements: partial.placements, totalCost, worstFinding };
}

/**
 * ASCEND_HEURISTIC(PLACEMENT-BEAM-WIDTH/BRANCH): small on purpose, and not proven to be the best size. `bestFound`
 * is the best candidate within the space that was searched, never a proven optimum.
 * The caller must keep the sessions in `toPlace` out of `fixedExistingSessions`, or a moved session counts on two
 * days. `hardValidDatesProvider` returns the open dates given the fixed sessions and the tentative placements of
 * this one partial candidate; candidates never share that state.
 */
export function searchWeeklyPlacement(
  toPlace: PlacementRequest[],
  fixedExistingSessions: PlannedSession[],
  hardValidDatesProvider: (template: SessionTemplate, tentativePlacements: { sessionOrDraft: string; date: string }[]) => string[],
  templateById: Map<string, SessionTemplate>,
  recentLogs: SessionLog[],
  sessionPriorityWeightById: Map<string, number>,
  pairingHints: PlanningTimePairingHint[] = [],
  beamWidth = 3,
  branchFactor = 3,
): WeeklyPlacementResult {
  if (toPlace.length === 0) {
    return { status: 'clean', bestFound: { placements: [], totalCost: 0, worstFinding: null }, alternatives: [], searchWasTruncated: false };
  }

  const preferred = preferredKeys(toPlace);
  const run = (bw: number, bf: number) => runBeamSearch(toPlace, fixedExistingSessions, hardValidDatesProvider, templateById, recentLogs, sessionPriorityWeightById, pairingHints, bw, bf);

  const result = run(beamWidth, branchFactor);
  const searchWasTruncated = result.branchCandidatesPruned || result.beamCandidatesPruned;

  const buildOutcome = (r: BeamRunResult, truncated: boolean): { candidates: WeekPlacementCandidate[]; truncated: boolean } => {
    const candidates = r.complete
      .map((p) => toWeekPlacementCandidate(p, toPlace, fixedExistingSessions, templateById, recentLogs, sessionPriorityWeightById, pairingHints))
      .sort((a, b) => a.totalCost - b.totalCost || preferenceMisses(a.placements, preferred) - preferenceMisses(b.placements, preferred));
    return { candidates, truncated };
  };

  let { candidates, truncated } = buildOutcome(result, searchWasTruncated);

  // What the fixed sessions cost among themselves is no fault of this placement.
  const fixedCost = evaluateWeekCandidate(partialToEvaluatedSessions(fixedExistingSessions, toPlace, { placements: [], placedIndices: new Set() }), templateById, recentLogs, sessionPriorityWeightById, pairingHints).totalCost;
  const isCompromised = (best: WeekPlacementCandidate) =>
    (best.worstFinding !== null && best.worstFinding.penalty >= SEVERE_FINDING_THRESHOLD) || best.totalCost - fixedCost >= COMPROMISED_WEEK_THRESHOLD;

  if (candidates.length === 0) {
    if (!truncated) {
      return { status: 'unplaceable', reason: 'Geen enkele combinatie van dagen plaatst alle sessies binnen de harde beschikbaarheidsgrenzen.', confirmedBy: 'exhaustive-search' };
    }
    // The search was cut short, so no conclusion yet: widen it first.
    const wider = run(beamWidth * 2, branchFactor * 2);
    const widerOutcome = buildOutcome(wider, wider.branchCandidatesPruned || wider.beamCandidatesPruned);
    if (widerOutcome.candidates.length > 0) {
      candidates = widerOutcome.candidates;
      truncated = widerOutcome.truncated;
    } else if (!widerOutcome.truncated) {
      return { status: 'unplaceable', reason: 'Geen enkele combinatie van dagen plaatst alle sessies binnen de harde beschikbaarheidsgrenzen (bevestigd na verbrede zoekopdracht).', confirmedBy: 'exhaustive-search' };
    } else {
      const feasible = hasFeasibleHardPlacement(toPlace, hardValidDatesProvider);
      if (!feasible) {
        return { status: 'unplaceable', reason: 'Geen enkele combinatie van dagen plaatst alle sessies binnen de harde beschikbaarheidsgrenzen (bevestigd door een zuivere haalbaarheidscheck).', confirmedBy: 'feasibility-check' };
      }
      return { status: 'search-limited', reason: 'Er bestaat een hard-geldige plaatsing, maar binnen de zoekopdracht is geen bruikbare complete plaatsing gevonden.' };
    }
  }

  const example = preferredWeek(toPlace, hardValidDatesProvider);
  if (example) {
    const asShown = toWeekPlacementCandidate(example, toPlace, fixedExistingSessions, templateById, recentLogs, sessionPriorityWeightById, pairingHints);
    if (!isCompromised(asShown) && asShown.totalCost <= candidates[0].totalCost + EXAMPLE_ROOM + EPS) {
      return { status: 'clean', bestFound: asShown, lowestCost: candidates[0].totalCost, alternatives: candidates.filter((c) => preferenceMisses(c.placements, preferred) > 0), searchWasTruncated: truncated };
    }
  }

  let best = candidates[0];
  let alternatives = candidates.slice(1);

  if (isCompromised(best) && truncated) {
    const wider = run(beamWidth * 2, branchFactor * 2);
    const widerOutcome = buildOutcome(wider, wider.branchCandidatesPruned || wider.beamCandidatesPruned);
    if (widerOutcome.candidates.length > 0 && widerOutcome.candidates[0].totalCost < best.totalCost) {
      best = widerOutcome.candidates[0];
      alternatives = widerOutcome.candidates.slice(1);
      truncated = widerOutcome.truncated;
    }
  }

  if (isCompromised(best)) {
    const reason = best.worstFinding
      ? `${findingSentence(best.worstFinding)} Een betere verdeling is er niet.`
      : 'De cumulatieve belasting van deze week bleef boven de gewenste drempel. Binnen de onderzochte opties is er geen betere verdeling.';
    return { status: 'compromised', bestFound: best, alternatives, compromisedReason: reason, searchWasTruncated: truncated };
  }

  return { status: 'clean', bestFound: best, alternatives, searchWasTruncated: truncated };
}

/** Turns the complete weeks that were not chosen into the alternatives of a proposal. */
export function weekCandidatesToAlternatives(
  alternatives: WeekPlacementCandidate[],
  templateFor: (sessionOrDraft: string) => SessionTemplate | undefined,
  weekStartDate: string,
): PlanChangeAlternative[] {
  return alternatives.map((candidate, i) => {
    const changes: PlanChangeItem[] = candidate.placements.map((p) => {
      const template = templateFor(p.sessionOrDraft);
      return {
        action: 'add',
        newSessionDraft: template ? { templateId: template.id, scheduledDate: p.date, weekStartDate } : undefined,
        reason: 'Alternatieve plaatsing uit de zoekstrategie, niet gekozen als beste optie.',
      };
    });
    const consequences = candidate.worstFinding
      ? findingSentence(candidate.worstFinding)
      : `Totale cost ${candidate.totalCost.toFixed(2)}.`;
    return { label: `Alternatief ${i + 1}`, changes, consequences };
  });
}
