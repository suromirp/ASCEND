// What the live screens of a goal share (run/RunGoalScreen.tsx, trek/TrekGoalScreen.tsx): the goal as you are choosing it,
// the proposal that follows every choice, the questions the plan asks, and Akkoord. Nothing is stored before Akkoord.
// GoalStage.tsx draws it.

import { useId, useState } from 'react';
import { applyGoalEdit, buildGoalDraft, draftProblems, kindOfTile, suggestPriority, type AddTileId } from '../../../engine/goals/goalDraft';
import { hasRoom } from '../../../engine/goals/goalConflicts';
import { goalTiming } from '../../../engine/goals/goalRoute';
import { afterAgreeLine } from '../../../engine/goals/runGoalView';
import { effectivePriority, PRIORITY_NAME } from '../../../engine/goals/goalLabels';
import { startsCalm, type StartAnswer } from '../../../engine/planning/beginnerQuestion';
import { changeCounts } from '../../../engine/planning/changeCounts';
import type { GoalDetails, GoalKindId, GoalPriority, TrainingGoal } from '../../../models/goals';
import { useAppData } from '../../../state/AppDataContext';
import type { HorizonChangeInput } from '../../../storage/planning/horizonPlan';
import { ladderText } from '../../../text/ladder';
import { runGoalText } from '../../../text/runGoal';
import { daysBetween, todayISO } from '../../../utils/dates';
import { makeId } from '../../../utils/id';
import { useSheetClose } from '../../../utils/useSheetClose';
import { FAILED_NOTE, outcomeNote, PROPOSAL_MS, TOO_SLOW_NOTE, type RaceAnswer } from '../horizonOutcome';
import { clashAsks, clashKey, clashLines, liveGoalPlan, raceIds, type ClashAnswer } from './goalPlan';
import { useLiveProposal } from './useLiveProposal';

export interface GoalScreenProps {
  /** The goal to change. Without it this is a new goal. */
  goal?: TrainingGoal;
  initialDetails?: GoalDetails;
  /** The goal with the milestones, which is always Top. */
  mainGoalId?: string;
  /** Whether a goal with a day waits for the beginner question (engine/planning/beginnerQuestion.ts#goalNeedsAnswer). */
  asksBeginner: (kind: GoalKindId, dated: boolean) => boolean;
  /** The change as the planning gets it. `beginner` only when it was asked. */
  inputFor: (next: TrainingGoal, beginner: boolean | undefined) => HorizonChangeInput;
  onBack?: () => void;
  /** After Akkoord, or with what "Liever niet" means. */
  onDone: (note: string) => void;
  declined: string;
  onClose: () => void;
}

/** The rows every goal has. */
export type SharedRow = 'beginner' | 'when' | 'importance' | 'name';

interface Choices {
  tile: AddTileId;
  details: GoalDetails;
  /** The answers of the goal before you changed anything. */
  was: GoalDetails | undefined;
  /** A required answer that was empty in these does not stop you when it is empty now. */
  mayStayEmpty: GoalDetails | undefined;
  /** The day a new goal opens on. It follows your other answers until you pick a day yourself. */
  firstDay: (details: GoalDetails, today: string, isClear: (day: string) => boolean) => string;
  /** What else is wrong with what you typed. */
  problems?: string[];
  /** The last touch on a goal that you change. */
  finish?: (edited: TrainingGoal) => TrainingGoal;
  /** A goal that needs no day: the proposal is shown without one. */
  dateless?: boolean;
  /** Something beside the goal changes with Akkoord, so a goal you left as it was can still be agreed. */
  alsoChanges?: boolean;
  /**
   * What Akkoord stores after the goal, with the id of the goal's change. `stay` keeps the screen open on a sentence,
   * and is only for an outcome that left nothing of this Akkoord stored. `close` closes it with that sentence, also
   * when the goal is stored and the rest is not: a screen that stayed would offer to add the same goal again.
   */
  then?: (changeId: string) => Promise<{ stay: string } | { close: string } | undefined>;
  /** The sentence when the goal was stored late or half, so that what `then` does was not done. */
  thenSkipped?: string;
}

export type GoalScreen<Row extends string> = ReturnType<typeof useGoalScreen<Row>>;

/** One row of "Pas aan" is open at a time. */
export function rowOf<Row extends string>(s: GoalScreen<Row>, key: Row | SharedRow) {
  return { open: s.open === key, onToggle: () => s.setOpen(s.open === key ? undefined : key) };
}

