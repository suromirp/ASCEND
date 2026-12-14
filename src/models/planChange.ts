// ASCEND — Plan Change Proposal / Goal Activation domain models (Technical
// Architecture v0.3.1 REVISED, Phase 5, review points 9 and 11).
//
// This IS the locked architecture's own audit-trail concept — the Storage
// plan names `planChangeProposals` directly ("Audit trail of shown
// proposals + resolution"). A differently-named/shaped `PlanRevision`
// entity was sketched only in this project's own SECONDARY, non-
// authoritative v0.3.3 self-authored patch — explicitly marked there as
// "recommended... not something this patch mandates," and never promoted
// to locked status. Persisting `PlanChangeProposal` (storage/database.ts's
// `PlanChangeProposalsRepo`, Phase 6) is a deliberate choice to use the
// PRIMARY document's own vocabulary, not a `PlanRevision` gap.

import type { TrainingGoal } from './goals';
import type { ForgeAdd, MergedInto, PlannedSession } from './training';
import type { CapabilityGap, PreparationTarget } from './capability';
import type { FeasibilityAssessment } from './feasibility';
import type { PlannedLeaveMark } from './leave';
import type { Program } from './program';
import type { StrengthProgramStrategy } from './strengthProgram';

type PlanChangeAction = 'keep' | 'add' | 'move' | 'swap' | 'reduce' | 'replace' | 'remove';

export interface PlanChangeItem {
  // Absent for an 'add' of a new row. An 'add' that names a skipped row brings
  // that row itself back on the plan (a session a period had let go).
  plannedSessionId?: string;
  action: PlanChangeAction;
  fromDate?: string;
  toDate?: string;
  newPrescriptionId?: string;
  newSessionDraft?: { templateId: string; scheduledDate: string; weekStartDate: string }; // 'add' only
  // 'swap' only — the other PlannedSession's id this item exchanges dates
  // with. A bare 'swap' with no partner is structurally meaningless (one
  // PlanChangeItem alone can't express "with what"); a genuine swap is
  // always two items, each naming the other via this field, each carrying
  // its own new toDate (the partner's original date).
  pairedWithSessionId?: string;
  // 'add' only: this new row takes the place of the session a 'remove' in the
  // same list takes off, on the same day and in the same week (the fallback of
  // engine/weekReconciliation.ts when a week has no free day). The two go
  // together: when the add is let go, the remove goes too, or the week loses a
  // training without a replacement (engine/weeklyPrescriptionDiff.ts
  // #withoutOrphanedRemovals). Never read by applyPlanChangeItems. Optional, additive.
  replacesSessionId?: string;
  // 'move': the session gets this fixed length at its new date. 'add': the new session's length.
  // 'keep' with `restore`: the short length it has now; another length makes the item stale.
  plannedMinutes?: number;
  // 'move' only: the session goes back to how it stood by itself (a tocht
  // changed back or removed). It is not fixed in place and its length is not
  // fixed either: the phase decides again, like the restore path does.
  // On an 'add' or 'remove': the system's own layout (a change of the goal
  // date or a planning setting, engine/horizonChange.ts): no lock either.
  // On a 'keep' with `leave: null`: a training you moved yourself keeps its day
  // and lock, and loses the length the period gave it (engine/leaveProposal.ts).
  restore?: boolean;
  // The minutes before and after, as Week shows them (engine/substitutions.ts#plannedMinutesOf): for the record and the
  // text only, never read by applyPlanChangeItems. On a change of duration or kind by the week check (the record of
  // a round, engine/repairAudit.ts) and in its proposal after a sport (engine/weekFixProposal.ts). Optional and
  // additive: an older proposal without them reads the same, so no migration step (storage/migrations.ts).
  fromMinutes?: number;
  toMinutes?: number;
  // 'move' only: the session becomes this training on its (new) day, like a
  // long run that becomes a mountain hike in Bergcapaciteit. Optional, additive.
  templateId?: string;
  // 'remove' only: the row goes off the plan entirely instead of becoming a
  // skipped row. Only for a session a period placed itself (a tochtdag) and
  // that goes with the period: it never was a training of yours, so nothing
  // is left behind that could count as not done. Never set on a logged or
  // past session (engine/leaveProposal.ts).
  discard?: boolean;
  // Groep C, Fase 8 — puur informatief veld, nooit gelezen door
  // applyPlanChangeItems, alleen voor UI/audit: welke andere sessie(s) op
  // dezelfde datum staan als deze PAIR-plaatsing. Meervoud (niet
  // coPlacedWithSessionId: string) omdat het model meerdere sessies per
  // dag ondersteunt (Groep A) — een enkelvoudig ID zou stilzwijgend
  // informatie laten vallen zodra een derde sessie dezelfde dag deelt.
  coPlacedWithSessionIds?: string[];
  // A period of free days or a holiday (models/leave.ts) caused this item:
  // the mark goes on the session so removing the period can put it back.
  // `null` clears an earlier mark. Optional, additive.
  leave?: PlannedLeaveMark | null;
  // Why this specific item was proposed, and which engine/rule produced
  // it — captured HERE, not only on a referenced TrainingPrescription
  // (newPrescriptionId), because that row is deliberately NOT append-only
  // (storage/database.ts#TrainingPrescriptionsRepo keeps at most one
  // *current* prescription per session, deleting the previous one every
  // time the Adaptive Replanner re-runs). Without its own copy, a
  // PlanChangeProposal — meant to be a permanent, append-only audit
  // record — would silently lose exactly the "why"/"which rule version"
  // it exists to preserve the moment a later run supersedes that
  // prescription. generatedBy mirrors TrainingPrescription.generatedBy's
  // own shape: an ordered list ending in the deciding rule/ruleId.
  reason?: string;
  generatedBy?: string[];
  // Samenvoegen (I-382, engine/mergeProposal.ts), alleen met action 'keep': de rij houdt zijn dag en krijgt dit veld.
  // `forgeAdd` op de gastheer, `mergedInto` op de gemiste gast. Plan, geen historie; Ongedaan maken zet beide rijen terug.
  forgeAdd?: ForgeAdd;
  mergedInto?: MergedInto;
}

