import { useId, useState } from 'react';
import { exerciseById } from '../../../data/exercises';
import { gymSwitchLine } from '../../../engine/forge/exercises/gymSwitch';
import { baseAfterSwitch, baseKgBad, baseKgMax, currentSetup, readKg, withSavedMachineSetup, writtenThatDay } from '../../../engine/forge/exercises/gymDevice';
import { hostBaseKg, isOneTotal, loadFactor, type GymProfile, type MachineLoading, type MachineSetup } from '../../../engine/forge/program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { gymWeightsText } from '../../../text/gymWeights';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { TextButton } from '../../core/TextButton';
import { PrimaryButton, SecondaryButton, Segmented } from '../../core/ui';
import { ForgeSheet } from '../session/parts';
import { GymWeightMoveOffer } from './GymWeightMoveOffer';
import type { GymWeightMoveView } from './useGymWeightMove';

export function GymLine({ name, onSwitch, note, info, move }: { name: string; onSwitch?: () => void; note?: string; info?: string; move?: GymWeightMoveView }) {
  return (
    <div className="flex flex-col" data-testid="forge-sportschool">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
          Sportschool: <span className="font-medium" style={{ color: 'var(--color-ink)' }}>{name}</span>
        </p>
        {onSwitch && (
          <TextButton tone="ink" icon="verder" onClick={onSwitch} aria-label={`Sportschool wisselen, nu ${name}`}>
            Wisselen
          </TextButton>
        )}
      </div>
      {note && <p className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }} role="alert">{note}</p>}
      {info && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} role="status">{info}</p>}
      {move && <GymWeightMoveOffer move={move} className="mt-3" />}
    </div>
  );
}

export function GymSwitchSheet({ profiles, activeId, started = false, onPick, onClose }: { profiles: GymProfile[]; activeId: string; started?: boolean; onPick: (id: string) => void; onClose: () => void }) {
  return (
    <ForgeSheet title="Sportschool" sub={gymSwitchLine(started)} onClose={onClose}>
      {(close) => (
        <div role="radiogroup" aria-label="Sportschool" className="flex flex-col gap-2 pb-2">
          {profiles.map((p) => {
            const on = p.id === activeId;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  if (!on) onPick(p.id);
                  close();
                }}
                className="flex min-h-[52px] w-full items-center rounded-xl border px-3 py-2 text-left text-base"
                style={{ background: on ? 'var(--color-action-muted)' : 'var(--color-charcoal)', borderColor: on ? 'var(--color-action)' : 'var(--color-control-border)', color: 'var(--color-ink)' }}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      )}
    </ForgeSheet>
  );
}

const text = gymWeightsText.loading;

function MachineSetupForm({ exerciseId, ticked, onSave, onDone }: { exerciseId: string; ticked: boolean; onSave: (next: StrengthSettings) => void; onDone: () => void }) {
  const { settings, sessionLogs } = useAppData();
  const profile = resolveStrengthSettings(settings.strengthModel).profile;
  const now = currentSetup(profile, exerciseId);
  const id = useId();
  const [base, setBase] = useState(() => {
    const own = now?.baseKg ?? hostBaseKg(profile, exerciseId);
    return own !== undefined ? formatNumberNL(own, 2) : '';
  });
  const [oneTotal, setOneTotal] = useState(isOneTotal(now));
  const [twoSides, setTwoSides] = useState<MachineSetup['twoSides']>(now?.loading === 'per_side' ? 'per_side' : now?.twoSides);
  const loading: MachineLoading = oneTotal ? 'one_total' : (twoSides ?? 'total');
  const kg = readKg(base);
  const max = baseKgMax(oneTotal && twoSides === 'per_side');
  const bad = baseKgBad(kg, max);
  // The same switch as in the number pad, so the own weight goes along the same way.
  const chooseOneTotal = (next: boolean) => {
    if (next === oneTotal) return;
    setOneTotal(next);
    const moved = bad ? undefined : baseAfterSwitch(kg, twoSides, next);
    if (moved !== undefined && moved !== kg) setBase(formatNumberNL(moved, 2));
  };
  // A number written today would read half or double, as with the switch of the number pad.
  const held = loadFactor(loading !== 'total' ? { loading } : undefined) !== loadFactor(now)
    && (ticked || writtenThatDay(sessionLogs, exerciseId, todayISO(), profile.id));
  const save = () => {
    if (bad || held) return;
    onSave(withSavedMachineSetup(settings.strengthModel, profile, exerciseId, { today: todayISO(), kg, loading, twoSides }));
    onDone();
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
        Geldt vanaf vandaag in {profile.name}. Wat je eerder schreef blijft wat het was.
      </p>
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Eigen gewicht of startgewicht in kg (mag leeg)</label>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={base}
          autoComplete="off"
          placeholder="0"
          aria-invalid={bad}
          aria-describedby={`${id}-info`}
          onChange={(e) => setBase(e.target.value)}
          className="min-h-[44px] w-full rounded-xl border px-3 text-base tabular-nums"
          style={{ background: 'var(--color-charcoal)', borderColor: bad ? 'var(--color-danger-text)' : 'var(--color-control-border)', color: 'var(--color-ink)' }}
        />
        <p id={`${id}-info`} className="text-xs leading-snug" role={bad ? 'alert' : undefined} style={{ color: bad ? 'var(--color-danger-text)' : 'var(--color-ink-dim)' }}>
          {bad ? `Een getal tot ${max} kg.` : 'Wat het toestel zelf weegt, zonder schijven. Het zit in het getal dat je schrijft.'}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.label}</p>
        <Segmented<'two' | 'one'>
          tall
          label={text.label}
          value={oneTotal ? 'one' : 'two'}
          options={[{ value: 'two', label: text.twoSides }, { value: 'one', label: text.oneTotal }]}
          onChange={(v) => chooseOneTotal(v === 'one')}
        />
      </div>
      {!oneTotal && (
        <div className="flex flex-col gap-2">
          <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.write}</p>
          <Segmented<'together' | 'per_side'>
            tall
            label={text.write}
            value={twoSides ?? 'together'}
            options={[{ value: 'together', label: text.together }, { value: 'per_side', label: text.perSide }]}
            onChange={(v) => setTwoSides(v === 'per_side' ? v : undefined)}
          />
        </div>
      )}
      <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
        {text.note[loading]}
      </p>
      {held && <p className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }} role="status">{ticked ? text.held : text.heldToday}</p>}
      <div className="flex gap-3">
        <SecondaryButton onClick={onDone}>Annuleren</SecondaryButton>
        <PrimaryButton fullWidth={false} disabled={bad || held} onClick={save}>Opslaan</PrimaryButton>
      </div>
    </div>
  );
}

// `onSave` stores and makes the caller calculate the training again.
export function MachineSetupSheet({ exerciseId, ticked = false, onSave, onClose }: { exerciseId: string; ticked?: boolean; onSave: (next: StrengthSettings) => void; onClose: () => void }) {
  const { settings } = useAppData();
  const name = exerciseById(exerciseId)?.name ?? exerciseId;
  return (
    <ForgeSheet title={`${name} instellen`} sub={resolveStrengthSettings(settings.strengthModel).profile.name} onClose={onClose}>
      {(close) => <MachineSetupForm exerciseId={exerciseId} ticked={ticked} onSave={onSave} onDone={close} />}
    </ForgeSheet>
  );
}
