// The names of generated trainings are gym terms: Upper, Lower and Full body. An earlier boot step stored them in
// Dutch, and this turns them back (strengthBlockRename.ts). Only the name and description of the template change, never
// the id or a log. The built-in templates (Bovenlichaam A) stay Dutch.

import type { SessionTemplate } from '../../../models/training';
import { isGeneratedTemplateId } from './strengthBlockDraft';

const NAME_FAMILY: Readonly<Record<string, string>> = { Bovenlichaam: 'Upper', Benen: 'Lower', 'Hele lichaam': 'Full body' };

// The descriptions the earlier step wrote, back to the labels in DAY_KINDS, word for word.
const I352_FOCUS: Readonly<Record<string, string>> = {
  'Hele lichaam, zware benen': 'Full body, zware benen',
  'Hele lichaam, lichte benen': 'Full body, lichte benen',
  'Hele lichaam zonder zware benen': 'Full body zonder zware benen',
  Bovenlichaam: 'Upper',
  Benen: 'Lower',
  'Benen licht': 'Lower licht',
};

/**
 * "Bovenlichaam A" becomes "Upper A" again. Anything that is not exactly such a name, also a name of your own, stays.
 */
export function gymBlockName(name: string): string {
  const m = /^(Bovenlichaam|Benen|Hele lichaam) ([A-Z])$/.exec(name);
  return m ? `${NAME_FAMILY[m[1]]} ${m[2]}` : name;
}

export function gymBlockFocus(focus: string | undefined): string | undefined {
  return focus === undefined ? undefined : I352_FOCUS[focus] ?? focus;
}

/** Undefined when there is nothing to change. */
export function restoreGeneratedTemplate(t: SessionTemplate): SessionTemplate | undefined {
  if (!isGeneratedTemplateId(t.id)) return undefined;
  const name = gymBlockName(t.name);
  const focus = gymBlockFocus(t.focus);
  if (name === t.name && focus === t.focus) return undefined;
  return { ...t, name, ...(focus !== undefined ? { focus } : {}) };
}
