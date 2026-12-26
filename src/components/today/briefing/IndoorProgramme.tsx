// What the start screen shows when the chosen way is indoors: the numbers and the course where the map was, and under
// the ways switch how to set the machine and the steps, or the card for the treadmill where there is one. It calculates
// nothing.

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
  const line = stepLine(step);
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

// The numbers of one block, large and in the middle: the minutes first, then the pace or the zone.
function OneBlock({ facts }: { facts: BriefFact[] }) {
  return (
    <div data-one-block="" aria-label={indoorText.numbers} role="group" className="flex flex-col items-center gap-3 text-center">
      {facts.map((f, i) => {
        const value = indoorWord(f.value);
        const minutes = i === 0 && value.endsWith(' min');
        return (
          <div key={f.label} className="flex flex-col gap-1">
            <span className={`font-sans font-semibold leading-none tabular-nums ${i === 0 ? 'text-[5rem]' : 'text-[2rem]'}`} style={{ color: 'var(--color-ink)' }}>{minutes ? value.slice(0, -4) : value}</span>
            <span className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{minutes ? indoorText.minutes(indoorWord(f.label)) : indoorWord(f.label)}</span>
          </div>
        );
      })}
    </div>
  );
}

// What a step says: what to do, or else how it feels.
const stepLine = (step: PlanStep): string => (step.detail ? indoorWord(step.detail) : capitalize(indoorWord(INTENSITY[step.intensity].feel)));

// The one step of a training in one zone.
function onlyStep(plan: WorkoutPlan | undefined): PlanStep | undefined {
  const only = plan && plan.timeline.length === 1 ? plan.items[0] : undefined;
  return only && 'step' in only ? only.step : undefined;
}

// The part that stands where the map was: one large frame with the numbers, and for more blocks their course.
export function IndoorNumbers({ facts, plan }: { facts: BriefFact[]; plan: WorkoutPlan | undefined }) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-4 rounded-2xl border p-4" data-indoor="" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
      {onlyStep(plan) ? <OneBlock facts={facts} /> : <KeyNumbers facts={facts} />}
      {plan && plan.timeline.length > 1 && <IntervalProfile plan={plan} />}
    </div>
  );
}

// The part under the ways switch, where outdoors the route card stands: how to set the machine and what you do.
export function IndoorHow({ place, plan, treadmill }: { place: string | undefined; plan: WorkoutPlan | undefined; treadmill: TreadmillCard | undefined }) {
  const belt = place ? text.belt[place] : undefined;
  const single = onlyStep(plan);
  return (
    <div className="flex flex-1 flex-col gap-3 rounded-xl border px-3 py-3" data-indoor-how="" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-raised)' }}>
      {belt && <p className="text-base leading-snug" style={{ color: 'var(--color-ink)' }}>{belt}</p>}
      {single && !treadmill && <p className="text-base leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{stepLine(single)}</p>}
      {/* The card lists the steps itself, so they stand here once. */}
      {treadmill ? <TreadmillCardView card={treadmill} flat /> : plan && !single && (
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
