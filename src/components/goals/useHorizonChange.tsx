import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { ImpactSheet } from '../planning/ImpactSheet';
import { HorizonSheet } from './HorizonSheet';
import { horizonAsk, storesAtOnce } from './horizonAsk';
import type { HorizonApplyStatus, HorizonPlan } from '../../storage/planning/horizonPlan';
import { BOTH_NOTE, FAILED_NOTE, followingAdvice, isStored, keepingBoth, outcomeNote, PROPOSAL_MS, TOO_SLOW_NOTE, withRaceAnswer } from './horizonOutcome';
import { askBeforeApplying, needsConfirmation } from '../../engine/planning/changeImpact';
import { formatWeekdayDayMonthNL, todayISO } from '../../utils/dates';
import { joinNL } from '../../utils/joinNL';
import type { AdviceRule } from '../../data/scheduleRules';
import type { FixedRaceDay } from '../../engine/goals/fixedRaceDays';
import { goalsText } from '../../text/goals';
import { withTimeout } from '../../utils/withTimeout';

// A goal or a planning setting that makes the planning pass run differently (horizonPlan.ts): calculate first, then
// the proposal with Akkoord or "Liever niet", and only then store. The planning never changes silently.

export interface HorizonProposeOptions {
  eyebrow: string;
  /**
   * 'always' is for a goal. 'setting' follows your choice at Wijzigingen: a small change is applied with a notice and
   * undo. 'lengths' counts another length as a change too. See horizonAsk.ts.
   */
  ask: 'always' | 'setting' | 'lengths';
  /** What "Liever niet" means here, in one sentence. */
  declined?: string;
  /** Called once the change is stored, also when nothing in the plan changed. */
  onStored?: () => void;
  /** Called on "Liever niet", so that a field with what you typed goes back to what is stored. */
  onDeclined?: () => void;
  /**
   * Always show the proposal, also when the pass itself moves nothing: what changes is then in the lines of the
   * proposal.
   */
  alwaysAsk?: boolean;
  /** The first plan: only the trainings of the first two weeks, without the days below. */
  trainingsOnly?: boolean;
  /** The heading above the notes, when they are not about what stays. */
  notesTitle?: string;
  /** The rule of the schedule the proposal rests on: it then says where the advice comes from. */
  rule?: AdviceRule;
  /** The heading above the lines with another length. */
  extraTitle?: string;
  /**
   * Akkoord was already given, so apply the plan at once with the notice and undo. Two goals in conflict, and other hikes
   * ahead, still show the proposal first.
   */
  direct?: boolean;
}

