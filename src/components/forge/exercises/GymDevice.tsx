import { useId, useState } from 'react';
import { exerciseById } from '../../../data/exercises';
import { gymSwitchLine } from '../../../engine/forge/exercises/gymSwitch';
import { baseKgBad, currentSetup, readKg, withSavedMachineSetup } from '../../../engine/forge/exercises/gymDevice';
import { MACHINE_SETUP_LIMITS, type GymProfile, type MachineLoading } from '../../../engine/forge/program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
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

function MachineSetupForm({ exerciseId, onSave, onDone }: { exerciseId: string; onSave: (next: StrengthSettings) => void; onDone: () => void }) {
  const { settings } = useAppData();
  const profile = resolveStrengthSettings(settings.strengthModel).profile;
  const now = currentSetup(profile, exerciseId);
  const id = useId();
  const [base, setBase] = useState(now?.baseKg !== undefined ? formatNumberNL(now.baseKg, 2) : '');
  const [loading, setLoading] = useState<MachineLoading>(now?.loading ?? 'total');
  const kg = readKg(base);
  const bad = baseKgBad(kg);
  const save = () => {
    if (bad) return;
    onSave(withSavedMachineSetup(settings.strengthModel, profile, exerciseId, { today: todayISO(), kg, loading }));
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
          {bad ? `Een getal tot ${MACHINE_SETUP_LIMITS.maxBaseKg} kg.` : 'Wat het toestel zelf weegt, zonder schijven. Het zit in het getal dat je schrijft.'}
        </p>
      </div>
      <Segmented<MachineLoading>
        tall
        label="Laden"
        value={loading}
        options={[
          { value: 'total', label: 'Totaal', aria: 'Laden: totaal van beide kanten' },
          { value: 'per_side', label: 'Per kant', aria: 'Laden: gewicht van één kant' },
        ]}
        onChange={setLoading}
      />
      <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
        {loading === 'per_side' ? 'Je schrijft het gewicht van één kant. De eerste set daarna is een meetset.' : 'Je schrijft het totaal van beide kanten.'}
      </p>
      <div className="flex gap-3">
        <SecondaryButton onClick={onDone}>Annuleren</SecondaryButton>
        <PrimaryButton fullWidth={false} disabled={bad} onClick={save}>Opslaan</PrimaryButton>
      </div>
    </div>
  );
}

// `onSave` stores and makes the caller calculate the training again.
export function MachineSetupSheet({ exerciseId, onSave, onClose }: { exerciseId: string; onSave: (next: StrengthSettings) => void; onClose: () => void }) {
  const { settings } = useAppData();
  const name = exerciseById(exerciseId)?.name ?? exerciseId;
  return (
    <ForgeSheet title={`${name} instellen`} sub={resolveStrengthSettings(settings.strengthModel).profile.name} onClose={onClose}>
      {(close) => <MachineSetupForm exerciseId={exerciseId} onSave={onSave} onDone={close} />}
    </ForgeSheet>
  );
}
