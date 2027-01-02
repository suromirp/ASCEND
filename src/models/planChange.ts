// A proposal to change the plan. Stored proposals are the append-only record of what was shown and what you answered.

import type { TrainingGoal } from './goals';
import type { ForgeAdd, MadeShort, MergedInto, PlannedSession, RowMarks } from './training';
import type { PlannedLeaveMark } from './leave';
import type { Program } from './program';
import type { StrengthProgramStrategy } from './strengthProgram';

type PlanChangeAction = 'keep' | 'add' | 'move' | 'swap' | 'reduce' | 'replace' | 'remove';

export interface PlanChangeItem {
  /** Absent for an 'add' of a new row. An 'add' with it brings that skipped row back on the plan. */
  plannedSessionId?: string;
  action: PlanChangeAction;
  fromDate?: string;
  toDate?: string;
  newPrescriptionId?: string;
  /** Only for 'add'. */
  newSessionDraft?: { templateId: string; scheduledDate: string; weekStartDate: string };
  /**
   * Only for 'swap': the session this one changes dates with. A swap is always two items that name each other, each
   * with its own `toDate`.
   */
  pairedWithSessionId?: string;
  /**
   * Only for 'add': the session that a 'remove' in the same list takes off. They belong together: letting go of the
   * add drops the remove too, or the week loses a training (`withoutOrphanedRemovals`). applyPlanChangeItems never
   * reads it.
   */
  replacesSessionId?: string;
  /**
   * 'move': the fixed length at the new date. 'add': the length of the new session. 'keep' with `restore`: the short
   * length it has now; another length makes the item stale.
   */
  plannedMinutes?: number;
  /** Only for 'move' with `restore` and for 'add': this length is the short version, and what it was. */
  madeShort?: MadeShort;
  /** For 'move' and 'add': the marks of the planning on the row, all of them. Absent leaves the row its own. */
  marks?: RowMarks;
  /**
   * 'move': the session goes back to how it stood, without a lock and without a fixed length.
   * - 'add' or 'remove': the layout of the system itself, so no lock either.
   * - 'keep' with `leave: null`: a training you moved keeps its day and lock, and loses the length the period gave
   * it.
   */
  restore?: boolean;
  /** Only for 'keep': a race made the session lighter and no longer stands near it, so it is again `templateId` with `plannedMinutes`. Your day and lock stay. */
  easeBack?: boolean;
  /**
   * The minutes before and after as Week shows them, for the record and the text only. applyPlanChangeItems never
   * reads them.
   */
  fromMinutes?: number;
  toMinutes?: number;
  /** Only for 'move': the session becomes this training, on its new day or on its own. */
  templateId?: string;
  /**
   * Only for 'remove': the row disappears instead of becoming skipped. Only for a session a period placed itself,
   * which must not count as not done. Never on a logged or past session.
   */
  discard?: boolean;
  /** Which sessions share the date, for the record only. applyPlanChangeItems never reads it. */
  coPlacedWithSessionIds?: string[];
  /**
   * The mark of the period that caused this item, so removing the period can put the session back. `null` clears an
   * earlier mark.
   */
  leave?: PlannedLeaveMark | null;
  /**
   * A copy of its own, because a TrainingPrescription is replaced at the next run and would take the reason with it.
   * `generatedBy` is an ordered list that ends in the deciding rule.
   */
  reason?: string;
  generatedBy?: string[];
  /**
   * Merging, only with 'keep': the row keeps its day and gets `forgeAdd` (the host) or `mergedInto` (the missed
   * guest). Plan, not history.
   */
  forgeAdd?: ForgeAdd;
  mergedInto?: MergedInto;
}

export type EngineEvent =
  | 'goal_created' | 'goal_changed' | 'goal_removed' | 'goal_paused'
  // Closed with its result, its recovery and what comes next.
  | 'goal_closed'
  | 'strategy_changed' | 'goal_priority_changed'
  | 'session_completed' | 'session_skipped' | 'session_moved' | 'no_time_today'
  | 'injury_added' | 'injury_resolved'
  | 'availability_changed' | 'new_training_data'
  // Without a goal: a direction chosen or changed, and the choice after a wave.
  | 'direction_changed' | 'wave_review'
  // A strength block started or changed. 'strategy_changed' is about TrainingStrategyProfile instead.
  | 'strength_program_changed'
  // The planner found a pattern that is probably not intended, such as several rest days in a row, and proposes a
  // fix. Never applied by itself.
  | 'schedule_anomaly_detected'
  // The sessions of the week apart from strength were decided from progression and volume. 'new_training_data' is the
  // adaptive replanner.
  | 'weekly_prescription_computed'
  | 'illness_reported' | 'illness_resolved'
  // The week check put right what the system itself planned.
  | 'plan_check'
  // A period of free days, a holiday or a trek.
  | 'leave_added' | 'leave_removed'
  // A quieter start after a break.
  | 'reentry_planned'
  // Only the note of a period changed, not the planning.
  | 'leave_note'
  // A rest week trained through or put back, or a week repeated or the repeat taken back.
  | 'week_load_changed'
  // A training made longer so that the drive to real hills pays off.
  | 'place_longer'
  // A missed strength training merged with another one of the same week.
  | 'sessions_merged'
  // Sets of a missed strength training added to a later one of the same week.
  | 'sets_topped_up'
  // A week that goes wrong kept only what matters most; the rest lapses without counting as missed.
  | 'week_floor';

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
  /**
   * On the record of an undo: the proposal it reverted. The original stays untouched, readers skip what was reverted.
   */
  revertsProposalId?: string;
  /** The period the proposal is about. Older proposals lack it; then the marks on the items tell it. */
  leavePeriodId?: string;
  /**
   * When an old proposal was summarised, and how many changes it had. It keeps id, kind, title, date and answer; an
   * accepted one also keeps what it took off the plan.
   */
  summarizedAt?: string;
  changeCount?: number;
}

