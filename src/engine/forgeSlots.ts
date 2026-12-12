// ASCEND: de oefeningen van een krachttraining zoals Forge ze plant, op één plek, zodat Forge en de melding over
// spieren voor de berg (components/MountainMuscleNotice.tsx) altijd naar dezelfde lijst kijken: het programma uit
// MacroFactor voor die week als dat er is, anders het sjabloon, met daarachter wat je na een voorstel toevoegde
// (engine/addedExercises.ts). Een ladderstap die je na een voorstel koos staat op de plek van zijn oefening
// (engine/stepSwaps.ts). Puur.

import type { ExercisePrescription, ForgeAdd, PlannedSession, SessionTemplate } from '../models/training';
import { EXERCISES } from '../data/exercises';
import { addedSlotsFor, type AddedExercises } from './addedExercises';
import { fillSlotFor, withExtraSet } from './muscleBudget';
import { programExercisesFor } from './macrofactorProgram';
import { validForgeAdd } from './sessionMerge';
import { withStepSwaps, type StepSwaps } from './stepSwaps';
import type { StoredStrengthProgram } from './strengthProgramStore';

// De plekken van het programma of het sjabloon, voor stappen en toevoegingen: waar een stap (`from`) tegen klopt.
export function baseSlotsFor(
  template: Pick<SessionTemplate, 'id' | 'exercises'>,
  model: { program?: StoredStrengthProgram; addedExercises?: AddedExercises; stepSwaps?: StepSwaps } | undefined,
  date: string,
): ExercisePrescription[] {
  return programExercisesFor(model?.program, template.id, date) ?? template.exercises ?? [];
}

type SlotModel = { program?: StoredStrengthProgram; addedExercises?: AddedExercises; stepSwaps?: StepSwaps } | undefined;

// De rij zelf, voor wat een voorstel met Akkoord op die ene dag anders zette (I-382, `forgeAdd` soort merge): de
// samengevoegde lijst van de gastheer. `templateOf` vindt het sjabloon van de gast. Zonder rij of zonder geldige
// toevoeging: de gewone lijst.
export interface SlotRow {
  row?: Pick<PlannedSession, 'forgeAdd'>;
  templateOf?: (id: string) => Pick<SessionTemplate, 'id' | 'exercises'> | undefined;
  // De gasten waarvan de samenvoeging nu geldt (engine/sessionMerge.ts#mergedGuestIds). Alleen dan de samengevoegde
  // lijst: een gastheer naar een andere week, een overgeslagen gast of een gast met een eigen log geeft de gewone lijst
  // (Warden M3).
  merged?: ReadonlySet<string>;
  // De rijen met een log (bijvullen, I-387): krijgt de gemiste training alsnog een log, dan vervalt het bijvullen.
  logged?: ReadonlySet<string | undefined>;
  // De gemiste rijen die ingehaald zijn (engine/sessionMerge.ts#caughtUpFromIds): dan vervalt het bijvullen ook.
  caughtUp?: ReadonlySet<string>;
}

export function forgeSlotsFor(
  template: Pick<SessionTemplate, 'id' | 'exercises'>,
  model: SlotModel,
  date: string,
  row?: SlotRow,
): ExercisePrescription[] {
  const base = withStepSwaps(baseSlotsFor(template, model, date), model, template.id);
  const own = [...base, ...addedSlotsFor(model, template.id, base)];
  return row?.row?.forgeAdd ? withForgeAdd(own, template.id, model, date, row) : own;
}

// Samenvoegen (engine/mergeSessions.ts#forgeAddFor): de lijst is precies de slots uit `add`, in die volgorde, elk met
// de sets van Akkoord. Een slot dat niet meer bestaat (een ander programma, een sjabloon weg) valt weg; blijft er niets
// van de gast over, dan de gewone lijst. Een slot-id dat de gastheer al heeft wordt bij de gast `samen:<id>`.
// Bijvullen (soort topup, I-387, engine/forgeShortfall.ts): de eigen lijst met de sets erbij van Akkoord en de nieuwe
// isolatieoefeningen achteraan. Het vervalt als een gemiste training alsnog een log kreeg of samengevoegd is.
function withForgeAdd(own: ExercisePrescription[], templateId: string, model: SlotModel, date: string, r: SlotRow): ExercisePrescription[] {
  const add = r.row?.forgeAdd;
  if (validForgeAdd(add) && add.kind === 'topup') return add.from.some((id) => r.logged?.has(id) || r.merged?.has(id) || r.caughtUp?.has(id)) ? own : withTopUp(own, add.add);
  if (!validForgeAdd(add) || add.kind !== 'merge' || !add.from.some((id) => r.merged?.has(id))) return own;
  const guestSlots = new Map<string, ExercisePrescription[]>();
  const slotsOf = (id: string): ExercisePrescription[] => {
    if (id === templateId) return own;
    if (!guestSlots.has(id)) {
      const t = r.templateOf?.(id);
      guestSlots.set(id, t ? forgeSlotsFor(t, model, date) : []);
    }
    return guestSlots.get(id)!;
  };
  const used = new Set<string>();
  let fromGuest = false;
  const out: ExercisePrescription[] = [];
  for (const item of add.add) {
    if (!('templateId' in item)) continue;
    const slot = slotsOf(item.templateId).find((s) => s.id === item.slot);
    if (!slot) continue;
    const id = used.has(slot.id) ? `samen:${slot.id}` : slot.id;
    if (used.has(id)) continue;
    used.add(id);
    if (item.templateId !== templateId) fromGuest = true;
    out.push({ ...slot, id, sets: item.sets, ...(slot.setTargets && slot.setTargets.length > 0 ? { setTargets: slot.setTargets.slice(0, item.sets) } : {}) });
  }
  return fromGuest ? out : own;
}

// Bijvullen: een set erbij op een bestaand slot (een slot dat niet meer bestaat valt weg), een nieuwe oefening als
// `budget:<id>` (muscleBudget.ts#fillSlotFor), hoogstens één keer.
export function withTopUp(own: readonly ExercisePrescription[], items: ForgeAdd['add']): ExercisePrescription[] {
  const out = [...own];
  for (const item of items) {
    if ('plus' in item) {
      const i = out.findIndex((s) => s.id === item.slot);
      if (i < 0) continue;
      for (let k = 0; k < item.plus; k++) out[i] = withExtraSet(out[i]);
    } else if ('exerciseId' in item) {
      const exercise = EXERCISES.find((e) => e.id === item.exerciseId);
      if (!exercise) continue;
      const slot = fillSlotFor(exercise, item.sets);
      if (!out.some((s) => s.id === slot.id)) out.push(slot);
    }
  }
  return out;
}
