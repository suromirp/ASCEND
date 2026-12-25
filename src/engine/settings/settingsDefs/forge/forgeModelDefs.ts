// How sets, fatigue and pauses count.

import { B, def } from '../parts';
import type { SettingDef } from '../types';

export const TICK_TARGET_NOTE = 'Vink je een set af zonder te kiezen, dan telt het doel als wat je over had, behalve bij twijfel.';
export const KEPT_TARGET_NOTE = 'Liet je bij een set die anders ging het doel staan, dan rekent Forge dat als wat je over had.';

export const FORGE_MODEL_CHOICES = {
  werksets: def({
    group: 'Kracht',
    title: 'Werksets',
    line: 'Door vermoeidheid til je per set iets minder.',
    advice: 'descending' as 'descending' | 'equal',
    options: [
      { value: 'descending', label: 'Dalend', note: 'Elke set een tikje lichter' },
      { value: 'equal', label: 'Gelijk', note: 'Alle sets hetzelfde gewicht' },
    ],
  }),
  vermoeidheid: def({
    group: 'Kracht',
    title: 'Vermoeidheid per set',
    line: 'Hoeveel kracht elke werkset de volgende kost.',
    advice: 'learned' as 'learned' | 'fixed',
    help: 'forgeVermoeidheid',
    options: [
      { value: 'learned', label: 'Leren per oefening', note: 'Uit je eigen sets, met jouw eigen daling als start', short: 'Leren' },
      { value: 'fixed', label: 'Vast 3%', note: 'Voor elke oefening hetzelfde', short: 'Vast 3%' },
    ],
  }),
} as const;

export const FORGE_MODEL: SettingDef[] = [
  {
    id: 'bundel-rekenmodel',
    page: 'forge',
    place: { row: true, advanced: true },
    title: 'Rekenmodel',
    search: false,
    sheet: { eyebrow: 'Kracht', title: 'Rekenmodel', line: 'Hoe Forge rekent. Het advies is meestal goed.' },
    help: true,
    helpKey: 'bundelRekenmodel',
    showWhen: [B.forge],
  },
  {
    id: 'forge-rekent-mee',
    page: 'forge',
    place: { in: 'bundel-rekenmodel' },
    title: 'Forge rekent mee',
    note: 'Forge schat je herhalingen bij een ander gewicht, stelt na een set de volgende bij en zet na de bovenkant van het bereik de volgende keer een stap zwaarder klaar.',
    keywords: ['forge', 'kracht', 'rekent mee', 'meerekenen', 'herhalingen', 'schatten', 'zwaarder', 'ophogen', 'automatisch', 'volgende set', 'rekenmodel'],
    help: true,
    helpKey: 'forgeRekentMee',
    showWhen: [B.forge],
  },
  {
    id: 'forge-afvinken-doel',
    page: 'forge',
    // A row of its own on the page; the reading sheet in Forge can change it too.
    place: { row: true },
    title: 'Afvinken telt als het doel',
    note: TICK_TARGET_NOTE,
    keywords: ['forge', 'kracht', 'afvinken', 'rir', 'over', 'reserve', 'doel', 'aangenomen', 'bevestigd', 'hoeveel over', 'rekenmodel'],
    help: true,
    helpKey: 'forgeAfvinkenDoel',
    showWhen: [B.forge],
  },
  {
    id: 'forge-gelaten-doel',
    page: 'forge',
    // In the sheet of the calculation model, because the Forge page is at its limit of rows; the reading sheet can
    // change it too.
    place: { in: 'bundel-rekenmodel' },
    title: 'Gelaten doel telt als antwoord',
    note: KEPT_TARGET_NOTE,
    keywords: ['forge', 'kracht', 'bolletje', 'rir', 'over', 'reserve', 'doel', 'gelaten', 'laten staan', 'antwoord', 'hoeveel over', 'rekenmodel'],
    help: true,
    helpKey: 'forgeGelatenDoel',
    showWhen: [B.forge],
  },
  {
    id: 'forge-sets',
    page: 'forge',
    place: { in: 'bundel-rekenmodel' },
    title: 'Werksets dalend of gelijk',
    rowTitle: 'Werksets',
    adviceTitle: 'Werksets',
    note: 'Of elke volgende set een tikje lichter is door vermoeidheid, of alle sets gelijk.',
    keywords: ['forge', 'kracht', 'sets', 'vermoeidheid', 'dalend', 'gelijk', 'gewicht per set', 'rekenmodel'],
    choice: { key: 'werksets', def: FORGE_MODEL_CHOICES.werksets },
    showWhen: [B.forge],
  },
  {
    id: 'forge-vermoeidheid',
    page: 'forge',
    place: { in: 'bundel-rekenmodel' },
    title: 'Vermoeidheid per set',
    note: 'Hoeveel kracht elke werkset de volgende kost: per oefening geleerd uit je eigen sets, of vast 3%.',
    keywords: ['forge', 'kracht', 'vermoeidheid', 'sets', 'leren', 'daling', 'herhalingen', 'later', 'rekenmodel'],
    help: true,
    helpKey: 'forgeVermoeidheid',
    choice: { key: 'vermoeidheid', def: FORGE_MODEL_CHOICES.vermoeidheid },
    showWhen: [B.forge],
  },
  {
    id: 'forge-tussen-oefeningen',
    page: 'forge',
    place: { in: 'bundel-rekenmodel' },
    title: 'Vermoeidheid tussen oefeningen',
    note: 'Staan er meer harde sets voor dezelfde spieren voor een oefening dan je normaal deed, dan begint de eerste set iets lichter.',
    keywords: ['forge', 'kracht', 'vermoeidheid', 'tussen oefeningen', 'volgorde', 'voorvermoeidheid', 'spieren', 'eerste set', 'lichter', 'rekenmodel'],
    help: true,
    helpKey: 'forgeTussenOefeningen',
    showWhen: [B.forge],
  },
  {
    id: 'forge-pauze',
    page: 'forge',
    place: { in: 'bundel-rekenmodel' },
    title: 'Na een pauze lichter beginnen',
    note: 'Na meer dan vier weken zonder krachttraining begint het voorstel met 5% minder kracht.',
    keywords: ['forge', 'pauze', 'vakantie', 'ziek', 'lichter', 'herstarten', 'kracht', 'gewicht', 'rekenmodel'],
    help: true,
    helpKey: 'forgePauze',
    showWhen: [B.forge],
  },
];
