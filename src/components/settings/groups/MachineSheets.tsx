// The sheets for the gym and the weights per machine. What a tap does is in engine/forge/exercises/machineWeights.ts.

import { useId, useState } from 'react';
import { EXERCISES } from '../../../data/exercises';
import {
  addOnSource,
  addOnsFor,
  allProfiles,
  formatAddOns,
  hasStack,
  MAX_GYM_PROFILES,
  profileNameProblem,
  withActiveProfile,
  withNewProfile,
} from '../../../engine/forge/exercises/machineWeights';
import { learnedWeightCount, learnedWeightsFor, learnedWeightsSummary } from '../../../engine/forge/exercises/learnedWeights';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { withProfile } from '../../../engine/forge/program/strengthSettings/strengthSettingsChange';
import { useAppData } from '../../../state/AppDataContext';
import { ExerciseAddOnSheet, GymAddOnForm } from '../../forge/exercises/AddOnWeights';
import { MachineWeightsSheet } from '../../forge/exercises/MachineWeights';
import { Icon } from '../../core/icons';
import { PrimaryButton, SecondaryButton } from '../../core/ui';
import { SettingsRow } from '../SettingsList';
import { ChoiceSheet, Sheet } from '../Sheet';

const STACK_EXERCISES = EXERCISES.filter(hasStack).sort((a, b) => a.name.localeCompare(b.name));

