// The morning, the week review day and returning to the app.

import { MORNING_FROM_HOURS } from '../../overviewSettings';
import { settingsText } from '../../../../text/settings';
import { B, def } from '../parts';
import type { SettingDef } from '../types';

export const TODAY_ROUTINE_CHOICES = {
  terugknop: def({
    group: settingsText.groups.app,
    title: 'Terugknop op een tab',
    line: 'Een blad of keuzemenu sluit altijd eerst.',
    advice: 'today' as 'today' | 'previous',
    options: [
      { value: 'today', label: 'Eerst naar Vandaag', note: 'Zoals de meeste Android-apps', short: 'Naar Vandaag' },
      { value: 'previous', label: 'Naar de vorige tab', note: 'In de volgorde waarin je ze opende', short: 'Vorige tab' },
    ],
  }),
  hervatten: def({
    group: settingsText.groups.app,
    title: 'Na een herstart',
    line: 'Terug op de pagina waar je was, binnen deze tijd.',
    advice: 120 as 0 | 60 | 120 | 240 | 480,
    options: [
      { value: 0, label: 'Uit', note: 'Altijd op Vandaag beginnen' },
      { value: 60, label: 'Binnen 1 uur' },
      { value: 120, label: 'Binnen 2 uur' },
      { value: 240, label: 'Binnen 4 uur' },
      { value: 480, label: 'Binnen 8 uur' },
    ],
  }),
  ochtendVanaf: def({
    group: settingsText.groups.app,
    title: 'Ochtend begint om',
    advice: '05:00' as string,
    time: MORNING_FROM_HOURS,
    options: [],
  }),
  terugblikDag: def({
    group: settingsText.groups.app,
    title: 'Dag van de terugblik',
    advice: 'both' as 'both' | 'sunday' | 'monday',
    options: [
      { value: 'both', label: 'Zo en ma', note: 'Zondag de lopende week, maandag de vorige', short: 'Zo en ma' },
      { value: 'sunday', label: 'Zondag', note: 'Over de week die nog loopt', short: 'Zondag' },
      { value: 'monday', label: 'Maandag', note: 'Over de week die voorbij is', short: 'Maandag' },
    ],
  }),
} as const;

export const TODAY_ROUTINE: SettingDef[] = [
  {
    id: 'zweet-vragen',
    page: 'laat-zien',
    place: { row: true },
    title: 'Zweetverlies vragen',
    note: 'Of je vooraf een herinnering krijgt om je te wegen en na afloop de vraag naar je gewicht.',
    keywords: ['zweet', 'zweetverlies', 'wegen', 'gewicht', 'water', 'drinken', 'vocht', 'afronden', 'herinnering', 'hardlopen', 'wandelen'],
    help: true,
    helpKey: 'zweetVragen',
  },
  {
    id: 'ochtendkaart',
    page: 'laat-zien',
    place: { row: true },
    title: 'Ochtendkaart',
    note: 'Bovenaan Vandaag de vraag hoe je je voelt, met je slaap en rusthartslag erbij. Tot je invult, tot de middag of tot je training.',
    keywords: ['ochtend', 'kaart', 'goedemorgen', 'vraag', 'bovenaan', 'slaap', 'benen', 'horloge'],
    help: true,
    showWhen: [B.morning],
  },
  {
    id: 'bundel-momenten',
    page: 'app',
    place: { row: true, advanced: true },
    title: 'Ochtend en avond',
    search: false,
    sheet: { eyebrow: settingsText.groups.app, title: 'Ochtend en avond', line: 'Wanneer je ochtend en avond beginnen.' },
  },
  {
    id: 'ochtend-vanaf',
    page: 'app',
    place: { in: 'bundel-momenten' },
    title: 'Ochtend begint om',
    note: 'Vanaf welk uur de ochtendkaart en de vraag hoe je je voelt verschijnen.',
    keywords: ['ochtend', 'uur', 'nacht', 'middernacht', 'wanneer', 'kaart', 'goedemorgen', 'begin'],
    choice: { key: 'ochtendVanaf', def: TODAY_ROUTINE_CHOICES.ochtendVanaf },
    showWhen: [B.morning],
  },
  {
    id: 'korte-nacht',
    page: 'laat-zien',
    place: { row: true },
    title: 'Vragen bij een korte nacht',
    note: 'Zag je horloge maar een stukje van de nacht, dan vraagt de ochtendcheck of dat klopt, in plaats van te waarschuwen. Bij elke andere nacht kun je zelf zeggen dat hij niet goed gemeten is.',
    keywords: ['slaap', 'nacht', 'kort', 'horloge', 'pols', 'af', 'garmin', 'ochtendcheck', 'slecht geslapen', 'niet goed gemeten'],
    help: true,
    helpKey: 'korteNacht',
    showWhen: [B.morning],
  },
  {
    id: 'weekterugblik-dag',
    page: 'app',
    place: { in: 'bundel-momenten' },
    title: 'Dag van de weekterugblik',
    rowTitle: 'Dag van de terugblik',
    adviceTitle: 'Dag van de terugblik',
    note: 'Op welke dag de terugblik verschijnt.',
    keywords: ['zondag', 'maandag', 'terugblik', 'wanneer', 'dag'],
    choice: { key: 'terugblikDag', def: TODAY_ROUTINE_CHOICES.terugblikDag },
    showWhen: [B.review],
  },
  {
    id: 'terugknop',
    page: 'app',
    place: { row: true, advanced: true },
    title: 'Terugknop op een tab',
    note: 'Of terug vanaf een andere tab eerst naar Vandaag gaat, of naar de tab ervoor.',
    keywords: ['terug', 'terugknop', 'back', 'android', 'tab', 'vorige pagina', 'navigatie', 'sluiten', 'vandaag'],
    help: true,
    choice: { key: 'terugknop', def: TODAY_ROUTINE_CHOICES.terugknop },
    showWhen: [B.backButton],
  },
  {
    id: 'hervatten',
    page: 'app',
    place: { row: true, advanced: true },
    title: 'Na een herstart',
    note: 'Open je ASCEND binnen deze tijd opnieuw, dan kom je terug op de pagina waar je was. Daarna begin je op Vandaag.',
    keywords: ['herstart', 'opnieuw openen', 'hervatten', 'laatste pagina', 'onthouden', 'weggeveegd', 'app sluiten', 'beginscherm', 'vandaag'],
    help: true,
    choice: { key: 'hervatten', def: TODAY_ROUTINE_CHOICES.hervatten },
  },
];
