// What the start screen shows in place of the map when the chosen way is indoors: the numbers, the profile, how to set
// the machine and the steps, or the card for the treadmill where there is one. It calculates nothing.

import type { BriefFact } from '../../../engine/today/sessionBrief';
import type { WorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import type { TreadmillCard } from '../../../engine/history/treadmillCard';
import { routeStartText as text } from '../../../text/routeStart';
import { IntervalProfile, KeyNumbers, StepList } from '../../history/duration/DurationParts';
import { TreadmillCardView } from '../../history/TreadmillCardView';

export function IndoorProgramme({ place, facts, plan, treadmill }: { place: string | undefined; facts: BriefFact[]; plan: WorkoutPlan | undefined; treadmill: TreadmillCard | undefined }) {
  const belt = place ? text.belt[place] : undefined;
  return (
    <div className="flex flex-col gap-4 pt-2" data-indoor="">
      <KeyNumbers facts={facts} />
      {belt && <p className="text-base leading-snug" style={{ color: 'var(--color-ink)' }}>{belt}</p>}
      {plan && <IntervalProfile plan={plan} />}
      {/* The card lists the steps itself, so they stand here once. */}
      {treadmill ? <TreadmillCardView card={treadmill} flat /> : plan && <StepList plan={plan} />}
    </div>
  );
}