export type EngineEvent =
  | 'goal_created' | 'goal_changed' | 'goal_removed' | 'goal_paused'
  // Een doel afgesloten met zijn uitslag, herstel en wat daarna komt (engine/goalClosing.ts).
  | 'goal_closed'
  | 'strategy_changed' | 'goal_priority_changed'
  | 'session_completed' | 'session_skipped' | 'session_moved' | 'no_time_today'
  | 'injury_added' | 'injury_resolved'
  | 'availability_changed' | 'new_training_data'
  // Zonder doel (docs/visie/Zonder doel.md, 3.5): een richting gekozen of gewijzigd, en de keuze
  // na een golf.
  | 'direction_changed' | 'wave_review'
  // Phase 8 — a StrengthProgramStrategy was started or changed, and the
  // forecast-range strength placement was reconciled against it
  // (engine/strengthScheduling.ts). Distinct from 'strategy_changed'
  // (TrainingStrategyProfile — progression style/guardrails), which is an
  // unrelated, pre-existing concept.
  | 'strength_program_changed'
  // engine/scheduleAnomalies.ts found a mechanical scheduling pattern
  // (e.g. multiple rest days in a row) unlikely to be intentional and
  // proposed a concrete fix — always user-reviewed via the same confirm
  // flow as every other PlanChangeProposal, never auto-applied.
  | 'schedule_anomaly_detected'
  // Weekly Prescription Builder (engine/weeklyPrescriptionEngine.ts) decided
  // this week's non-strength session count/volume/decision composition and
  // reconciled it via the shared engine/weekReconciliation.ts against
  // existing forecast-zone PlannedSessions. Distinct from
  // 'new_training_data' (the existing Adaptive Replanner's own trigger,
  // engine/adaptiveReplanner.ts) — that pass now only handles the
  // availability cascade; this is the progression/volume-driven pass for
  // cardio/hiking, see engine/weeklyPrescriptionEngine.ts's own header for
  // why the two were split apart.
  | 'weekly_prescription_computed'
  // Ziek gemeld / weer beter (engine/illness.ts).
  | 'illness_reported' | 'illness_resolved'
  // The week check (engine/weekValidator.ts) put right what the system
  // itself planned.
  | 'plan_check'
  // A period of free days, a holiday or a trek was added or removed
  // (engine/leaveProposal.ts).
  | 'leave_added' | 'leave_removed'
  // Rustiger instap na een pauze (engine/reentry.ts).
  | 'reentry_planned'
  // Only the note of a period changed: the planning did not (engine/leaveEdit.ts).
  | 'leave_note'
  // A rest week trained through or put back, a week repeated or the repeat
  // taken back (engine/weekLoadChange.ts). Additive: older data never has it.
  | 'week_load_changed'
  // Een training langer gemaakt zodat de rit naar echte heuvels loont (engine/longerForDrive.ts, I-185). Additive.
  | 'place_longer'
  // Een gemiste krachttraining samengevoegd met een andere van dezelfde week (I-382, engine/mergeProposal.ts).
  | 'sessions_merged'
  // Sets van een gemiste krachttraining bijgevuld in een latere van dezelfde week (I-387, engine/topUpProposal.ts).
  | 'sets_topped_up';

export interface PlanChangeAlternative {
  label: string;
  changes: PlanChangeItem[];
  consequences: string;
}

export interface PlanChangeProposal {
  id: string;
  trigger: EngineEvent;
  issue: string;
  changes: PlanChangeItem[];
  alternatives: PlanChangeAlternative[];
  consequences: string;
  explanation: string;
  createdAt: string;
  resolvedAt?: string;
  resolution?: 'accepted' | 'rejected';
  // Fase 2/3 — set on the audit record written when the user pressed
  // "ongedaan maken": the id of the proposal it reverted. The original
  // record stays untouched (append-only); readers skip what was reverted.
  revertsProposalId?: string;
  // A proposal of a free period or tocht (engine/leaveProposal.ts): which
  // period it is about. Older stored proposals do not have it; then the marks
  // on its items say it (engine/leaveStrays.ts).
  leavePeriodId?: string;
  // Samengevat na een paar maanden (engine/proposalTidy.ts): het moment daarvan, en hoeveel
  // wijzigingen het voorstel had. Een samengevat voorstel houdt id, soort, titel, datum en
  // uitslag; van een aangenomen voorstel ook wat het uit de planning haalde. Optional, additive.
  summarizedAt?: string;
  changeCount?: number;
}