export function useGoalScreen<Row extends string = never>(props: GoalScreenProps, { tile, details, was, mayStayEmpty, firstDay, problems: typed = [], finish = (g) => g, dateless = false, alsoChanges = false, then, thenSkipped }: Choices) {
  const { goal, mainGoalId, asksBeginner, inputFor, onDone, declined, onClose } = props;
  const { trainingGoals, planHorizonChange, applyHorizonPlan } = useAppData();
  const { bar } = runGoalText;
  const today = todayISO();
  const isPast = !!goal && goalTiming(goal, today).state === 'past';
  const [id] = useState(() => goal?.id ?? makeId('goal'));
  const [pickedDate, setDate] = useState<string | undefined>(goal ? goal.targetDate ?? '' : undefined);
  const [name, setName] = useState(goal?.name ?? '');
  const [picked, setPicked] = useState<GoalPriority | undefined>();
  const [start, setStart] = useState<StartAnswer | undefined>();
  const beginner = start && startsCalm(start);
  const [races, setRaces] = useState<{ ids: string; answer: RaceAnswer } | undefined>();
  const [clashAnswer, setClashAnswer] = useState<{ about: string; answer: ClashAnswer } | undefined>();
  const [open, setOpen] = useState<Row | SharedRow | undefined>(goal && (!goal.targetDate || isPast) ? 'when' : undefined);
  const [saving, setSaving] = useState(false);
  const [alert, setAlert] = useState<string | undefined>();
  const { closing, requestClose } = useSheetClose(onClose, 200, () => !saving);

  // While Akkoord is stored the goal is already among the others. Its own place and label then stay what you saw.
  const [heldAsks, setHeldAsks] = useState<boolean | undefined>();
  const live = trainingGoals.filter((g) => g.status !== 'archived' && g.id !== id);
  const suggested = (day: string | undefined) => suggestPriority(live, day, mainGoalId, { tile, details });
  const newGoal = (day: string | undefined, now: string, label: GoalPriority) => buildGoalDraft({ id, now, tile, details, date: day, name, priority: label, order: live.reduce((m, g, i) => Math.max(m, (g.order ?? i) + 1), 0) });
  // With the suggested label, so that choosing another one never moves the day.
  const hasRoomOn = (day: string) => hasRoom(newGoal(day, '', suggested(day)), live, mainGoalId, today);
  // First a day with room for a build-up. A trek beside another one never has it, and then any free day will do.
  const builds = (day: string) => suggested(day) !== 'verkenning' && hasRoomOn(day);
  const opensOn = () => { const day = firstDay(details, today, builds); return builds(day) ? day : firstDay(details, today, hasRoomOn); };
  const date = pickedDate ?? opensOn();
  const dateValue = date || undefined;
  const priority = picked ?? suggested(dateValue);
  // A goal behind you that keeps its date brings no training.
  const staysPast = isPast && date === goal?.targetDate;
  const asks = heldAsks ?? (!staysPast && asksBeginner(kindOfTile(tile, details), !!dateValue));
  const answer = asks ? beginner : undefined;
  const waitsForAnswer = asks && beginner === undefined;
  const problems = [
    ...(waitsForAnswer ? [ladderText.ask.missing] : []),
    ...draftProblems(tile, details, dateValue, today, goal?.targetDate, mayStayEmpty),
    ...typed,
  ];

  const draftAt = (now: string) => (goal
    ? finish(applyGoalEdit(goal, { tile, details, date: dateValue, name, now }))
    : newGoal(dateValue, now, priority));
  const draft = draftAt('');
  const key = problems.length > 0 ? undefined : JSON.stringify([draft, answer, races, clashAnswer]);
  const proposal = useLiveProposal(key, () => {
    const next = draftAt(new Date().toISOString());
    return liveGoalPlan(inputFor(next, answer), (input) => planHorizonChange(input, { roadTo: next.id }), { races, clash: clashAnswer });
  }, { ms: PROPOSAL_MS, note: TOO_SLOW_NOTE });
  const { fresh, problem } = proposal;
  // Before the beginner question is answered nothing is promised.
  const shown = waitsForAnswer || (!dateValue && !dateless) ? undefined : proposal.value;
  const plan = shown?.plan;
  const waitsForRaces = fresh && !!shown?.races && !shown.answered;
  const conflicts = shown?.conflicts ?? [];
  const clashOpen = !shown?.settled && clashAsks(conflicts);
  const waitsForClash = fresh && clashOpen;
  const clashAbout = clashKey(conflicts);
  const answeredClash = clashAnswer?.about === clashAbout ? clashAnswer.answer : undefined;
  const questionId = useId();
  const stored = plan?.input.goals?.find((g) => g.id === id);

  const unchanged = !!goal && answer === undefined && !races && !answeredClash && JSON.stringify([details, date, name]) === JSON.stringify([was, goal.targetDate ?? '', goal.name]);
  const clash = clashLines(conflicts);
  // The hikes of a beginner are in neither the trainings nor the lengths, only in this line.
  const notes = plan ? [...(plan.hikes ? [plan.hikes] : []), ...plan.notes.filter((n) => !clash.includes(n))] : [];
  const moves = !!plan && !unchanged && (plan.trainings.length > 0 || plan.lengths.length > 0 || notes.length > 0);

  const otherRows = plan?.otherHikes?.rows ?? [];
  const otherIds = new Set(otherRows.map((r) => r.id));
  const onlyHikes = !!plan && otherRows.length > 0 && plan.trainings.length === 0 && (plan.lengthRows ?? []).every((r) => otherIds.has(r.id));

  const change = () => setAlert(undefined);

  async function agree() {
    if (!plan || !fresh || waitsForRaces || waitsForClash || saving) return;
    setSaving(true);
    setHeldAsks(asks);
    setPicked(priority);
    setDate(date);
    setAlert(undefined);
    const status = await applyHorizonPlan(plan).catch(() => 'failed' as const);
    // The rest of this Akkoord only follows a goal that is stored for certain.
    const after = then && (status === 'applied' || status === 'unchanged') ? await then(plan.proposal.id).catch(() => ({ close: thenSkipped ?? FAILED_NOTE })) : undefined;
    setSaving(false);
    if (after && 'stay' in after) {
      setHeldAsks(undefined);
      setPicked(picked);
      setDate(pickedDate);
      setAlert(after.stay);
      proposal.again();
      return;
    }
    if (after || (then && thenSkipped && (status === 'pending' || status === 'partial'))) {
      onDone(after ? after.close : `${outcomeNote(plan, status)} ${thenSkipped}`);
      requestClose();
      return;
    }
    if (status === 'failed' || status === 'stale') {
      setHeldAsks(undefined);
      setPicked(picked);
      setDate(pickedDate);
    }
    if (status === 'failed') setAlert(FAILED_NOTE);
    else if (status === 'stale') {
      setAlert(bar.stale);
      proposal.again();
    } else {
      // Another pack reaches the hikes without moving anything, so the planning calls that unchanged.
      onDone(status === 'unchanged' && onlyHikes ? bar.hikesStored : outcomeNote(plan, status));
      requestClose();
    }
  }

  const line = problems[0] ?? (!fresh || !plan ? bar.working : waitsForRaces ? bar.races : unchanged && !alsoChanges ? (staysPast ? bar.newDay : bar.same) : waitsForClash ? bar.clash : afterAgreeLine(changeCounts(plan.trainings.filter((c) => !plan.unseen?.includes(c.plannedSessionId ?? '')), [...(plan.lengthRows ?? []), ...otherRows], today), { lengths: plan.lengths.length > 0 || !!plan.hikes, hikes: otherRows.length === 0 ? undefined : onlyHikes ? 'only' : 'too' }));

  return {
    goal, id, today, details, draft, stored, plan, fresh, shown, unchanged, notes, moves, clash, conflicts, clashOpen, answeredClash, questionId, closing, saving, line, isPast,
    /** Something is still missing or wrong, so the last proposal is no longer about this goal. */
    blocked: problems.length > 0,
    date, dateValue, weeks: dateValue && dateValue >= today ? Math.ceil(daysBetween(today, dateValue) / 7) : undefined,
    waitsForAnswer, waitsForRaces, answer, start, open, setOpen,
    name: goal && name === goal.name ? draft.name : name,
    /** Undefined for a goal that exists: its label is on its own sheet. After a proposal it is the one the plan stores. */
    priority: goal ? undefined : fresh && stored?.priority ? stored.priority : priority,
    /** Why the label waits or differs from yours: another goal is close. */
    clashNote: clashOpen ? runGoalText.clash.ask : shown?.settled === 'advice' && stored?.priority && stored.priority !== priority ? runGoalText.clash.lowered(PRIORITY_NAME[stored.priority]) : undefined,
    /** A goal in the question about two goals, by its own label. */
    conflictGoal: (goalId: string) => {
      const other = live.find((g) => g.id === goalId) ?? draft;
      return { name: other.name, priority: effectivePriority(other, mainGoalId) };
    },
    /** The question that Akkoord waits for stands at the top, and that may be out of view. */
    toQuestion: () => {
      const question = document.getElementById(questionId);
      question?.scrollIntoView({ block: 'start' });
      question?.focus({ preventScroll: true });
    },
    alert: problems.length === 0 ? problem ?? alert : undefined,
    failed: !!problem && problems.length === 0,
    canAgree: problems.length === 0 && fresh && !waitsForRaces && !waitsForClash && (!unchanged || alsoChanges) && !saving,
    agree: () => void agree(),
    again: proposal.again,
    decline: () => { onDone(declined); requestClose(); },
    requestClose,
    change,
    pickDate: (d: string) => { change(); setDate(d); },
    pickName: (n: string) => { change(); setName(n); },
    pickPriority: (p: GoalPriority) => { change(); setClashAnswer(undefined); setPicked(p); },
    pickStart: (picked: StartAnswer) => { change(); setStart(picked); },
    pickClash: (choice: ClashAnswer) => { change(); setClashAnswer({ about: clashAbout, answer: choice }); },
    pickRaces: (choice: RaceAnswer) => { change(); setRaces({ ids: raceIds(shown?.races ?? []), answer: choice }); },
  };
}
