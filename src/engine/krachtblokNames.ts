// De bloknamen van een zelfgemaakt Krachtblok (I-352): Bovenlichaam, Benen, Hele lichaam. Vroeger stonden ze Engels
// (Upper A, Lower A, Full body A); opgeslagen trainingen worden bij het opstarten omgezet
// (storage/krachtblokRename.ts). Alleen de weergavenaam en de omschrijving van het sjabloon veranderen: het id (tpl_kb_...)
// en elk log blijven zoals ze zijn, en een log met de oude naam wijst nog steeds naar hetzelfde sjabloon.

import type { SessionTemplate } from '../models/training';
import { isGeneratedTemplateId } from './krachtblokDraft';

const NAME_FAMILY: Readonly<Record<string, string>> = { Upper: 'Bovenlichaam', Lower: 'Benen', 'Full body': 'Hele lichaam' };

// De oude omschrijvingen van een dag (weekFromRules.ts#DAY_LABEL), woord voor woord.
const OLD_FOCUS: Readonly<Record<string, string>> = {
  'Full body, zware benen': 'Hele lichaam, zware benen',
  'Full body, lichte benen': 'Hele lichaam, lichte benen',
  'Full body zonder zware benen': 'Hele lichaam zonder zware benen',
  Upper: 'Bovenlichaam',
  Lower: 'Benen',
  'Lower licht': 'Benen licht',
};

// "Upper A" wordt "Bovenlichaam A". Alles wat niet precies een oude naam is (ook een eigen naam) blijft staan.
export function dutchBlockName(name: string): string {
  const m = /^(Upper|Lower|Full body) ([A-Z])$/.exec(name);
  return m ? `${NAME_FAMILY[m[1]]} ${m[2]}` : name;
}

export function dutchBlockFocus(focus: string | undefined): string | undefined {
  return focus === undefined ? undefined : OLD_FOCUS[focus] ?? focus;
}

// Het omgezette sjabloon, of undefined als er niets te veranderen valt (geen gemaakte training of al Nederlands).
export function renameGeneratedTemplate(t: SessionTemplate): SessionTemplate | undefined {
  if (!isGeneratedTemplateId(t.id)) return undefined;
  const name = dutchBlockName(t.name);
  const focus = dutchBlockFocus(t.focus);
  if (name === t.name && focus === t.focus) return undefined;
  return { ...t, name, ...(focus !== undefined ? { focus } : {}) };
}
