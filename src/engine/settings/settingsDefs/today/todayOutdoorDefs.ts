// Moon, UV, clothing, motion, haptics and sky.

import { SKY_NIGHT_HOURS } from '../../skySettings';
import { settingsText } from '../../../../text/settings';
import { B, def } from '../parts';
import type { SettingDef } from '../types';

export const TODAY_OUTDOOR_CHOICES = {
  beweging: def({
    group: settingsText.groups.app,
    title: 'Beweging',
    line: 'Hoeveel de app beweegt. Beperkte beweging van je telefoon gaat voor.',
    advice: 'full' as 'full' | 'calm' | 'off',
    help: 'beweging',
    options: [
      { value: 'full', label: 'Normaal', note: 'Tikfeedback, overgangen, vullen en optellen', short: 'Normaal' },
      { value: 'calm', label: 'Rustig', note: 'Alleen tikfeedback en overgangen', short: 'Rustig' },
      { value: 'off', label: 'Uit', note: 'Alles staat meteen op zijn plek', short: 'Uit' },
    ],
  }),
  lucht: def({
    group: settingsText.groups.app,
    title: 'Lucht bovenaan',
    line: 'De lichte lucht bovenaan een tab, of een donkere voor de avond.',
    advice: 'auto' as 'auto' | 'day' | 'night',
    help: 'lucht',
    options: [
      { value: 'auto', label: 'Op tijd', note: 'Licht overdag, donker in de avond en nacht', short: 'Op tijd' },
      { value: 'day', label: 'Altijd licht', short: 'Altijd licht' },
      { value: 'night', label: 'Altijd donker', short: 'Altijd donker' },
    ],
  }),
  luchtVanaf: def({
    group: settingsText.groups.app,
    title: 'Donker vanaf',
    line: 'Bij Zonsondergang volgt de lucht de echte zonsondergang en zonsopkomst op je plek. Een vaste tijd wordt om 07:00 weer licht.',
    advice: 'zon' as string,
    help: 'lucht',
    time: { ...SKY_NIGHT_HOURS, prefix: 'Vanaf ' },
    options: [
      { value: 'zon', label: 'Zonsondergang', note: 'Donker na zonsondergang, licht bij zonsopkomst', short: 'Zonsondergang' },
    ],
  }),
} as const;

export const TODAY_OUTDOOR: SettingDef[] = [
  {
    id: 'maanstand',
    page: 'laat-zien',
    place: { row: true },
    title: 'Maanstand bij een avondtocht',
    note: 'Bij een avondtocht of een tocht met bivak één regel als het volle of nieuwe maan is.',
    keywords: ['maan', 'volle maan', 'nieuwe maan', 'avond', 'donker', 'lamp', 'bivak', 'tocht', 'weer en kleding'],
  },
  {
    id: 'weerruil',
    page: 'laat-zien',
    place: { row: true },
    title: 'Ruilen bij slecht weer',
    note: 'Een voorstel om een buitentraining te ruilen als het weer slecht wordt.',
    keywords: ['weer', 'ruilen', 'verplaatsen', 'regen', 'storm', 'onweer', 'voorstel', 'weer en kleding'],
  },
  {
    id: 'uv-hoogte',
    page: 'laat-zien',
    place: { row: true },
    title: 'UV en hoogte bij buiten',
    note: 'Bij een training buiten staat de UV-index bij het weer vanaf 3, en de hoogte van je plek vanaf 1000 m.',
    keywords: ['uv', 'uv-index', 'zon', 'zonnebrand', 'insmeren', 'hoogte', 'berg', 'meter', 'buiten', 'weer en kleding'],
  },
  {
    id: 'kledingadvies',
    page: 'laat-zien',
    place: { row: true },
    title: 'Kledingadvies',
    note: 'Bij een buitentraining een paar regels over wat je aantrekt, op basis van het weer.',
    keywords: ['kleding', 'jas', 'muts', 'handschoenen', 'aantrekken', 'warm', 'koud', 'regenjas', 'windjack', 'zonnebrand', 'lampje', 'weer', 'weer en kleding'],
  },
  {
    id: 'kleding-voorkeur',
    page: 'app',
    place: { in: 'bundel-weer' },
    title: 'Je kleding',
    note: 'Wat er over je kleding geleerd is, met Terug naar de standaard.',
    keywords: ['kleding', 'voorkeur', 'te warm', 'te koud', 'terugzetten', 'standaard', 'reset', 'leren', 'weer en kleding', 'terug naar de standaard'],
    help: true,
    helpKey: 'kleding',
    showWhen: [B.clothing],
  },
  {
    id: 'bundel-gevoel',
    page: 'app',
    place: { row: true },
    title: 'Geluid en gevoel',
    search: false,
    sheet: { eyebrow: settingsText.groups.app, title: 'Geluid en gevoel', line: 'Hoe de app beweegt, trilt en klinkt.' },
  },
  {
    id: 'beweging',
    page: 'app',
    place: { in: 'bundel-gevoel' },
    title: 'Beweging',
    note: 'Hoeveel de app beweegt: tikfeedback, ringen die vollopen, getallen die optellen.',
    keywords: ['beweging', 'animatie', 'animaties', 'rustig', 'reduced motion', 'knipperen', 'puls', 'adem', 'overgang', 'uit'],
    help: true,
    choice: { key: 'beweging', def: TODAY_OUTDOOR_CHOICES.beweging },
  },
  {
    id: 'trillen',
    page: 'app',
    place: { in: 'bundel-gevoel' },
    title: 'Trillen',
    note: 'Een korte tik in je hand bij een schakelaar, een afgevinkte set, een training oppakken en Akkoord.',
    keywords: ['trillen', 'trilling', 'haptisch', 'tik', 'vibratie', 'feedback'],
    help: true,
  },
  {
    id: 'lucht',
    page: 'app',
    place: { row: true },
    title: 'Lucht bovenaan',
    note: 'De lichte lucht bovenaan een tab, op tijd, altijd licht of altijd donker.',
    keywords: ['lucht', 'donker', 'nacht', 'avond', 'licht', 'donkere modus', 'dark', 'thema', 'bergen', 'wit', 'fel'],
    help: true,
    choice: { key: 'lucht', def: TODAY_OUTDOOR_CHOICES.lucht },
  },
  {
    id: 'lucht-vanaf',
    page: 'app',
    place: { in: 'lucht' },
    title: 'Donker vanaf',
    note: 'Zonsondergang, of een vast uur waarop de lucht donker wordt.',
    keywords: ['lucht', 'donker', 'nacht', 'avond', 'tijd', 'uur', 'vanaf', 'zon', 'zonsondergang', 'zonsopkomst', 'licht', 'lucht bovenaan'],
    choice: { key: 'luchtVanaf', def: TODAY_OUTDOOR_CHOICES.luchtVanaf },
    showWhen: [B.skyAuto],
  },
];
