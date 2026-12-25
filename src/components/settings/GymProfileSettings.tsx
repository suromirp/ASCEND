import { useEffect, useRef, useState } from 'react';
import {
  DUMBBELL_PRESETS,
  RACK_LIMITS,
  STEP_LIMITS,
  applyDumbbellPreset,
  checkCustomWeight,
  checkOwnDumbbell,
  chipValues,
  detectDumbbellPreset,
  isCommonStackStep,
  setRackBound,
  rackChips,
  toggleDumbbell,
  toggleWeight,
  COMMON_STACK_STEPS_KG,
  type WeightKind,
} from '../../engine/forge/exercises/gymProfileEdit';
import type { GymProfile } from '../../engine/forge/program/strengthSettings/gymProfile';
import { gymWeightsText } from '../../text/gymWeights';
import { formatNumberNL } from '../../utils/number';
import { Icon } from '../core/icons';
import { NumberField } from '../core/NumberField';
import { TextButton } from '../core/TextButton';
import { Chip, SecondaryButton, Stepper } from '../core/ui';

// What is in your gym, as taps instead of typing. The rules live in engine/forge/exercises/gymProfileEdit.ts.

const text = gymWeightsText.gear;
const kg = (n: number) => formatNumberNL(n, 2);
const dim = { color: 'var(--color-ink-dim)' };

function OwnWeightForm({ problem, onAdd, onClose }: { problem: (value: number) => string | undefined; onAdd: (value: number) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<number | undefined>();
  const error = draft === undefined ? undefined : problem(draft);
  // You opened it to type, so the field is ready and stands clear of a bar at the bottom.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector('input')?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <div ref={box} className="flex flex-col gap-2 rounded-xl border p-3" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
      <NumberField label={text.own} unit="kg" decimals={2} tall value={draft} onChange={setDraft} helper={error} />
      <div className="flex gap-2">
        <SecondaryButton
          disabled={draft === undefined || error !== undefined}
          onClick={() => {
            if (draft === undefined || error) return;
            onAdd(draft);
            onClose();
          }}
        >
          Toevoegen
        </SecondaryButton>
        <TextButton tone="dim" className="justify-center px-4" onClick={onClose}>Annuleren</TextButton>
      </div>
    </div>
  );
}

// Bars or plates: the usual weights as chips, your own below them.
export function WeightPicker({ kind, list, onChange, quiet = false }: { kind: WeightKind; list: number[]; onChange: (list: number[]) => void; quiet?: boolean }) {
  const [adding, setAdding] = useState(false);
  const [refused, setRefused] = useState<string | undefined>();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {chipValues(kind, list).map(({ value, custom }) => {
          const selected = list.includes(value);
          return (
            <Chip
              key={value}
              selected={selected}
              {...(quiet ? { tone: 'quiet' as const } : {})}
              label={custom ? `${kg(value)} kg, eigen gewicht, weghalen` : `${kg(value)} kg`}
              onClick={() => {
                const r = toggleWeight(kind, list, value);
                setRefused(r.refused);
                if (!r.refused) onChange(r.list);
              }}
            >
              <span className="font-sans tabular-nums">{kg(value)}</span>
              {custom && <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>eigen, weghalen</span>}
            </Chip>
          );
        })}
        {!adding && (
          <Chip dashed onClick={() => { setRefused(undefined); setAdding(true); }}>
            <Icon name="plus" size={16} />
            Eigen gewicht
          </Chip>
        )}
      </div>
      {refused && <p className="text-xs" style={{ color: 'var(--color-warning)' }} role="status">{refused}</p>}
      {adding && <OwnWeightForm problem={(v) => checkCustomWeight(kind, list, v)} onAdd={(v) => onChange(toggleWeight(kind, list, v).list)} onClose={() => setAdding(false)} />}
    </div>
  );
}

function KgStepper({ label, value, step, min, max, onChange }: { label: string; value: number; step: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <Stepper
      label={label}
      display={<>{kg(value)} <small>kg</small></>}
      decLabel={`${label} omlaag`}
      incLabel={`${label} omhoog`}
      decDisabled={value <= min}
      incDisabled={value >= max}
      onDec={() => onChange(Math.max(min, value - step))}
      onInc={() => onChange(Math.min(max, value + step))}
    />
  );
}

