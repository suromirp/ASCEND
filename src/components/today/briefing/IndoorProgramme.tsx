// What the start screen shows in place of the map when the chosen way is indoors: the numbers, the profile, how to set
// the machine and the steps, or the card for the treadmill where there is one. It calculates nothing.

import type { BriefFact } from '../../../engine/today/sessionBrief';
import { formatClock, type PlanStep, type WorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import type { TreadmillCard } from '../../../engine/history/treadmillCard';
import { INTENSITY } from '../../../data/workoutStructure';
import { routeStartText as text } from '../../../text/routeStart';
import { indoorText, indoorWord } from '../../../text/indoor';
import { capitalize } from '../../../utils/capitalize';
import { IntervalProfile, KeyNumbers } from '../../history/duration/DurationParts';
import { TreadmillCardView } from '../../history/TreadmillCardView';

// A step in ordinary words: what to do, or else how it feels. No scale and no zone.
function Step({ step }: { step: PlanStep }) {
  const line = step.detail ? indoorWord(step.detail) : capitalize(indoorWord(INTENSITY[step.intensity].feel));
  return (
    <li className="py-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] leading-snug" style={{ color: 'var(--color-ink)' }}>{indoorWord(step.label)}</span>
        <span className="shrink-0 font-sans text-sm font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{step.seconds % 60 === 0 ? `${step.seconds / 60} min` : formatClock(step.seconds)}</span>
      </div>
      <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>
    </li>
  );
}

export function IndoorProgramme({ place, facts, plan, treadmill }: { place: string | undefined; facts: BriefFact[]; plan: WorkoutPlan | undefined; treadmill: TreadmillCard | undefined }) {
  const belt = place ? text.belt[place] : undefined;
  // One block in one zone: the bar would say nothing the numbers do not.
  const blocks = (plan?.timeline.length ?? 0) > 1;
  return (
    <div className="flex flex-col gap-4 pt-2" data-indoor="">
      <KeyNumbers facts={facts} />
      {belt && <p className="text-base leading-snug" style={{ color: 'var(--color-ink)' }}>{belt}</p>}
      {plan && blocks && <IntervalProfile plan={plan} />}
      {/* The card lists the steps itself, so they stand here once. */}
      {treadmill ? <TreadmillCardView card={treadmill} flat /> : plan && (
        <ul className="flex flex-col">
          {plan.items.map((item, i) => 'step' in item ? <Step key={i} step={item.step} /> : (
            <li key={i} className="my-1.5 rounded-xl px-3 py-1" style={{ background: 'var(--color-charcoal)', boxShadow: 'inset 0 0 0 1px var(--color-card-border)' }}>
              <p className="pt-2 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{indoorText.repeat(item.repeat)}</p>
              <ul className="flex flex-col">{item.steps.map((step, j) => <Step key={j} step={step} />)}</ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