/**
 * The last change on the calendar, in memory only, to show it and to undo it. The lasting record is the
 * PlanChangeProposal.
 */
/**
 * An accepted Krachtblok as it was before and after the write. Undo needs the blocks unchanged; of the settings it
 * puts back only what is still as Akkoord wrote it. In memory only.
 */
export interface BlockUndo {
  strategiesBefore: StrengthProgramStrategy[];
  strategiesAfter: StrengthProgramStrategy[];
  /** `settings.strengthModel` before and after; its shape belongs to the engine. */
  modelBefore?: object;
  modelAfter?: object;
  /** "Nu al laten ingaan" on top of it: its own record in the change log, which undo reverts too. */
  placedNow?: { id: string; lines: string[] };
  /**
   * The block's own record in the change log when its notice became one with that of a goal stored in the same
   * Akkoord: undo reverts it too.
   */
  joined?: { id: string; trigger: EngineEvent; title: string; lines: string[] };
}

export interface RecentPlanChange {
  id: string;
  trigger: EngineEvent;
  title: string;
  lines: string[];
  /** One line for the notice; without it the notice gives the number of lines. */
  summary?: string;
  why: string;
  /** The touched rows as they were. */
  before: PlannedSession[];
  /** The rows this change created. */
  addedIds: string[];
  /**
   * Settings and engine config from before the change that caused it. Undo puts them back too, so plan and setting
   * stay in step.
   */
  settingsBefore?: Record<string, unknown>;
  configBefore?: Record<string, unknown>;
  /** Goals from before the change, and goals it added: undo puts back the first and removes the second. */
  goalsBefore?: TrainingGoal[];
  goalsAdded?: string[];
  /** The program from before a rest week or a repeated week was changed. */
  programBefore?: Program;
  /**
   * The program as the change left it. Undo puts `programBefore` back only while the stored program is still this
   * one, else PLAN_UNDO_STALE.
   */
  programAfter?: Program;
  /** The strength block from before a new direction moved it. */
  strategiesBefore?: StrengthProgramStrategy[];
  /** An accepted Krachtblok: undo puts back the block and the choices with the planning. */
  blockUndo?: BlockUndo;
  /** The coach advice this change came from: undo brings it back. */
  adviceId?: string;
  /** The other questions that the same answer settled: undo opens these again too. */
  alsoAnswered?: string[];
  /** Logs made by hand that took over the numbers of the watch: undo gives their own numbers back. */
  alignedLogIds?: string[];
  /** Logs linked to a planned training after Akkoord: undo removes only that reference. */
  linkedLogIds?: string[];
  /** The two rows as the swap wrote them. Undo puts them back only while they are still the same. */
  swapAfter?: PlannedSession[];
  /** The row as "Andere soort" wrote it. Undo puts it back only while it is still the same. */
  kindAfter?: PlannedSession;
  /** What replanning the week wrote and removed. Undo puts the week back only while those rows are still the same. */
  replan?: { written: PlannedSession[]; removedIds: string[] };
  /**
   * The rows as read right after writing. Undo needs them unchanged and not logged. An id from `before` or `addedIds`
   * that is missing here was removed by the change. In memory only.
   */
  written?: PlannedSession[];
  /** An action that failed: the notice says so and offers no undo. */
  failed?: true;
  /**
   * Records of the week check whose notice joined this one. Undo writes a reverting record for each, or the Logboek
   * and Week keep showing them. In memory only.
   */
  alsoReverts?: string[];
  /**
   * Per record of `alsoReverts` the lines of that round, so its reverting record names only what that round did. In
   * memory only.
   */
  alsoRevertLines?: Record<string, string[]>;
  createdAt: string;
}