/** The rack as you see it: every dumbbell a tap, on or off. `openKg` holds the weights of the sets you still have to do. */
function DumbbellGrid({ rack, onChange, openKg = [] }: { rack: GymProfile['dumbbells']; onChange: (rack: GymProfile['dumbbells']) => void; openKg?: number[] }) {
  const [adding, setAdding] = useState(false);
  const [refused, setRefused] = useState<string | undefined>();
  const chips = rackChips(rack);
  const toggle = (value: number) => {
    const r = toggleDumbbell(rack, value);
    setRefused(r.refused);
    if (!r.refused) onChange(r.rack);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3 text-xs" style={dim}>
        <span className="font-sans tabular-nums" aria-live="polite">{text.count(chips.filter((c) => c.on).length)}</span>
        <span>{text.hint}</span>
      </div>
      <div className="grid grid-cols-6 gap-1.5" role="group" aria-label={text.tabs.dumbbells}>
        {chips.map(({ value, on }) => (
          <button
            key={value}
            type="button"
            aria-pressed={on}
            aria-label={`${on ? text.has(kg(value)) : text.gone(kg(value))}${openKg.includes(value) ? `. ${text.inUse}` : ''}`}
            onClick={() => toggle(value)}
            className="flex min-h-[44px] items-center justify-center rounded-lg border font-sans text-sm tabular-nums"
            style={{
              borderStyle: on ? 'solid' : 'dashed',
              borderColor: openKg.includes(value) ? 'var(--color-ink)' : on ? 'var(--color-control-border)' : 'var(--color-card-border)',
              background: on ? 'var(--color-track)' : 'transparent',
              color: on ? 'var(--color-ink)' : 'var(--color-ink-dim)',
              textDecoration: on ? 'none' : 'line-through',
            }}
          >
            {kg(value)}
          </button>
        ))}
        {!adding && (
          <button type="button" aria-label={text.own} onClick={() => { setRefused(undefined); setAdding(true); }} className="flex min-h-[44px] items-center justify-center rounded-lg border border-dashed" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}>
            <Icon name="plus" size={18} />
          </button>
        )}
      </div>
      {chips.some((c) => openKg.includes(c.value)) && (
        <p className="flex items-center gap-2 text-xs" style={dim}>
          <span aria-hidden="true" className="h-4 w-6 rounded border" style={{ borderColor: 'var(--color-ink)', background: 'var(--color-track)' }} />
          {text.inUse}
        </p>
      )}
      {refused && <p className="text-xs" style={{ color: 'var(--color-warning)' }} role="status">{refused}</p>}
      {adding && <OwnWeightForm problem={(v) => checkOwnDumbbell(rack, v)} onAdd={toggle} onClose={() => setAdding(false)} />}
    </div>
  );
}

export function Dumbbells({ rack, onChange, openKg = [], quiet = false }: { rack: GymProfile['dumbbells']; onChange: (rack: GymProfile['dumbbells']) => void; openKg?: number[]; quiet?: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      <DumbbellGrid rack={rack} onChange={onChange} openKg={openKg} />
      <RackSeries rack={rack} onChange={onChange} quiet={quiet} />
    </div>
  );
}

// The whole rack at once: the lightest, the heaviest and the step.
function RackSeries({ rack, onChange, quiet }: { rack: GymProfile['dumbbells']; onChange: (rack: GymProfile['dumbbells']) => void; quiet: boolean }) {
  const [customOpen, setCustomOpen] = useState(false);
  const preset = detectDumbbellPreset(rack);
  const custom = customOpen || preset === undefined;
  const tone = quiet ? { tone: 'quiet' as const } : {};
  const set = (patch: Partial<GymProfile['dumbbells']>, valid: boolean) => {
    if (valid) onChange({ ...rack, ...patch });
  };
  return (
    <div className="flex flex-col gap-3 border-t pt-4" style={{ borderColor: 'var(--color-card-border)' }}>
      <p className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>{text.series}</p>
      <div className="grid grid-cols-2 gap-3">
        <KgStepper label="Lichtste" value={rack.startKg} step={1} min={RACK_LIMITS.startMin} max={Math.min(RACK_LIMITS.startMax, rack.maxKg)} onChange={(v) => onChange(setRackBound(rack, 'startKg', v))} />
        <KgStepper label="Zwaarste" value={rack.maxKg} step={2.5} min={rack.startKg} max={RACK_LIMITS.maxMax} onChange={(v) => onChange(setRackBound(rack, 'maxKg', v))} />
      </div>
      <div className="mt-3">
        <p className="st-lab">Stap</p>
        <div className="flex flex-wrap gap-2">
          {DUMBBELL_PRESETS.map((p) => (
            <Chip {...tone} key={p.id} selected={!custom && preset === p.id} onClick={() => { setCustomOpen(false); onChange(applyDumbbellPreset(rack, p.id)); }}>
              <span className="font-sans tabular-nums">{p.label}</span>
            </Chip>
          ))}
          <Chip {...tone} selected={custom} onClick={() => setCustomOpen(true)}>Anders</Chip>
        </div>
      </div>
      {custom && (
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Stap in het eerste stuk" unit="kg" decimals={2} tall value={rack.stepKg} onChange={(v) => v !== undefined && set({ stepKg: v }, v >= STEP_LIMITS.min && v <= STEP_LIMITS.max)} />
          <NumberField label="Eerste stuk loopt tot" unit="kg" decimals={2} tall value={rack.upToKg} onChange={(v) => v !== undefined && set({ upToKg: v }, v >= rack.startKg && v <= rack.maxKg)} />
          <NumberField label="Stap daarna" unit="kg" decimals={2} tall value={rack.thenStepKg} onChange={(v) => v !== undefined && set({ thenStepKg: v }, v >= STEP_LIMITS.min && v <= STEP_LIMITS.max)} />
        </div>
      )}
    </div>
  );
}

export function StackStep({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [customOpen, setCustomOpen] = useState(false);
  const custom = customOpen || !isCommonStackStep(value);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {COMMON_STACK_STEPS_KG.map((n) => (
          <Chip key={n} selected={!custom && value === n} onClick={() => { setCustomOpen(false); onChange(n); }}>
            <span className="font-sans tabular-nums">{kg(n)}</span>
          </Chip>
        ))}
        <Chip selected={custom} onClick={() => setCustomOpen(true)}>Anders</Chip>
      </div>
      {custom && (
        <NumberField label="Stap" unit="kg" decimals={2} tall value={value} onChange={(v) => v !== undefined && v >= STEP_LIMITS.min && v <= STEP_LIMITS.max && onChange(v)} />
      )}
    </div>
  );
}
