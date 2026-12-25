// A place in a training is not an exercise: the light start with strength puts another one on the same place. What came
// back lapses when its place no longer holds the exercise you left out, or a leg press would turn into a barbell squat.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { exerciseKey } from '../program/strengthHistory';
import { forgeSlotsFor } from './forgeSlots';
import { leftOutItemKey } from './leftOutPain';

/** The items of trainings still to come whose place holds another exercise now, or none at all. */
export function replacedItemsOf(sessions: readonly PlannedSession[], templates: readonly SessionTemplate[], logs: readonly SessionLog[], model: Parameters<typeof forgeSlotsFor>[1]): ReadonlySet<string> {
  const done = new Set(logs.map((l) => l.plannedSessionId));
  return new Set(sessions.flatMap((host) => {
    if (host.forgeAdd?.kind !== 'catchup' || done.has(host.id)) return [];
    return host.forgeAdd.add.flatMap((item) => {
      const facts = 'slot' in item ? logs.find((l) => l.id === item.fromId)?.leftOut : undefined;
      if (!facts || !('slot' in item)) return [];
      // More sets on an own exercise point at the place in the receiving training, so there any exercise of the log counts.
      const own = 'templateId' in item;
      const template = templates.find((t) => t.id === (own ? item.templateId : host.templateId));
      const slot = template && forgeSlotsFor(template, model, host.scheduledDate).find((s) => s.id === item.slot);
      const same = !!slot && facts.some((f) => (!own || f.slot === item.slot) && exerciseKey(f.slot, f.name).key === exerciseKey(slot.id, slot.exerciseName).key);
      return same ? [] : [leftOutItemKey(item, host.scheduledDate)];
    });
  }));
}