// The machines with settings in this gym (engine/forge/exercises/learnedWeights.ts).
export function MachineListSheet({ onClose }: { onClose: () => void }) {
  const { settings } = useAppData();
  const profile = resolveStrengthSettings(settings.strengthModel).profile;
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const withList = STACK_EXERCISES.filter((e) => learnedWeightCount(profile, e) > 0);
  const without = STACK_EXERCISES.filter((e) => learnedWeightCount(profile, e) === 0);
  return (
    <>
      <Sheet eyebrow="Je sportschool" title="Standen per toestel" line={`Voor ${profile.name}.`} onClose={onClose}>
        <p className="st-hint" style={{ marginLeft: 0 }}>Forge onthoudt wat je op een toestel intikt. Hier zie je het en pas je het aan.</p>
        {withList.length > 0 ? (
          <div className="st-list">
            {withList.map((e) => {
              const learned = learnedWeightsFor(profile, e);
              return <SettingsRow key={e.id} id={`tg-${e.id}`} title={e.name} value={learnedWeightsSummary(learned?.kg ?? [], !!learned?.only)} onClick={() => setEditing(e.id)} />;
            })}
          </div>
        ) : (
          <p className="st-hint" style={{ marginLeft: 0 }}>Nog geen toestel met standen. Voeg er een toe, of tik een gewicht in tijdens een training.</p>
        )}
        <div className="st-list" style={{ marginTop: 12 }}>
          <button type="button" className="st-more" onClick={() => setAdding(true)}>
            <span>Toestel toevoegen</span>
            <Icon name="verder" size={16} />
          </button>
        </div>
      </Sheet>
      {adding && (
        <ChoiceSheet<string>
          eyebrow="Standen per toestel"
          title="Welk toestel?"
          options={without.map((e) => ({ value: e.id, label: e.name }))}
          value=""
          onPick={(id) => setEditing(id)}
          onClose={() => setAdding(false)}
        />
      )}
      {editing && <MachineWeightsSheet exerciseId={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

// A loose plate or magnet for the whole gym, and the machines that differ from it.
export function AddOnSheet({ onClose }: { onClose: () => void }) {
  const { settings } = useAppData();
  const profile = resolveStrengthSettings(settings.strengthModel).profile;
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const own = STACK_EXERCISES.filter((e) => addOnSource(profile, e) !== 'gym');
  const rest = STACK_EXERCISES.filter((e) => addOnSource(profile, e) === 'gym');
  return (
    <>
      <Sheet eyebrow="Je sportschool" title="Tussengewichten" line={`Voor ${profile.name}.`} onClose={onClose}>
        {(close) => (
          <>
            <GymAddOnForm onDone={close} />
            <p className="st-hint" style={{ marginLeft: 0, marginTop: 16 }}>
              {own.length > 0 ? 'Toestellen die het anders doen:' : 'Geen toestel doet het anders dan de sportschool.'}
            </p>
            {own.length > 0 && (
              <div className="st-list">
                {own.map((e) => (
                  <SettingsRow key={e.id} id={`ta-${e.id}`} title={e.name} value={formatAddOns(addOnsFor(profile, e))} onClick={() => setEditing(e.id)} />
                ))}
              </div>
            )}
            <div className="st-list" style={{ marginTop: 12 }}>
              <button type="button" className="st-more" onClick={() => setAdding(true)}>
                <span>Toestel toevoegen</span>
                <Icon name="verder" size={16} />
              </button>
            </div>
          </>
        )}
      </Sheet>
      {adding && (
        <ChoiceSheet<string>
          eyebrow="Tussengewichten"
          title="Welk toestel?"
          options={rest.map((e) => ({ value: e.id, label: e.name }))}
          value=""
          onPick={(id) => setEditing(id)}
          onClose={() => setAdding(false)}
        />
      )}
      {editing && <ExerciseAddOnSheet exerciseId={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function GymNameSheet({ mode, onClose }: { mode: 'new' | 'rename'; onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  const profile = resolveStrengthSettings(settings.strengthModel).profile;
  const [name, setName] = useState(mode === 'rename' ? profile.name : '');
  const [touched, setTouched] = useState(false);
  const id = useId();
  const problem = profileNameProblem(settings.strengthModel, name, mode === 'rename' ? profile.id : undefined);
  const save = () => {
    if (problem) return setTouched(true);
    const next = mode === 'new' ? withNewProfile(settings.strengthModel, name) : withProfile(settings.strengthModel, { name: name.trim().slice(0, 40) });
    const clean = next ? normalizeStrengthSettings(next) : undefined;
    if (clean) void updateSettings({ strengthModel: clean });
  };
  return (
    <Sheet eyebrow="Je sportschool" title={mode === 'new' ? 'Nieuwe sportschool' : 'Naam van de sportschool'} line={mode === 'new' ? 'Je begint met de stangen, schijven en dumbbells van de huidige.' : undefined} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-3 pb-2">
          <label htmlFor={id} className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Naam</label>
          <input
            id={id}
            type="text"
            value={name}
            maxLength={40}
            autoComplete="off"
            onChange={(e) => {
              setName(e.target.value);
              setTouched(true);
            }}
            className="min-h-[44px] w-full rounded-xl border px-3 text-base"
            style={{ background: 'var(--color-charcoal)', borderColor: touched && problem ? 'var(--color-danger-text)' : 'var(--color-control-border)', color: 'var(--color-ink)' }}
          />
          {touched && problem && <p className="text-xs" role="alert" style={{ color: 'var(--color-danger-text)' }}>{problem}</p>}
          <div className="flex gap-3">
            <SecondaryButton onClick={close}>Annuleren</SecondaryButton>
            <PrimaryButton
              fullWidth={false}
              disabled={!!problem}
              onClick={() => {
                if (problem) return;
                save();
                close();
              }}
            >
              Opslaan
            </PrimaryButton>
          </div>
        </div>
      )}
    </Sheet>
  );
}

// The gym you train in now. A new strength training remembers it, and what ASCEND learns about the weights of machines
// is per gym.
export function GymProfileSheet({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  const [naming, setNaming] = useState<'new' | 'rename' | null>(null);
  const profiles = allProfiles(settings.strengthModel);
  const active = resolveStrengthSettings(settings.strengthModel).profile;
  return (
    <>
      <ChoiceSheet<string>
        eyebrow="Je sportschool"
        title="Sportschool"
        line="Waar je nu traint. De gewichten van toestellen horen bij deze keuze."
        options={profiles.map((p) => ({ value: p.id, label: p.name }))}
        value={active.id}
        keepOpen
        helpKey="gymProfiel"
        onPick={(id) => {
          const next = normalizeStrengthSettings(withActiveProfile(settings.strengthModel, id));
          if (next) void updateSettings({ strengthModel: next });
        }}
        onClose={onClose}
        footer={
          <div className="st-list" style={{ marginTop: 12 }}>
            <button type="button" className="st-more" onClick={() => setNaming('rename')}>
              <span>Naam veranderen</span>
              <Icon name="verder" size={16} />
            </button>
            {profiles.length < MAX_GYM_PROFILES && (
              <button type="button" className="st-more" onClick={() => setNaming('new')}>
                <span>Sportschool toevoegen</span>
                <Icon name="verder" size={16} />
              </button>
            )}
          </div>
        }
      />
      {naming && <GymNameSheet mode={naming} onClose={() => setNaming(null)} />}
    </>
  );
}
