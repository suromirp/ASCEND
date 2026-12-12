// De bloknamen van een zelfgemaakt Krachtblok zijn gymtermen: Upper, Lower en Full body (afgesproken 8 december,
// besluit docs/beslissingen/2026-12-10-gymtermen-in-krachtblok.md). I-352 maakte ze kort Nederlands (Bovenlichaam,
// Benen, Hele lichaam) en hernoemde opgeslagen trainingen bij het opstarten; I-373 zet dat terug
// (storage/krachtblokRename.ts). Alleen de weergavenaam en de omschrijving van het sjabloon veranderen: het id
// (tpl_kb_...) en elk log blijven zoals ze zijn. De standaardsjablonen (Bovenlichaam A, Benen A) blijven Nederlands.

import type { SessionTemplate } from '../models/training';
import { isGeneratedTemplateId } from './krachtblokDraft';

const NAME_FAMILY: Readonly<Record<string, string>> = { Bovenlichaam: 'Upper', Benen: 'Lower', 'Hele lichaam': 'Full body' };

// De omschrijvingen die I-352 schreef, terug naar blockLayout.ts#DAY_KINDS (label), woord voor woord.
const I352_FOCUS: Readonly<Record<string, string>> = {
  'Hele lichaam, zware benen': 'Full body, zware benen',
  'Hele lichaam, lichte benen': 'Full body, lichte benen',
  'Hele lichaam zonder zware benen': 'Full body zonder zware benen',
  Bovenlichaam: 'Upper',
  Benen: 'Lower',
  'Benen licht': 'Lower licht',
};

// "Bovenlichaam A" wordt weer "Upper A". Alles wat niet precies een naam van I-352 is (ook een eigen naam) blijft staan.
export function gymBlockName(name: string): string {
  const m = /^(Bovenlichaam|Benen|Hele lichaam) ([A-Z])$/.exec(name);
  return m ? `${NAME_FAMILY[m[1]]} ${m[2]}` : name;
}

export function gymBlockFocus(focus: string | undefined): string | undefined {
  return focus === undefined ? undefined : I352_FOCUS[focus] ?? focus;
}

// Het teruggezette sjabloon, of undefined als er niets te veranderen valt (geen gemaakte training, of al een gymterm
// of een eigen naam).
export function restoreGeneratedTemplate(t: SessionTemplate): SessionTemplate | undefined {
  if (!isGeneratedTemplateId(t.id)) return undefined;
  const name = gymBlockName(t.name);
  const focus = gymBlockFocus(t.focus);
  if (name === t.name && focus === t.focus) return undefined;
  return { ...t, name, ...(focus !== undefined ? { focus } : {}) };
}
