// The weights your gym has, to see and correct with a dumbbell in your hand. Nothing changes until "Opslaan"; then the
// sheet shows which of your next sets moved.

import { useEffect, useRef, useState } from 'react';
import { gearKindOf, openKgOf, type GearChange, type GymGear } from '../../../engine/forge/exercises/gymGear';
import { learnedWeightsFor, learnedWeightsSummary } from '../../../engine/forge/exercises/learnedWeights';
import { hasStack } from '../../../engine/forge/exercises/machineWeights';
import type { GymProfile } from '../../../engine/forge/program/strengthSettings/gymProfile';
import { exerciseOf, type WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { gymWeightsText } from '../../../text/gymWeights';
import { formatNumberNL } from '../../../utils/number';
import { Icon } from '../../core/icons';
import { TextButton } from '../../core/TextButton';
import { Eyebrow, PrimaryButton, Segmented } from '../../core/ui';
import { Dumbbells, WeightPicker } from '../../settings/GymProfileSettings';
import type { GearSaved } from '../session/forgeWorkout/useReplan';
import { ForgeSheet, MenuRow, SheetFoot } from '../session/parts';

const text = gymWeightsText.gear;
const kg = (n: number) => formatNumberNL(n, 2);
type Tab = 'dumbbells' | 'bar' | 'machines';

function Changed({ changes, onDone }: { changes: GearChange[]; onDone: () => void }) {
  return (
    <div className="flex flex-col gap-4 pt-1">
      <section aria-label={text.changed} role="status">
        <Eyebrow>{text.changed}</Eyebrow>
        <ul className="mt-1 flex flex-col">
          {changes.map((c) => (
            <li key={c.slot} className="flex min-h-[52px] items-center gap-3 border-t first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
              <span className="min-w-0 flex-1 text-[15px] leading-snug" style={{ color: 'var(--color-ink)' }}>{c.name}</span>
              <span className="sr-only">{text.toKg(kg(c.fromKg), kg(c.toKg))}</span>
              <span aria-hidden="true" className="flex shrink-0 items-center gap-2 font-sans text-base tabular-nums">
                <span className="line-through" style={{ color: 'var(--color-ink-dim)' }}>{kg(c.fromKg)}</span>
                <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="pijlrechts" size={16} /></span>
                <span className="font-semibold" style={{ color: 'var(--color-ink)' }}>{gymWeightsText.kg(kg(c.toKg))}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <PrimaryButton onClick={onDone}>{text.done}</PrimaryButton>
    </div>
  );
}

function GearForm({ profile, workout, slot, onSave, onMachine, onDone, onUnsaved, kept, onKept }: GymGearProps & { onDone: () => void; onUnsaved: (unsaved: boolean) => void; kept: boolean; onKept: () => void }) {
  const ex = workout.find((e) => e.slot === slot);
  const machines = workout.filter((e) => hasStack(exerciseOf(e)));
  // Fixed while the sheet is open, so that a tab never jumps away under your finger.
  const [tab, setTab] = useState<Tab>(() => gearKindOf(exerciseOf(ex ?? workout[0] ?? { exerciseId: '', known: false })) ?? 'dumbbells');
  const [draft, setDraft] = useState<Partial<GymGear>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | undefined>();
  // A slow save can still land, so from then on leaving is no longer "not saving".
  const [late, setLate] = useState(false);
  const [changes, setChanges] = useState<GearChange[] | undefined>();
  const gear: GymGear = { dumbbells: profile.dumbbells, barsKg: profile.barsKg, platesKg: profile.platesKg, ...draft };
  const dirty = (Object.keys(draft) as (keyof GymGear)[]).some((k) => JSON.stringify(draft[k]) !== JSON.stringify(profile[k]));
  // After a slow save you may leave: it still counts when it lands. Before that your taps never vanish in silence.
  useEffect(() => {
    onUnsaved(dirty && !changes && problem !== text.slow);
  });
  const openKg = ex && gearKindOf(exerciseOf(ex)) === 'dumbbells' ? openKgOf(ex) : [];
  const change = (patch: Partial<GymGear>) => {
    setProblem(undefined);
    setDraft((d) => ({ ...d, ...patch }));
  };
  const save = async () => {
    setBusy(true);
    setProblem(undefined);
    const out = await onSave(draft);
    setBusy(false);
    if (out === 'slow') setLate(true);
    if (out === 'slow' || out === 'failed') setProblem(text[out]);
    else if (out.length > 0) setChanges(out);
    else onDone();
  };
  if (changes) return <Changed changes={changes} onDone={onDone} />;
  const tabs: Tab[] = machines.length > 0 ? ['dumbbells', 'bar', 'machines'] : ['dumbbells', 'bar'];
  return (
    <div className="quiet-form flex min-h-[45dvh] flex-col gap-4 pt-1">
      <Segmented<Tab> tall label={text.show} value={tab} options={tabs.map((value) => ({ value, label: text.tabs[value] }))} onChange={setTab} />
      {tab === 'dumbbells' && <Dumbbells quiet rack={gear.dumbbells} onChange={(dumbbells) => change({ dumbbells })} openKg={openKg} />}
      {tab === 'bar' && (
        <>
          <section aria-label={text.bars}>
            <p className="st-lab">{text.bars}</p>
            <WeightPicker quiet kind="bars" list={gear.barsKg} onChange={(barsKg) => change({ barsKg })} />
          </section>
          <section aria-label={text.plates}>
            <p className="st-lab">{text.plates}</p>
            <WeightPicker quiet kind="plates" list={gear.platesKg} onChange={(platesKg) => change({ platesKg })} />
          </section>
        </>
      )}
      {tab === 'machines' && (
        <div className="flex flex-col">
          {machines.map((e) => {
            const learned = learnedWeightsFor(profile, exerciseOf(e));
            return <MenuRow key={e.slot} title={e.name} sub={learnedWeightsSummary(learned?.kg ?? [], !!learned?.only)} right={<span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>} onClick={() => { if (dirty) return onKept(); onDone(); onMachine(e.slot); }} />;
          })}
        </div>
      )}
      {dirty && (
        <SheetFoot>
          {(problem ?? (kept ? text.unsaved : undefined)) && <p role="alert" className="mb-2 text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{problem ?? text.unsaved}</p>}
          <PrimaryButton disabled={busy} onClick={() => void save()}>{busy ? text.saving : text.save}</PrimaryButton>
          <TextButton tone="dim" className="w-full justify-center" disabled={busy} onClick={onDone}>{late ? text.close : text.discard}</TextButton>
        </SheetFoot>
      )}
    </div>
  );
}

interface GymGearProps {
  profile: GymProfile;
  workout: WorkoutExercise[];
  // The exercise it was opened from; `null` for the whole training.
  slot: string | null;
  onSave: (patch: Partial<GymGear>) => Promise<GearSaved>;
  // To the stands of a machine, which have a sheet of their own.
  onMachine: (slot: string) => void;
}

export function GymGearSheet({ onClose, ...form }: GymGearProps & { onClose: () => void }) {
  const unsaved = useRef(false);
  const [kept, setKept] = useState(false);
  return (
    <ForgeSheet title={text.title} sub={form.profile.name} onClose={onClose} canClose={() => !unsaved.current} onKept={() => setKept(true)}>
      {(close) => <GearForm {...form} onUnsaved={(v) => { unsaved.current = v; }} kept={kept} onKept={() => setKept(true)} onDone={close} />}
    </ForgeSheet>
  );
}
