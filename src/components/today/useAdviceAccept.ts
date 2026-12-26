import { useAppData } from '../../state/AppDataContext';
import type { Advice } from '../../engine/today/adviceEngine';
import { REENTRY_TITLE, REENTRY_WHY, reentryCatchUpItems, reentryFirstDayItems, reentryNote } from '../../engine/body/reentry';
import { hasIdleWish } from '../../engine/goals/wishGoal';
import { NO_GOAL_WAVES_TITLE, mountainStillPlanned, noGoalWavesLines, wavesConsentPatch } from '../../engine/goals/noGoalWaves';
import { BEGINNER_LADDER_EXPLANATION, BEGINNER_LADDER_TITLE, beginnerLadderLinesOn, ladderConsentPatch } from '../../engine/forge/program/beginnerLadderOffer';
import { ladderText } from '../../text/ladder';
import { planUpdateChange, planUpdateProposal } from '../../engine/planning/planUpdateOffer';
import { calmGoalDaysOn } from '../../engine/running/calmGoalDays';
import { raceAdviceChange, raceLeadInExplanation } from '../../engine/running/raceLeadInOffer';
import { inDutch } from '../../text/language';
import { racePrepText } from '../../text/racePrep';
import { useHorizonChange } from '../goals/useHorizonChange';
import { todayISO } from '../../utils/dates';
import { PROPOSAL_LINE } from '../../data/proposalLine';

