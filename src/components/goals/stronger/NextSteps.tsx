// The tile "Je volgende stap": per big exercise the best sets of four weeks as a small line and the next weight as an
// open ring. A tap takes a step or leaves it out. The numbers come from engine/forge/program/strengthNextStep.ts.

import { useState } from 'react';
import { exercisesToChoose, kgBeside, ownStepTargets, stepFits, stepTaken, toggleStep, type NextStep } from '../../../engine/forge/program/strengthNextStep';
import type { GymProfile } from '../../../engine/forge/program/strengthSettings/gymProfile';
import { addStrengthTarget, MAX_STRENGTH_TARGETS, removeStrengthTarget, type StrengthTarget } from '../../../engine/forge/program/strengthTargetsDraft';
import type { SessionLog } from '../../../models/training';
import { strongerGoalText } from '../../../text/strongerGoal';
import { haptics } from '../../../utils/haptics';
import { kgLabel } from '../../../utils/kg';
import { formatNumberNL } from '../../../utils/number';
import { Icon } from '../../core/icons';
import { ChoicePills } from '../../core/stage/ChoicePills';
import { FactRow, OpenRow, StepperRow } from '../../core/stage/rows';
import { DataTile } from '../../core/stage/tiles';
import { TextButton } from '../../core/TextButton';
import { SecondaryButton } from '../../core/ui';

const INK = { color: 'var(--color-ink)' };
const DIM = { color: 'var(--color-ink-dim)' };
const LINE = 'var(--color-chart-strength)';
const kg = (n: number) => formatNumberNL(n, Number.isInteger(n) ? 0 : 1);
const MAX_REPS = 30;

