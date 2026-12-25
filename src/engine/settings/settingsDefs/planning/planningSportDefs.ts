// Which sports, how much of each and how they count.

import { settingsText } from '../../../../text/settings';
import { def } from '../parts';
import type { SettingDef } from '../types';

export const PLANNING_SPORTS_CHOICES = {
  sportRust: def({
    group: settingsText.groups.week,
    title: 'Rust na een zware sport',
    line: 'Voor je benen, na padel of voetbal.',
    advice: 'ruim' as 'ruim' | 'korter',
    help: 'sportenTellen',
    options: [
      { value: 'ruim', label: 'Ruim', note: '72 uur na een wedstrijd, 48 uur na een training of padel', short: 'Ruim' },
      { value: 'korter', label: 'Korter', note: '48 uur na een wedstrijd, 24 uur na een training of padel', short: 'Korter' },
    ],
  }),
  sportVoorstel: def({
    group: settingsText.groups.week,
    title: 'Voorstel na een zware sport',
    line: 'Anders verdwijnt een voorstel als de dag voorbij is, zonder dat je het zag.',
    advice: 'blijft' as 'blijft' | 'vanzelf',
    help: 'sportenTellen',
    options: [
      { value: 'blijft', label: 'Blijft tot je kiest', note: 'Op de dag zelf op Vandaag, en een regel als het vervalt', short: 'Blijft' },
      { value: 'vanzelf', label: 'Vervalt vanzelf', note: 'Is de dag voorbij, dan is het voorstel weg', short: 'Vervalt vanzelf' },
    ],
  }),
} as const;

export const PLANNING_SPORTS: SettingDef[] = [
  {
    id: 'sporten',
    page: 'planning',
    place: { row: true },
    title: 'Sporten',
    note: 'Per sport: plannen, meetellen of negeren.',
    keywords: ['hardlopen', 'lopen', 'wandelen', 'fietsen', 'zwemmen', 'padel', 'voetbal', 'yoga', 'eigen sport', 'tennis', 'telt mee', 'negeren', 'frequentie', 'hoe vaak', 'per week'],
    help: true,
  },
  {
    id: 'sport-per-week',
    page: 'planning',
    place: { on: 'sporten' },
    title: 'Hoe vaak per week',
    note: 'Per sport een vast aantal keer per week, of automatisch.',
    keywords: ['hardlopen', 'wandelen', 'fietsen', 'frequentie', 'keer per week', 'auto'],
  },
  {
    id: 'krachttraining',
    page: 'planning',
    // On the sports screen, next to your other sports, because the page is at its limit of 12 rows.
    place: { on: 'sporten' },
    title: 'Krachttraining',
    note: 'Aan is het advies. Uit mag: dan houdt je week lopen en rust. Een andere keuze is eerst een voorstel.',
    keywords: ['kracht', 'krachttraining', 'sportschool', 'gym', 'uitzetten', 'zonder kracht', 'geen kracht', 'alleen lopen', 'eigen gewicht'],
    help: true,
  },
  {
    id: 'hoeveel-per-soort',
    page: 'planning',
    place: { row: true },
    title: 'Hoeveel per soort',
    note: 'Per soort training Minder, Normaal of Meer: eerst de duur, daarna het aantal.',
    keywords: ['minder', 'meer', 'langer', 'korter', 'kracht', 'lange duur', 'harde training', 'rustige duur', 'rugzak', 'hoeveelheid'],
    help: true,
    helpKey: 'hoeveelPerSoort',
  },
  {
    id: 'bundel-sporten-tellen',
    page: 'planning',
    place: { row: true },
    title: 'Hoe sporten meetellen',
    note: 'Hoeveel rust je benen krijgen na een zware sport.',
    keywords: ['sporten meetellen', 'zwemmen', 'padel', 'voetbal', 'nieuwe sport', 'telt mee'],
    help: true,
    helpKey: 'sportenTellen',
  },
  {
    id: 'sport-vragen',
    page: 'laat-zien',
    place: { row: true },
    title: 'Vragen bij een nieuwe sport',
    note: 'Komt er een sport binnen die je nog niet koos, dan krijg je de vraag hoe die telt. Uit: hij telt meteen mee.',
    keywords: ['nieuwe sport', 'zwemmen', 'padel', 'voetbal', 'hoe telt dit', 'hoe sporten meetellen'],
  },
  {
    id: 'sport-zwaarte',
    page: 'laat-zien',
    place: { row: true },
    title: 'Vragen hoe zwaar een sport was',
    note: 'Bij een sport die meetelt krijg je de vraag hoe zwaar het voelde. Uit: geen vraag, dan telt een aanname.',
    keywords: ['zwaarte', 'rpe', 'hoe zwaar', 'inspanning', 'pittig', 'hoe sporten meetellen'],
  },
  {
    id: 'sport-rust',
    page: 'planning',
    place: { in: 'bundel-sporten-tellen' },
    title: 'Rust na een zware sport',
    note: 'Hoe lang je benen na padel of voetbal vrij blijven van een zware beendag.',
    keywords: ['rust', 'voetbal', 'padel', 'wedstrijd', '72 uur', '48 uur', 'hoe sporten meetellen'],
    choice: { key: 'sportRust', def: PLANNING_SPORTS_CHOICES.sportRust },
  },
  {
    id: 'sport-voorstel',
    page: 'planning',
    place: { in: 'bundel-sporten-tellen' },
    title: 'Voorstel na een zware sport',
    note: PLANNING_SPORTS_CHOICES.sportVoorstel.line,
    keywords: ['voorstel', 'vervalt', 'blijft', 'padel', 'voetbal', 'beendag', 'hoe sporten meetellen'],
    choice: { key: 'sportVoorstel', def: PLANNING_SPORTS_CHOICES.sportVoorstel },
  },
];
