import { useAppData } from '../../state/AppDataContext';
import { NO_PLAN_CHANGE } from '../../engine/goals/horizonChange';
import { listedUntil } from '../../engine/planning/changeImpact';
import type { HorizonPlan } from '../../storage/planning/horizonPlan';
import { ladderText } from '../../text/ladder';
import { inDutch } from '../../text/language';
import { runGoalText } from '../../text/runGoal';
import { todayISO } from '../../utils/dates';
import { LongRunWeeks } from '../planning/LongRunWeeks';
import { ProposalSheet } from '../planning/ProposalSheet';
import type { HorizonProposeOptions } from './useHorizonChange';

/** Every training a planning run changes, with the days below it. Without `onRespond` it only shows them, above the screen that has the buttons. */
export function HorizonSheet({ plan, options, onBoth, onRespond, onClose }: {
  plan: HorizonPlan;
  options: Pick<HorizonProposeOptions, 'eyebrow' | 'trainingsOnly' | 'notesTitle' | 'extraTitle' | 'rule'>;
  onBoth?: () => void;
  onRespond?: (response: 'accepted' | 'declined') => Promise<void>;
  onClose: () => void;
}) {
  const { leavePeriods } = useAppData();
  const { proposal, input } = plan;
  // Without buttons the sheet does not work this out itself.
  const changes = proposal.changes.length > 0 || plan.lengths.length > 0 || !!plan.hikes;
  return (
    <ProposalSheet
      advice={{ id: proposal.id, trigger: 'plan_update', ruleId: 'HORIZON', title: proposal.issue, effect: proposal.consequences, why: proposal.explanation, priority: 0, proposal, rule: options.rule }}
      eyebrow={options.eyebrow}
      trainingsOnly={options.trainingsOnly}
      summary={[proposal.consequences !== NO_PLAN_CHANGE ? proposal.consequences : plan.hikes ? undefined : input.sameDays ?? NO_PLAN_CHANGE, plan.hikes].filter(Boolean).join(' ')}
      points={plan.points}
      picture={plan.longRuns && <LongRunWeeks weeks={plan.longRuns} />}
      // The items are already the whole planning pass, so there is nothing to add to them.
      previewPass={(sessions) => sessions}
      leave={leavePeriods}
      notes={plan.notes}
      notesTitle={options.notesTitle ?? (plan.trekNotes ? ladderText.planUpdate.notesTitle : undefined)}
      extraLines={plan.lengths}
      scope={plan.registers}
      programAfter={plan.programAfter ?? input.program}
      settingsAfter={input.settings}
      extraTitle={options.extraTitle}
      // When the heading already says that nothing changes, no second sentence says the same.
      emptyText={plan.proposal.consequences === NO_PLAN_CHANGE ? undefined : onRespond || !changes ? 'Je planning verandert hier niet door.' : undefined}
      alternative={onBoth ? { label: inDutch(() => runGoalText.clash.both), onClick: onBoth } : undefined}
      listUntil={listedUntil(proposal.changes, todayISO())}
      onRespond={onRespond}
      answerless={!onRespond}
      above={!onRespond}
      onClose={onClose}
    />
  );
}