// The best weight of each week as a line, the next step as an open ring at the end of a dotted piece.
function Climb({ points, to, on }: { points: number[]; to: number; on: boolean }) {
  const low = Math.min(...points);
  // A flat month keeps the step a small rise: the ring is never a jump the numbers do not show.
  const span = Math.max(to - low, 4 * (to - points[points.length - 1])) || 1;
  const y = (v: number) => 38 - ((v - low) / span) * 30;
  const gap = 68 / Math.max(points.length, 1);
  const x = (i: number) => 6 + i * gap;
  const n = points.length;
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p)}`).join(' ');
  return (
    <svg width={82} height={46} viewBox="0 0 82 46" aria-hidden="true" className="shrink-0" style={{ opacity: on ? 1 : 0.45 }}>
      {n > 1 && <path d={d} fill="none" stroke={LINE} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />}
      <path d={`M${x(n - 1)} ${y(points[n - 1])}L${x(n)} ${y(to)}`} stroke={LINE} strokeWidth={2} strokeDasharray="2 4" strokeLinecap="round" />
      <circle cx={x(n - 1)} cy={y(points[n - 1])} r={4} fill={LINE} />
      <circle cx={x(n)} cy={y(to)} r={5} fill="var(--color-card)" stroke={LINE} strokeWidth={2} />
    </svg>
  );
}

function StepRow({ step, on, onToggle }: { step: NextStep; on: boolean; onToggle: () => void }) {
  const text = strongerGoalText.steps;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={text.take(step.exercise, kgLabel(step.nextKg), step.reps)}
      onClick={() => { haptics.tap(); onToggle(); }}
      className="flex min-h-[76px] w-full items-center gap-3 border-t py-3 pr-4 text-left first:border-t-0"
      style={{ borderColor: 'var(--color-card-border)' }}
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border" style={{ borderColor: on ? 'var(--color-action)' : 'var(--color-control-border)', color: 'var(--color-action)', background: on ? 'var(--chip-on)' : 'transparent' }}>
        {on && <Icon name="vinkje" size={14} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium" style={INK}>{step.exercise}</span>
        <span className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 tabular-nums">
          <span className="shrink-0 whitespace-nowrap text-sm" style={DIM}>{text.now(kgLabel(step.nowKg))}<br />{text.reps(step.reps)}</span>
          <Climb points={step.points} to={step.nextKg} on={on} />
          <span className="ml-auto shrink-0 whitespace-nowrap text-right">
            <span className="block whitespace-nowrap text-xl font-semibold leading-6" style={on ? INK : DIM}>{kg(step.nextKg)}<span className="text-sm font-medium" style={DIM}>{` ${text.kg}`}</span></span>
            <span className="block text-sm" style={DIM}>{text.reps(step.reps)}</span>
          </span>
        </span>
      </span>
    </button>
  );
}

// No plain list and no bare fields: the exercise as pills, the weight and the reps with plus and minus.
function OwnWeight({ targets, steps, logs, today, profile, onChange }: { targets: StrengthTarget[]; steps: readonly NextStep[]; logs: readonly SessionLog[]; today: string; profile: GymProfile; onChange: (next: StrengthTarget[]) => void }) {
  const text = strongerGoalText.steps;
  const [open, setOpen] = useState(false);
  const choices = exercisesToChoose(steps, logs, today);
  const [picked, setPicked] = useState<{ exercise: string; kg: number; reps: number } | undefined>();
  const own = ownStepTargets(targets, steps);
  if (choices.length === 0 && own.length === 0) return null;
  const pick = (exercise: string) => {
    const from = targets.find((t) => t.exercise === exercise) ?? choices.find((c) => c.exercise === exercise);
    setPicked({ exercise, kg: from?.kg ?? 20, reps: from?.reps ?? 5 });
  };
  // Where minus goes in your gym, as long as that is still a weight.
  const down = picked ? kgBeside(picked.exercise, picked.kg, profile, -1) : 0;
  const lighter = picked && down > 0 && down < picked.kg ? down : undefined;
  const full = !!picked && targets.length >= MAX_STRENGTH_TARGETS && !targets.some((t) => t.exercise === picked.exercise);
  return (
    <OpenRow title={text.own} value={own.length > 0 ? text.ownCount(own.length) : undefined} open={open} onToggle={() => setOpen((v) => !v)}>
      {own.length > 0 && (
        <div className="-mr-4">
          {own.map((t) => (
            <FactRow key={t.exercise} title={t.exercise} sub={`${kgLabel(t.kg)}, ${text.reps(t.reps)}`} end={<TextButton tone="dim" aria-label={text.remove(t.exercise)} onClick={() => onChange(removeStrengthTarget(targets, t.exercise))}>{text.removeWord}</TextButton>} />
          ))}
        </div>
      )}
      {choices.length === 0 ? <p className="text-sm" style={DIM}>{text.noLogs}</p> : (
        <>
          <p className="text-sm font-medium" style={INK}>{text.exercise}</p>
          <ChoicePills<string> label={text.exercise} value={picked?.exercise} options={choices.map((c) => ({ value: c.exercise, label: c.exercise }))} onChange={pick} />
        </>
      )}
      {picked && (
        <>
          <div className="-mr-4">
            <StepperRow wrap title={text.weight} value={`${kg(picked.kg)} ${text.kg}`} lessLabel={text.lighter} moreLabel={text.heavier}
              {...(lighter !== undefined ? { onLess: () => setPicked({ ...picked, kg: lighter }) } : {})}
              onMore={() => setPicked({ ...picked, kg: kgBeside(picked.exercise, picked.kg, profile, 1) })} />
            <StepperRow wrap title={text.repsTitle} value={picked.reps} lessLabel={text.fewer} moreLabel={text.more}
              {...(picked.reps > 1 ? { onLess: () => setPicked({ ...picked, reps: picked.reps - 1 }) } : {})}
              {...(picked.reps < MAX_REPS ? { onMore: () => setPicked({ ...picked, reps: picked.reps + 1 }) } : {})} />
          </div>
          {full ? <p role="status" className="text-sm" style={DIM}>{text.full(MAX_STRENGTH_TARGETS)}</p>
            : <SecondaryButton onClick={() => { onChange(addStrengthTarget(targets, picked)); setPicked(undefined); }}>{text.follow}</SecondaryButton>}
        </>
      )}
    </OpenRow>
  );
}

export function NextSteps({ steps, targets, logs, today, profile, empty, onChange }: { steps: readonly NextStep[]; targets: StrengthTarget[]; logs: readonly SessionLog[]; today: string; profile: GymProfile; empty: string; onChange: (next: StrengthTarget[]) => void }) {
  const text = strongerGoalText.steps;
  // Without a training with weights and without a weight of your own there is nothing to choose, so no row either.
  const own = exercisesToChoose(steps, logs, today).length > 0 || ownStepTargets(targets, steps).length > 0
    ? <OwnWeight targets={targets} steps={steps} logs={logs} today={today} profile={profile} onChange={onChange} /> : undefined;
  if (steps.length === 0) {
    const dots = [[10, 54], [90, 44], [170, 34], [250, 24], [330, 12]];
    return (
      <DataTile title={text.title} caption={empty} rows={own}>
        <svg viewBox="0 0 340 64" className="block w-full" role="img" aria-label={text.emptyPicture}>
          <path d={dots.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')} fill="none" stroke="var(--color-control-border)" strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" />
          {dots.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i === dots.length - 1 ? 6 : 4.5} fill="var(--color-card)" stroke={i === dots.length - 1 ? LINE : 'var(--color-control-border)'} strokeWidth={2} />)}
        </svg>
      </DataTile>
    );
  }
  return (
    <DataTile
      title={text.title}
      caption={text.caption}
      rows={(
        <>
          {steps.map((s) => <StepRow key={s.exercise} step={s} on={stepTaken(targets, s)} onToggle={() => onChange(toggleStep(targets, s))} />)}
          {steps.some((s) => !stepTaken(targets, s) && !stepFits(targets, s)) && <p role="status" className="border-t py-3 pr-4 text-sm" style={{ ...DIM, borderColor: 'var(--color-card-border)' }}>{text.full(MAX_STRENGTH_TARGETS)}</p>}
          {own}
        </>
      )}
    />
  );
}
