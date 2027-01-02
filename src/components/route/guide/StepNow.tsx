// The step of your training you are in: what you do, how long it still takes, where that is in the whole, and what comes next.
// The phone keeps the clock (StepClock.java), so it goes on with the screen off.

import type { RunStep } from '../../../engine/running/runSteps';
import { formatClock } from '../../../engine/forge/session/workoutPlan';
import { formatPace } from '../../../engine/running/racePaces';
import { formatNumberNL } from '../../../utils/number';
import { guideText } from '../../../text/guide';
import { EFFORT_COLOR } from '../../core/effortColor';
import { RunButton } from './GuideParts';

const text = guideText.steps;
const dim = { color: 'var(--color-ink-dim)' };
// A distance has no time: it takes about this much of the bar.
const OPEN_SEC = 1500;

export interface StepsNow {
  all: readonly RunStep[];
  /** As many as there are when the training is over. */
  at: number;
  leftSec?: number;
  goneSec: number;
  /** How far you came in it; an older app does not say. */
  goneM?: number;
  onNext: () => void;
}

/** Ending the climb before its minute is being at the top. */
const onward = (now: RunStep, next: RunStep | undefined) => (!next || !now.seconds ? text.done : now.part === 'up' ? text.top : text.skip);
const hint = (step: RunStep) => (step.part in text.hints ? text.hints[step.part as keyof typeof text.hints] : '');

const share = (step: RunStep) => step.seconds ?? OPEN_SEC;

export function StepNow({ steps: { all, at, leftSec, goneSec, goneM } }: { steps: StepsNow }) {
  const now = all[at];
  const leftM = now?.meters && goneM !== undefined ? Math.max(0, now.meters - goneM) : undefined;
  const beside = now?.turn ? text.turn(now.turn.n, now.turn.of) : leftM !== undefined ? text.toGo(formatNumberNL(leftM / 1000, 1)) : undefined;
  const done = now ? Math.min(1, now.meters && leftM !== undefined ? 1 - leftM / now.meters : now.seconds ? 1 - (leftSec ?? 0) / now.seconds : goneSec / OPEN_SEC) : 1;
  return (
    <div className="pb-3 pt-1">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-xl font-bold leading-7">{now ? text.parts[now.part] : text.over}{beside && <span className="whitespace-nowrap text-base font-semibold tabular-nums" style={dim}>{beside}</span>}</h2>
        {now && <p className="shrink-0 text-[28px] font-bold leading-8 tabular-nums tracking-tight" aria-label={`${text.of(at + 1, all.length)}, ${formatClock(Math.round(leftSec ?? goneSec))}`}>{formatClock(Math.round(leftSec ?? goneSec))}</p>}
      </div>
      <div role="img" aria-label={text.bar} className="mt-1.5 flex h-3 gap-0.5">
        {all.map((step, i) => (
          <span key={i} className="relative min-w-1 overflow-hidden rounded-[3px]" style={{ flexGrow: share(step), flexBasis: 0, background: `color-mix(in srgb, ${EFFORT_COLOR[step.zone]} 30%, var(--color-bg))`, ...(i === at ? { outline: '2px solid var(--color-ink)', outlineOffset: '1px', zIndex: 1 } : {}) }}>
            <span className="absolute inset-y-0 left-0" style={{ width: `${(i < at ? 1 : i === at ? done : 0) * 100}%`, background: EFFORT_COLOR[step.zone] }} />
          </span>
        ))}
      </div>
    </div>
  );
}

/** On a short phone, beside Stoppen: what comes after this step, or the tap that ends it. The sheet does not grow for it. */
export function StepNextShort({ steps: { all, at, onNext }, open }: { steps: StepsNow; /** Pulled up there is time to tap, and `StepComing` says what comes. */ open: boolean }) {
  if (!all[at]) return null;
  const next = all[at + 1];
  if (!all[at].seconds) return <RunButton filled onClick={onNext}>{text.done}</RunButton>;
  // The top comes when it comes, so that tap is always there.
  if (open || all[at].part === 'up') return <RunButton onClick={onNext}>{onward(all[at], next)}</RunButton>;
  return (
    <div className="min-w-0 flex-1 text-[15px] leading-5" role="status">
      <p style={dim}>{next ? `${text.next}${next.seconds ? ` ${formatClock(next.seconds)}` : ''}` : text.last}</p>
      {next && <p className="font-semibold">{text.parts[next.part]}</p>}
    </div>
  );
}

/** In one line, for the open sheet of a short phone. */
export function StepComing({ steps: { all, at } }: { steps: StepsNow }) {
  if (!all[at]) return null;
  const next = all[at + 1];
  return <p className="mb-1 truncate text-[15px] leading-5" style={dim}>{next ? <>{text.next} <span className="font-semibold" style={{ color: 'var(--color-ink)' }}>{text.parts[next.part]}</span>{next.seconds ? ` ${formatClock(next.seconds)}` : ''}</> : text.last}</p>;
}

/** What comes after this step, with the way to go there before its time. */
export function StepNext({ steps: { all, at, onNext } }: { steps: StepsNow }) {
  if (!all[at]) return null;
  const next = all[at + 1];
  const about = next && [next.seconds ? formatClock(next.seconds) : '', next.pace ? `${formatPace((next.pace.fast + next.pace.slow) / 2)} /km` : '', hint(next)].filter(Boolean).join(' · ');
  return (
    <div className="mb-2 flex min-h-11 items-center gap-3 border-y py-2" style={{ borderColor: 'var(--color-card-border)' }} data-still>
      <div className="min-w-0 flex-1 text-[15px] leading-5">
        {next ? <><p style={dim}>{text.next} <span className="font-semibold" style={{ color: 'var(--color-ink)' }}>{text.parts[next.part]}</span></p>{about && <p className="tabular-nums" style={dim}>{about}</p>}</> : <p style={dim}>{text.last}</p>}
      </div>
      <RunButton slim={all[at].seconds !== undefined} filled={all[at].seconds === undefined} onClick={onNext}>{onward(all[at], next)}</RunButton>
    </div>
  );
}