// Shared by the card, where "Bekijk" opens the proposal, and the sheet on opening, where "Akkoord" applies it at once
// with `direct`. The answer to the advice is recorded only after the plan is stored.
export function useAdviceAccept(advice: Advice) {
  const { respondToAdvice, planWeekLoadChange, planHorizonChange, settings, program, plannedSessions, templates, templateById, sessionLogs, trainingGoals, goalMilestones, strengthProgramStrategies, answeredAdviceIds } = useAppData();
  const mountain = () => ({ mountain: mountainStillPlanned(plannedSessions, templateById, todayISO()), wish: hasIdleWish(trainingGoals, settings) });
  const updateFacts = () => ({ settings, goals: trainingGoals, milestones: goalMilestones, logs: sessionLogs, templates, program, planned: plannedSessions, strategies: strengthProgramStrategies, today: todayISO(), declined: (id: string) => answeredAdviceIds.has(id) });
  const horizon = useHorizonChange();
  const weekLoad = advice.restWeekSkip ? { kind: 'rest' as const, week: advice.restWeekSkip } : advice.repeatWeek ? { kind: 'repeat' as const, week: advice.repeatWeek } : undefined;
  const ownProposal = !!weekLoad || !!advice.noGoalWaves || !!advice.reentry || !!advice.beginnerLadder || !!advice.planUpdate || !!advice.raceLeadIn;

  // `direct`: "Akkoord" was already given, so the plan is applied without a proposal first. Returns false when this
  // advice has no proposal of its own; the caller then answers it.
  async function accept(direct = false, onStored?: () => void): Promise<boolean> {
    const stored = () => { onStored?.(); void respondToAdvice(advice, 'accepted'); };
    if (weekLoad) {
      await horizon.propose(() => planWeekLoadChange(weekLoad.kind, weekLoad.week, true), {
        eyebrow: weekLoad.kind === 'rest' ? 'Rustweek' : 'Deze week nog een keer',
        ask: 'always',
        alwaysAsk: true,
        direct,
        declined: 'Je week blijft zoals hij was.',
        onStored: stored,
      });
      return true;
    }
    if (advice.reentry) {
      const week = advice.reentry;
      await horizon.propose(
        () => planHorizonChange({
          title: REENTRY_TITLE,
          why: 'Rustiger instap na een pauze.',
          explanation: REENTRY_WHY,
          trigger: 'reentry_planned',
          settings: { reentryWeeks: [...(settings.reentryWeeks ?? []).filter((w) => w.from !== week.from), week] },
          notes: [reentryNote(week, advice.reentryForgeDays, advice.reentryFirstDay, advice.reentryCatchUp)],
          ...(advice.reentryFirstDay || advice.reentryCatchUp
            ? { startItems: [...(advice.reentryFirstDay ? reentryFirstDayItems(advice.reentryFirstDay) : []), ...(advice.reentryCatchUp ? reentryCatchUpItems(advice.reentryCatchUp) : [])] }
            : {}),
        }),
        {
          eyebrow: 'Rustiger instap',
          extraTitle: 'Andere lengte',
          ask: 'always',
          alwaysAsk: true,
          direct,
          notesTitle: 'Wat er verandert',
          declined: 'Je week blijft zoals hij was. Voor deze terugkomst geen vraag meer.',
          onStored: stored,
          onDeclined: () => void respondToAdvice(advice, 'declined'),
        },
      );
      return true;
    }
    if (advice.beginnerLadder) {
      await horizon.propose(
        () => planHorizonChange({
          title: BEGINNER_LADDER_TITLE,
          why: 'Je start wordt lichter.',
          explanation: BEGINNER_LADDER_EXPLANATION,
          trigger: 'availability_changed',
          settings: { ...ladderConsentPatch },
          notes: beginnerLadderLinesOn(settings, program, todayISO()),
        }),
        {
          eyebrow: 'Rustig beginnen',
          extraTitle: 'Andere lengte',
          ask: 'always',
          alwaysAsk: true,
          direct,
          notesTitle: 'Wat er verandert',
          declined: 'Je start blijft zoals hij is. Geen vraag meer hierover.',
          onStored: stored,
          onDeclined: () => void respondToAdvice(advice, 'declined'),
        },
      );
      return true;
    }
    if (advice.planUpdate) {
      const update = advice.planUpdate;
      await horizon.propose(
        () => planHorizonChange({ ...planUpdateProposal(update, updateFacts()), trigger: 'availability_changed', ...planUpdateChange(update, updateFacts()) }),
        {
          eyebrow: ladderText.planUpdate.eyebrow,
          ask: 'always',
          alwaysAsk: true,
          // What the races, the route of a trek and a third run change is only known in the proposal, so it always comes first.
          direct: direct && !['races', 'goalDays', 'route', 'trek', 'run', 'strength'].includes(update),
          notesTitle: ladderText.planUpdate.notesTitle,
          declined: ladderText.planUpdate.declined,
          onStored: stored,
          onDeclined: () => void respondToAdvice(advice, 'declined'),
        },
      );
      return true;
    }
    // "Akkoord" stores the register, and the planning round sets the weeks.
    if (advice.raceLeadIn) {
      const lead = advice.raceLeadIn;
      const both = !!advice.raceBuildUpToo;
      await horizon.propose(
        () => planHorizonChange({
          title: advice.title,
          why: inDutch(() => racePrepText.short),
          explanation: raceLeadInExplanation(),
          trigger: 'availability_changed',
          ...raceAdviceChange(advice, lead),
        }),
        {
          eyebrow: racePrepText.eyebrow,
          extraTitle: racePrepText.extraTitle,
          ask: 'always',
          alwaysAsk: true,
          // What the build-up and the calm days around your goals change is only known in the proposal, so it always comes first.
          direct: direct && !both && calmGoalDaysOn(settings),
          notesTitle: racePrepText.notesTitle,
          declined: racePrepText.declined,
          onStored: stored,
          onDeclined: () => void respondToAdvice(advice, 'declined'),
        },
      );
      return true;
    }
    if (advice.noGoalWaves) {
      await horizon.propose(
        () => planHorizonChange({
          title: NO_GOAL_WAVES_TITLE,
          why: 'Je plant zonder doel in neutrale golven.',
          explanation: `Zonder doel worden je weken neutrale golven, zonder bergtocht en zonder rugzak. ${PROPOSAL_LINE} Wat je al deed en wat je zelf vastzette blijft staan.`,
          trigger: 'direction_changed',
          settings: wavesConsentPatch,
          notes: noGoalWavesLines(mountain()),
        }),
        {
          eyebrow: 'Zonder doel',
          ask: 'always',
          alwaysAsk: true,
          direct,
          notesTitle: 'Wat er verandert',
          declined: 'Je plan blijft zoals het is. Geen vraag meer hierover.',
          onStored: stored,
          onDeclined: () => void respondToAdvice(advice, 'declined'),
        },
      );
      return true;
    }
    return false;
  }

  // For the sheet on opening. A calmer return lists its short lines there; its full note stays in the proposal.
  const changeLines: string[] = advice.reentry
    ? (advice.lines?.slice(1) ?? [])
    : advice.beginnerLadder ? beginnerLadderLinesOn(settings, program, todayISO())
    : advice.planUpdate ? planUpdateProposal(advice.planUpdate, updateFacts()).notes
    : advice.noGoalWaves ? noGoalWavesLines(mountain())
    : [];

  return { horizon, ownProposal, accept, changeLines };
}