export interface GoalActivationPlan {
  id: string;
  goalDraft: TrainingGoal; // normalized, not yet persisted
  preparationTargets: PreparationTarget[];
  gaps: CapabilityGap[];
  feasibility: FeasibilityAssessment;
  strategyOptions: { label: string; description: string }[];
  chosenStrategy?: string;
  committedWeekChanges: PlanChangeProposal; // current + next week
  forecastChanges: PlanChangeProposal; // week +2 onward, summary-level
  consequences: string;
  computedAt: string;
  inputStateHash: string; // detects "something changed since preview was shown"
}

// Fase 2 feedback pattern — the last change ASCEND applied to the
// calendar, kept just long enough to show it and offer "ongedaan maken".
// Never persisted: undo is a moment-of-change action, the permanent record
// is the PlanChangeProposal audit trail.
export interface RecentPlanChange {
  id: string;
  trigger: EngineEvent;
  title: string;
  lines: string[];
  // One line for the notice itself; without it: the number of lines.
  summary?: string;
  why: string;
  before: PlannedSession[]; // touched rows exactly as they were
  addedIds: string[]; // rows this change created
  // Settings / engine config exactly as they were before the change that
  // caused it (a sport switched off, an illness reported). Undo puts these
  // back too, so the planning and the setting never drift apart.
  settingsBefore?: Record<string, unknown>;
  configBefore?: Record<string, unknown>;
  // Goals exactly as they were before a change of the goal (another date,
  // archived), and goals the change added: undo puts them back or removes them.
  goalsBefore?: TrainingGoal[];
  goalsAdded?: string[];
  // The program exactly as it was before a rest week or a repeated week was
  // changed (engine/weekLoadChange.ts): undo puts it back too.
  programBefore?: Program;
  // The program as the change left it: undo puts programBefore back only while the stored program is still exactly
  // this one, else PLAN_UNDO_STALE (I-306b, storage/undoPlanChange.ts).
  programAfter?: Program;
  // The strength block as it was before a new direction moved it along with the week.
  strategiesBefore?: StrengthProgramStrategy[];
  // The coach advice this change came from: undo brings the advice back.
  adviceId?: string;
  // Typed-in trainings that took over the watch's numbers (engine/watchAlign.ts):
  // undo gives their hand-made numbers back. Not part of the plan itself.
  alignedLogIds?: string[];
  // Logs die na Akkoord aan een geplande training werden gekoppeld (engine/missedTraining.ts):
  // undo haalt alleen die verwijzing weer weg. Not part of the plan itself.
  linkedLogIds?: string[];
  // Een ruil (engine/weekSwap.ts): de twee rijen zoals de ruil ze schreef. Ongedaan maken zet ze alleen
  // terug als ze nog precies zo zijn (storage/weekSwap.ts#undoSwap).
  swapAfter?: PlannedSession[];
  // Andere soort (engine/kindChoice.ts): de rij zoals de keuze hem schreef. Ongedaan maken zet hem alleen terug als hij
  // nog precies zo is (storage/kindChange.ts#undoKindChange).
  kindAfter?: PlannedSession;
  // Week opnieuw plannen (engine/replanWeek.ts): de rijen zoals het schreef en wat eraf ging. Ongedaan maken
  // zet de week alleen terug als die rijen nog precies zo zijn (storage/weekReplan.ts#undoWeekReplan).
  replan?: { written: PlannedSession[]; removedIds: string[] };
  // De rijen zoals de wijziging ze achterliet, direct na het schrijven gelezen (storage/undoPlanChange.ts#snapshotWritten).
  // Ongedaan maken zet alleen terug als ze nog precies zo zijn en niet gelogd (engine/undoGuard.ts). Een id uit before
  // of addedIds dat er niet in staat, haalde de wijziging weg. Alleen in het geheugen, nooit bewaard.
  written?: PlannedSession[];
  // Een handeling die niet lukte: de melding zegt dat, zonder Ongedaan maken (before is leeg).
  failed?: true;
  // De records van de weekcontrole (plan_check) waarvan de melding zich bij deze voegde: ongedaan maken schrijft
  // ook voor elk daarvan een terugdraairecord, zodat het Logboek en Week ze niet meer als gedaan tonen. Alleen in
  // het geheugen, nooit bewaard.
  alsoReverts?: string[];
  // Per record uit alsoReverts de regels van die ronde: het terugdraairecord noemt alleen wat die ronde deed, niet de
  // regels van de handeling zelf (I-155). Alleen in het geheugen, nooit bewaard.
  alsoRevertLines?: Record<string, string[]>;
  createdAt: string;
}
