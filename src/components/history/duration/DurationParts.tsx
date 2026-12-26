// The parts of the training screen for endurance. Everything reads the plan that is already there; nothing is
// calculated here.

import { useForgeWords } from '../../forge/session/useForgeWords';
import { effortWords } from '../../../engine/forge/session/forgeWords';
import { useState } from 'react';
import type { Stretch } from '../../../models/training';
import type { BriefFact } from '../../../engine/today/sessionBrief';
import { formatClock, type PlanStep, type WorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import { zoneText } from '../../../engine/body/heartRateZones';
import { INTENSITY, type Intensity } from '../../../data/workoutStructure';
import { ROLE_LABEL, getModalities, modalitySport } from '../../../data/modalities';
import { isSportEnabled, type EnabledSports } from '../../../engine/history/sports';
import { useAppData } from '../../../state/AppDataContext';
import { EFFORT_COLOR } from '../../core/effortColor';
import { firstSentence, restAfterFirstSentence } from './text';
import { StretchItems } from '../../forge/session/StretchList';
import { Icon, type IconName } from '../../core/icons';
import { splitPlaceLabel } from '../../../engine/route/trainingPlace';
import { indoorText, indoorWord } from '../../../text/indoor';

// The effort level in the colour of its zone. A step without a target (rest, a recovery walk) gets the empty track.
// Between two jogs the walk is part of the training, so there it has a colour of its own.
function stepColor(step: PlanStep, turns: boolean): string {
  if (turns && step.kind === 'walk') return 'var(--color-effort-walk)';
  return step.noTarget ? 'var(--color-track)' : EFFORT_COLOR[step.intensity];
}
const inTurns = (plan: WorkoutPlan) => plan.timeline.some((s) => s.byTalking);
const ZONE_SHORT: Record<Intensity, string> = { 1: 'Z1', 2: 'Z2', 3: 'Z3', 4: 'Z4-5' };
const BAR_HEIGHT: Record<Intensity, string> = { 1: '38%', 2: '55%', 3: '78%', 4: '100%' };

function minutesText(seconds: number): string {
  return seconds % 60 === 0 ? `${seconds / 60} min` : formatClock(seconds);
}

// "40 min" gives 40 and "min", "2,5 uur" gives 2,5 and "uur". A word gives nothing.
function splitNumber(value: string): { value: string; unit: string } | undefined {
  const m = /^([±]?\d[\d.,]*)\s*(min|uur|km|m|kg)?$/.exec(value);
  return m ? { value: m[1], unit: m[2] ?? '' } : undefined;
}

// The duration is large, any other number ("4 × 1 min") smaller, and a word ("Afdalen, beheerst") is a pill.
export function KeyNumbers({ facts }: { facts: BriefFact[] }) {
  // In the language of the app and in ordinary words (text/indoor).
  const [first, ...rest] = facts.map((f) => ({ ...f, value: indoorWord(f.value), label: indoorWord(f.label) }));
  const hero = first ? splitNumber(first.value) : undefined;
  const numeric = rest.filter((f) => /^[±]?\d/.test(f.value));
  const words = [...(hero ? [] : facts.slice(0, 1)), ...rest.filter((f) => !/^[±]?\d/.test(f.value))];
  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3" aria-label={indoorText.numbers}>
        {hero && (
          <div className="flex flex-col gap-1">
            <span className="whitespace-nowrap font-sans text-[40px] font-semibold leading-none tracking-[-0.03em] tabular-nums" style={{ color: 'var(--color-ink)' }}>
              {hero.value}
              {hero.unit && hero.unit !== 'min' && <span className="ml-1 text-sm font-medium tracking-normal" style={{ color: 'var(--color-ink-dim)' }}>{hero.unit}</span>}
            </span>
            <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{hero.unit === 'min' ? indoorText.minutes(first.label) : first.label}</span>
          </div>
        )}
        {numeric.map((f) => (
          <div key={f.label} className="flex flex-col gap-1">
            <span className="whitespace-nowrap font-sans text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums" style={{ color: 'var(--color-ink)' }}>{f.value}</span>
            <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{f.label}</span>
          </div>
        ))}
      </div>
      {words.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={indoorText.more}>
          {words.map((f) => (
            <li key={f.label} className="inline-flex min-h-[28px] items-center rounded-full px-3 text-sm" style={{ boxShadow: 'inset 0 0 0 1px var(--color-card-border)', color: 'var(--color-ink)' }}>
              {f.value}<span className="ml-1" style={{ color: 'var(--color-ink-dim)' }}>{f.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// The training as one bar over time: every block in the colour of its zone, and higher as it gets harder.
export function IntervalProfile({ plan }: { plan: WorkoutPlan }) {
  const total = plan.timeline.reduce((sum, s) => sum + s.seconds, 0);
  if (total <= 0) return null;
  const turns = inTurns(plan);
  // The legend already names the walk and the jog, so there only the count stands under the bar.
  const parts = plan.items.map((it) =>
    'step' in it
      ? { label: turns ? '' : indoorWord(it.step.label), seconds: it.step.seconds }
      : { label: `${it.repeat}×`, seconds: it.repeat * it.steps.reduce((sum, s) => sum + s.seconds, 0) },
  );
  const used = [...new Map(plan.timeline.filter((s) => !s.noTarget).map((s) => [s.intensity, s])).keys()].sort() as Intensity[];
  // A zone would say that there is a heart rate target, so walking and jogging in turn is named in words.
  const legend = turns
    ? [...new Map(plan.timeline.map((s) => [s.kind, s])).values()].map((s) => ({ color: stepColor(s, true), short: indoorWord(s.label), text: '' }))
    : used.map((lvl) => ({ color: EFFORT_COLOR[lvl], short: ZONE_SHORT[lvl], text: indoorWord(INTENSITY[lvl].label).toLowerCase() }));
  return (
    <div>
      <div className="flex h-12 items-end gap-[2px]" role="img" aria-label={indoorText.profile(Math.round(total / 60))}>
        {plan.timeline.map((step, i) => (
          <div
            key={i}
            className="rounded-[3px]"
            style={{ flexGrow: step.seconds, flexBasis: 0, minWidth: 2, height: step.noTarget ? BAR_HEIGHT[1] : BAR_HEIGHT[step.byTalking ? 2 : step.intensity], background: stepColor(step, turns) }}
          />
        ))}
      </div>
      {(parts.length > 1 || (turns && parts.some((p) => p.label))) && (
        <div className="mt-1.5 flex gap-[2px]" aria-hidden="true">
          {parts.map((p, i) => (
            <div key={i} className={`min-w-0 pt-1 text-center ${p.label ? 'border-t' : ''}`} style={{ flexGrow: p.seconds, flexBasis: 0, borderColor: 'var(--color-card-border)' }}>
              {/* A word is never cut: the outer ones run towards the middle when their piece is narrow. */}
              {p.label && p.seconds / total >= 0.12 && <span className={`flex whitespace-nowrap px-0.5 text-xs ${i === 0 ? 'justify-start' : i === parts.length - 1 ? 'justify-end' : 'justify-center'}`} style={{ color: 'var(--color-ink-dim)' }}>{p.label}</span>}
            </div>
          ))}
        </div>
      )}
      <div className="mt-1 flex justify-between text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
        <span>0</span>
        <span>{Math.round(total / 60)} min</span>
      </div>
      {legend.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
          {legend.map((item) => (
            <span key={item.short} className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: item.color }} />
              <span className="font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{item.short}</span>
              {item.text}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function StepLine({ step, turns }: { step: PlanStep; turns: boolean }) {
  const { settings } = useAppData();
  const words = useForgeWords();
  const level = INTENSITY[step.intensity];
  // The plain words already say that you can talk, so the talk test is not repeated.
  const feel = words === 'plain' && step.intensity === 2 ? '' : ` · ${level.feel}`;
  const line = step.kind === 'strength'
    ? step.detail
    : step.noTarget || step.byTalking
      ? `${level.label} · geen hartslagdoel${step.detail ? `. ${step.detail}` : ''}`
      : `${effortWords(level.rpe, words)} · ${zoneText(step.intensity, level.zone, settings.heartRate)}${feel}${step.detail ? `. ${step.detail}` : ''}`;
  return (
    <li className="flex gap-3 py-2.5">
      <span aria-hidden="true" className="w-1 shrink-0 self-stretch rounded-full" style={{ background: stepColor(step, turns) }} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[15px] leading-snug" style={{ color: 'var(--color-ink)' }}>{step.label}</span>
          <span className="shrink-0 font-sans text-sm font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{minutesText(step.seconds)}</span>
        </div>
        {line && <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>}
      </div>
    </li>
  );
}

// A repeat is a group with "4×" in front.
export function StepList({ plan }: { plan: WorkoutPlan }) {
  const turns = inTurns(plan);
  return (
    <ul className="flex flex-col">
      {plan.items.map((item, i) =>
        'step' in item ? (
          <StepLine key={i} step={item.step} turns={turns} />
        ) : (
          <li key={i} className="my-1.5 rounded-xl px-3 py-1" style={{ background: 'var(--color-charcoal)', boxShadow: 'inset 0 0 0 1px var(--color-card-border)' }}>
            <p className="flex items-center gap-2 pt-2 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              <span className="font-sans text-base font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{item.repeat}×</span>
              herhalen, samen {minutesText(item.repeat * item.steps.reduce((sum, s) => sum + s.seconds, 0))}
            </p>
            <ul className="flex flex-col">
              {item.steps.map((step, j) => <StepLine key={j} step={step} turns={turns} />)}
            </ul>
          </li>
        ),
      )}
    </ul>
  );
}

const splitLabel = splitPlaceLabel;


// The same options and the same choice as ModalityPicker, with the help of the chosen place in one sentence.
export function ModalityChoice({
  templateId,
  selectedKey,
  onSelect,
  enabledSports,
  label,
}: {
  templateId: string;
  selectedKey?: string;
  onSelect: (key: string) => void;
  enabledSports?: Partial<EnabledSports>;
  label: string;
}) {
  // As in ModalityPicker: a sport that is off only shows when it is already chosen.
  const modalities = (getModalities(templateId) ?? []).filter((m) => m.key === selectedKey || isSportEnabled(modalitySport(m.key), enabledSports));
  if (modalities.length === 0) return null;
  const selected = modalities.find((m) => m.key === selectedKey);
  return (
    <div>
      <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={label}>
        {modalities.map((m) => {
          const active = selectedKey === m.key;
          const split = splitLabel(m.label);
          // "Buiten" twice says nothing, so then the whole name is shown.
          const twice = modalities.some((o) => o.key !== m.key && splitLabel(o.label).name === split.name);
          const { name, sport } = twice ? { name: m.label, sport: undefined } : split;
          return (
            <button
              key={m.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => !m.locked && onSelect(m.key)}
              disabled={m.locked}
              className="flex min-h-[52px] items-center gap-3 rounded-xl px-3 py-2 text-left disabled:opacity-40"
              style={{
                background: active ? 'var(--color-action-muted)' : 'transparent',
                boxShadow: `inset 0 0 0 1px ${active ? 'var(--color-action)' : 'var(--color-card-border)'}`,
              }}
            >
              <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ boxShadow: `inset 0 0 0 1.5px ${active ? 'var(--color-action)' : 'var(--color-control-border)'}` }}>
                {active && <span className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--color-action)' }} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base leading-snug" style={{ color: 'var(--color-ink)', fontWeight: active ? 600 : 400 }}>{name}</span>
                <span className="block text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{[sport, ROLE_LABEL[m.role]].filter(Boolean).join(' · ')}</span>
              </span>
            </button>
          );
        })}
      </div>
      {selected && <MoreText key={selected.key} text={selected.how} className="mt-2.5" color="var(--color-ink-dim)" />}
    </div>
  );
}

// One sentence of a help text and the rest behind Meer, so no text is lost.
export function MoreText({ text, className = '', color }: { text: string; className?: string; color: string }) {
  const [open, setOpen] = useState(false);
  const rest = restAfterFirstSentence(text);
  return (
    <p className={`text-sm leading-snug ${className}`} style={{ color }}>
      {open || !rest ? text : firstSentence(text)}
      {rest && (
        <>
          {' '}
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="relative font-medium" style={{ color: 'var(--color-action)' }}>
            <span aria-hidden="true" className="absolute -inset-x-3 -inset-y-3.5" />
            {open ? 'Minder' : 'Meer'}
          </button>
        </>
      )}
    </p>
  );
}

export function StretchRow({ icon, title, line, stretches }: { icon: IconName; title: string; line: string; stretches: Stretch[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--color-charcoal)', color: 'var(--color-ink-dim)' }}>
          <Icon name={icon} size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base leading-snug" style={{ color: 'var(--color-ink)' }}>{title}</span>
          <span className="block text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{line}</span>
        </span>
        <span className="shrink-0 transition-transform" style={{ color: 'var(--color-ink-dim)', transform: open ? 'rotate(90deg)' : undefined }}>
          <Icon name="verder" size={18} />
        </span>
      </button>
      {open && <StretchItems stretches={stretches} className="flex flex-col pb-2" />}
    </div>
  );
}
