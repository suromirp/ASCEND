// ASCEND: een nieuw Krachtblok vlak na het vorige werkt dat blok bij (I-350, engine/strengthProgram.ts#strengthBlockWrite).
// Alles wat aan het blok-id hangt volgt het id waaronder het blok echt wordt opgeslagen: de nadruk van het voorstel
// (forgePlan[nieuw id]) verhuist naar forgePlan[opgeslagen id]. Historie in dat blok (lichte weken, de vragen) blijft
// zoals ze er al stond en wordt nooit herschreven.

import type { ForgePlanEntry, StrengthSettings } from './strengthSettings';

const HISTORY = ['lightWeeks', 'lightAsked', 'restartAsked', 'rampFull', 'rampRows', 'rampAsked'] as const;

// Geeft de instellingen met forgePlan[from] onder `to`; undefined als er niets te verhuizen valt.
export function moveForgePlanEntry(model: StrengthSettings | undefined, from: string, to: string): StrengthSettings | undefined {
  const plan = model?.forgePlan;
  if (!model || !plan || from === to || !plan[from]) return undefined;
  const moved = plan[from] as ForgePlanEntry;
  const kept = (plan[to] ?? {}) as ForgePlanEntry;
  const entry: Record<string, unknown> = { ...kept };
  // De keuze van het voorstel (nadruk) komt van het nieuwe blok; de historie van het blok dat blijft gaat voor.
  for (const k of Object.keys(moved) as (keyof ForgePlanEntry)[]) {
    if ((HISTORY as readonly string[]).includes(k) && kept[k] !== undefined) continue;
    entry[k] = moved[k];
  }
  if (!('focus' in moved)) delete entry.focus;
  // De opbouw (I-385) hoort bij het Akkoord: zonder opbouw in het voorstel begint het blok op het volle volume.
  if (!('ramp' in moved)) delete entry.ramp;
  // Het niveau van de start (I-430 stap 3) hoort ook bij het Akkoord.
  if (!('level' in moved)) delete entry.level;
  const next: Record<string, ForgePlanEntry> = { ...plan, [to]: entry as ForgePlanEntry };
  delete next[from];
  return { ...model, forgePlan: next };
}
