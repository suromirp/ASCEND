// How changes are applied, ambition, the long run and the race lead-in.

import { settingsText } from '../../../../text/settings';
import { racePrepText } from '../../../../text/racePrep';
import { def } from '../parts';
import type { SettingDef } from '../types';

export const PLANNING_GROWTH_CHOICES = {
  wijzigingen: def({
    group: settingsText.groups.week,
    title: 'Wijzigingen',
    line: 'Als je planning zou veranderen.',
    advice: 'auto_small' as 'always_ask' | 'auto_small' | 'auto_all',
    help: 'wijzigingen',
    options: [
      { value: 'always_ask', label: 'Vraag eerst', note: 'Wacht op je Akkoord, de weekcontrole meldt wat ze rechtzet' },
      { value: 'auto_small', label: 'Deels zelf', note: 'Past weken verder weg zelf aan, met een melding' },
      { value: 'auto_all', label: 'Alles zelf', note: 'Meteen, met een melding achteraf' },
    ],
  }),
  ambitie: def({
    group: settingsText.groups.week,
    title: 'Ambitie',
    line: 'Hoe snel lopen en tochten opbouwen.',
    advice: 'standaard' as 'rustig' | 'standaard' | 'stevig',
    help: 'ambitie',
    options: [
      { value: 'rustig', label: 'Rustig', note: '10% trager, voor drukke weken' },
      { value: 'standaard', label: 'Standaard', note: 'Het plan zoals het is' },
      { value: 'stevig', label: 'Stevig', note: '10% sneller, terug naar standaard bij pijn' },
    ],
  }),
  langeLoopGroei: def({
    group: settingsText.groups.week,
    title: 'Groei van de lange loop',
    line: 'Hoe snel de lange loop groeit naar je hardloopwedstrijd.',
    advice: 'weekly' as 'weekly' | 'biweekly' | 'wave' | 'firm' | 'fast',
    help: 'langeLoopGroei',
    options: [
      { value: 'wave', label: 'Heel rustig', note: 'Per blok van vier weken, zoals eerst', short: 'Heel rustig' },
      { value: 'biweekly', label: 'Rustiger', note: 'Om de twee weken een stap van 10%', short: 'Rustiger' },
      { value: 'weekly', label: 'Volgens het onderzoek', note: 'Elke week hoogstens 10%, de piek om de week', short: 'Volgens het onderzoek' },
      { value: 'firm', label: 'Stevig', note: 'Elke week hoogstens 10%, de piek elke week toegestaan', short: 'Stevig' },
      { value: 'fast', label: 'Sneller dan het onderzoek', note: 'Wekelijks tot 120% van je langste loop van 30 dagen', short: 'Sneller dan het onderzoek' },
    ],
  }),
  aanloopWedstrijd: def({
    group: settingsText.groups.week,
    title: racePrepText.setting.title,
    line: racePrepText.setting.line,
    advice: 'drempel' as 'drempel' | 'plan',
    help: 'aanloopWedstrijd',
    options: [
      { value: 'drempel', label: racePrepText.setting.on, note: racePrepText.setting.onNote, short: racePrepText.setting.on },
      { value: 'plan', label: racePrepText.setting.off, note: racePrepText.setting.offNote, short: racePrepText.setting.off },
    ],
  }),
} as const;

export const PLANNING_GROWTH: SettingDef[] = [
  {
    id: 'wijzigingen',
    page: 'planning',
    place: { row: true },
    title: 'Wijzigingen',
    note: 'Eerst een vraag voordat de planning verandert, of kleine dingen meteen.',
    keywords: ['akkoord', 'bevestigen', 'automatisch', 'vragen', 'voorstel', 'planning', 'toepassen'],
    help: true,
    choice: { key: 'wijzigingen', def: PLANNING_GROWTH_CHOICES.wijzigingen },
  },
  {
    id: 'ambitie',
    page: 'planning',
    place: { row: true },
    title: 'Ambitie',
    note: 'Hoe snel je loopminuten en wandelminuten groeien.',
    keywords: ['tempo', 'opbouw', 'rustig', 'stevig', 'progressie', 'snelheid'],
    help: true,
    choice: { key: 'ambitie', def: PLANNING_GROWTH_CHOICES.ambitie },
  },
  {
    id: 'lange-loop',
    page: 'planning',
    place: { in: 'ambitie' },
    title: 'Groei van de lange loop',
    note: 'Hoe snel de lange loop groeit naar je hardloopwedstrijd, binnen de 110%-rem.',
    keywords: ['lange loop', 'duurloop', 'groei', 'opbouw', 'wekelijks', 'rustiger', '110%', 'wedstrijd', 'halve marathon', 'marathon', '10 km'],
    help: true,
    helpKey: 'langeLoopGroei',
    choice: { key: 'langeLoopGroei', def: PLANNING_GROWTH_CHOICES.langeLoopGroei },
  },
  {
    id: 'aanloop-wedstrijd',
    page: 'planning',
    place: { in: 'ambitie' },
    title: racePrepText.setting.title,
    note: PLANNING_GROWTH_CHOICES.aanloopWedstrijd.line,
    keywords: ['aanloop', 'voorbereiding', 'wedstrijd', 'wedstrijdblok', 'drempel', 'heuvels', 'tempo', 'tempoloop', '10 km', 'doeltijd', 'stevig'],
    help: true,
    helpKey: 'aanloopWedstrijd',
    choice: { key: 'aanloopWedstrijd', def: PLANNING_GROWTH_CHOICES.aanloopWedstrijd },
  },
];
