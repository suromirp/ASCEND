// ASCEND: de oefeningen van een krachttraining zoals Forge ze plant, op één plek, zodat Forge en de melding over
// spieren voor de berg (components/MountainMuscleNotice.tsx) altijd naar dezelfde lijst kijken: het programma uit
// MacroFactor voor die week als dat er is, anders het sjabloon, met daarachter wat je na een voorstel toevoegde
// (engine/addedExercises.ts). Een ladderstap die je na een voorstel koos staat op de plek van zijn oefening
// (engine/stepSwaps.ts). Puur.

import type { ExercisePrescription, PlannedSession, SessionTemplate } from '../models/training';
import { addedSlotsFor, type AddedExercises } from './addedExercises';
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
// Bijvullen (soort topup, I-387) is nog niet gebouwd: dan de gewone lijst.
function withForgeAdd(own: ExercisePrescription[], templateId: string, model: SlotModel, date: string, r: SlotRow): ExercisePrescription[] {
  const add = r.row?.forgeAdd;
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