export function useHorizonChange(): {
  busy: boolean;
  note: string | null;
  clearNote: () => void;
  propose: (make: () => Promise<HorizonPlan | null>, options: HorizonProposeOptions) => Promise<void>;
  sheet: ReactNode;
} {
  const { applyHorizonPlan, planHorizonChange, plannedSessions, settings, recentChange } = useAppData();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // When the notice with "Ongedaan maken" goes, undone or dismissed, "Opgeslagen" goes too: after undo it is no
  // longer true.
  const hadChange = useRef(false);
  useEffect(() => {
    if (recentChange) hadChange.current = true;
    else if (hadChange.current) {
      hadChange.current = false;
      setNote(null);
    }
  }, [recentChange]);
  // `both` is the proposal for keeping two conflicting goals anyway (the quiet button "Toch allebei").
  const [pending, setPending] = useState<{ plan: HorizonPlan; options: HorizonProposeOptions; both?: HorizonPlan } | null>(null);

  // A race day you fixed whose goal goes: the answer comes before the proposal. Closing the sheet changes nothing.
  const [raceQuestion, setRaceQuestion] = useState<{ races: FixedRaceDay[]; eyebrow: string; answer: (choice: 'keep' | 'drop' | null) => void } | null>(null);

  async function askAboutRaces(races: FixedRaceDay[], eyebrow: string): Promise<'keep' | 'drop' | null> {
    setBusy(false);
    const choice = await new Promise<'keep' | 'drop' | null>((answer) => setRaceQuestion({ races, eyebrow, answer }));
    setRaceQuestion(null);
    setBusy(true);
    return choice;
  }

  const declinedNote = (options: HorizonProposeOptions) => {
    options.onDeclined?.();
    setNote(options.declined ?? 'Je keuze en je planning blijven zoals ze waren.');
  };

  async function apply(plan: HorizonPlan, options: HorizonProposeOptions) {
    // An Akkoord that finishes late still answers the advice.
    const status = await applyHorizonPlan(plan, { onLate: (late) => { if (isStored(late)) options.onStored?.(); } }).catch((): HorizonApplyStatus => 'failed');
    if (isStored(status)) options.onStored?.();
    setNote(outcomeNote(plan, status));
  }

  async function propose(make: () => Promise<HorizonPlan | null>, options: HorizonProposeOptions) {
    if (busy || raceQuestion) return;
    setBusy(true);
    setNote(null);
    try {
      const inTime = <T,>(job: Promise<T>) => withTimeout(job, PROPOSAL_MS, TOO_SLOW_NOTE);
      let plan = await inTime(make());
      if (!plan) return;
      if (plan.asksRaces) {
        const choice = await askAboutRaces(plan.asksRaces, options.eyebrow);
        if (!choice) {
          declinedNote(options);
          return;
        }
        plan = await inTime(withRaceAnswer(plan, choice, planHorizonChange));
      }
      // Two goals too close together (goalConflicts.ts): the proposal is what ASCEND suggests, a shorter taper or a
      // lower label. "Toch allebei" shows what happens when you keep the dates as you chose them.
      let both: HorizonPlan | undefined;
      if (plan.conflicts?.length) {
        both = await keepingBoth(plan, planHorizonChange);
        plan = await followingAdvice(plan, planHorizonChange);
        options = { ...options, alwaysAsk: true };
      }
      if (storesAtOnce({ direct: options.direct, choice: !!both, hikesChange: plan.hikesChange, besideYours: plan.besideYours })) {
        await apply(plan, options);
        return;
      }
      const items = plan.proposal.changes;
      const ask = horizonAsk({
        items: items.length,
        lengths: plan.lengths.length,
        ask: options.ask,
        alwaysAsk: options.alwaysAsk || plan.alwaysAsk,
        besideYours: plan.besideYours,
        // Only another length counts as a change in the weeks ahead, like a notice.
        settingAsks: () => (items.length > 0 ? askBeforeApplying(items, plannedSessions, todayISO(), settings.changeApplyMode) : needsConfirmation('notice', settings.changeApplyMode ?? 'auto_small')),
      });
      if (!ask) {
        await apply(plan, options);
        return;
      }
      setPending({ plan, options, both });
    } catch (err) {
      setNote(err instanceof Error ? err.message : FAILED_NOTE);
    } finally {
      setBusy(false);
    }
  }

  const raceDays = joinNL((raceQuestion?.races ?? []).map((r) => formatWeekdayDayMonthNL(r.date)));
  const sheet = raceQuestion ? (
    <ImpactSheet
      eyebrow={raceQuestion.eyebrow}
      title={raceQuestion.races.length === 1 ? goalsText.fixedRace.title(raceDays) : goalsText.fixedRace.titleMany(raceDays)}
      lines={[]}
      why={raceQuestion.races.every((r) => r.moves) ? goalsText.fixedRace.whyMoves : goalsText.fixedRace.whyGoes}
      primaryLabel={goalsText.fixedRace.keep}
      secondaryLabel={goalsText.fixedRace.drop}
      onPrimary={() => raceQuestion.answer('keep')}
      onSecondary={() => raceQuestion.answer('drop')}
      onClose={() => raceQuestion.answer(null)}
    />
  ) : pending ? (
    <HorizonSheet
      plan={pending.plan}
      options={pending.options}
      onBoth={pending.both ? () => setPending({ plan: { ...pending.both!, notes: [BOTH_NOTE, ...pending.both!.notes] }, options: pending.options }) : undefined}
      onRespond={async (response) => {
        if (response === 'accepted') await apply(pending.plan, pending.options);
        else declinedNote(pending.options);
      }}
      onClose={() => setPending(null)}
    />
  ) : null;

  return { busy, note, clearNote: () => setNote(null), propose, sheet };
}
