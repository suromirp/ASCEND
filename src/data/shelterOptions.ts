// The three choices for sleeping on the way, shared by the start, "Doel aanpassen" and the settings. Only data, so
// the settings do not pull in the logic of a trek.

import type { TrekShelter } from '../models/goals';

export const SHELTER_OPTIONS: { id: TrekShelter; label: string; note: string }[] = [
  { id: 'tent', label: 'Met tent', note: 'Tent, slaapzak en kookspullen gaan mee.' },
  { id: 'hut', label: 'In hutten', note: 'Van hut naar hut, zonder tent en kookspullen.' },
  { id: 'both', label: 'Hutten en tent', note: 'Soms een hut, soms de tent. De tent gaat altijd mee.' },
];

export const SHELTER_CHOICE_OPTIONS = SHELTER_OPTIONS.map((o) => ({ value: o.id, label: o.label, note: o.note }));
