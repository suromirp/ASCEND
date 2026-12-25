// Missed trainings, linking, merging and topping up.

import { settingsText } from '../../../../text/settings';
import { leftOutText } from '../../../../text/leftOut';
import { B, def } from '../parts';
import type { SettingDef } from '../types';

export const PLANNING_MISSED_CHOICES = {
  nietDoorgegaan: def({
    group: settingsText.groups.week,
    title: 'Wat er gebeurt',
    line: 'Met een training die voorbij is zonder log.',
    advice: 'ask' as 'ask' | 'auto' | 'off',
    help: 'nietDoorgegaan',
    options: [
      { value: 'ask', label: 'Vragen', note: 'Eén korte vraag op Vandaag, jij kiest' },
      { value: 'auto', label: 'Zelf overslaan', note: 'Op overgeslagen, met een melding en Ongedaan maken' },
      { value: 'off', label: 'Niets doen', note: 'Hij blijft als gemist in je week staan' },
    ],
  }),
  nietDoorgegaanDagen: def({
    group: settingsText.groups.week,
    title: 'Na hoeveel dagen',
    line: 'Gerekend vanaf de dag dat hij gepland stond.',
    advice: 2 as 1 | 2 | 3,
    help: 'nietDoorgegaan',
    options: [
      { value: 1, label: '1 dag', short: '1 dag' },
      { value: 2, label: '2 dagen', short: '2 dagen' },
      { value: 3, label: '3 dagen', short: '3 dagen' },
    ],
  }),
  // The most extra sets the receiving training gets when it is topped up (engine/forge/session/forgeShortfall.ts).
  bijvullenExtra: def({
    group: settingsText.groups.week,
    title: 'Hoogstens erbij',
    line: 'Zoveel extra sets krijgt een latere training hoogstens, bij bijvullen en bij een overgeslagen oefening.',
    advice: 20 as 10 | 20 | 30,
    options: [
      { value: 10, label: '10 procent', note: 'Rustig', short: '10 procent' },
      { value: 20, label: '20 procent', note: 'Het advies', short: '20 procent' },
      { value: 30, label: '30 procent', note: 'Meer terug, een langere training', short: '30 procent' },
    ],
  }),
  // Which part of the shortfall above your core comes back. Below the core everything always comes back.
  bijvullenBoven: def({
    group: settingsText.groups.week,
    title: 'Boven je kern',
    line: 'Onder je kern van 4 sets komt alles terug. Daarboven leveren sets minder op.',
    advice: 'helft' as 'niets' | 'helft' | 'alles',
    options: [
      { value: 'niets', label: 'Niets', note: 'Alleen tot je kern', short: 'Niets' },
      { value: 'helft', label: 'De helft', note: 'Het advies', short: 'De helft' },
      { value: 'alles', label: 'Alles', note: 'Zoveel als past', short: 'Alles' },
    ],
  }),
  // The only addition to a training that needs no Akkoord (engine/forge/session/leftOutExercise.ts).
  oefeningTerug: def({
    group: settingsText.groups.week,
    title: leftOutText.setting.title,
    line: leftOutText.setting.line,
    advice: 'auto' as 'auto' | 'ask' | 'off',
    options: [
      { value: 'auto', label: leftOutText.setting.auto, note: leftOutText.setting.autoNote, short: leftOutText.setting.auto },
      { value: 'ask', label: leftOutText.setting.ask, note: leftOutText.setting.askNote, short: leftOutText.setting.ask },
      { value: 'off', label: leftOutText.setting.off, note: leftOutText.setting.offNote, short: leftOutText.setting.off },
    ],
  }),
} as const;

export const PLANNING_MISSED: SettingDef[] = [
  {
    id: 'bundel-niet-doorgegaan',
    page: 'planning',
    place: { row: true, advanced: true },
    title: 'Training die niet doorging',
    search: false,
    sheet: { eyebrow: settingsText.groups.week, title: 'Training die niet doorging', line: 'Een training of oefening die niet doorging.' },
    help: true,
    helpKey: 'nietDoorgegaan',
  },
  {
    id: 'niet-doorgegaan',
    page: 'planning',
    place: { in: 'bundel-niet-doorgegaan' },
    title: 'Training die niet doorging: wat er gebeurt',
    rowTitle: 'Wat er gebeurt',
    adviceTitle: 'Training die niet doorging',
    note: 'Vragen op Vandaag, zelf overslaan met Ongedaan maken, of niets doen.',
    keywords: ['gemist', 'niet gedaan', 'overgeslagen', 'overslaan', 'vergeten', 'geen log', 'blijven liggen', 'niet doorgegaan', 'vragen', 'zelf overslaan', 'training die niet doorging'],
    help: { from: 'bundel-niet-doorgegaan' },
    choice: { key: 'nietDoorgegaan', def: PLANNING_MISSED_CHOICES.nietDoorgegaan },
  },
  {
    id: 'niet-doorgegaan-dagen',
    page: 'planning',
    place: { in: 'bundel-niet-doorgegaan' },
    title: 'Training die niet doorging: na hoeveel dagen',
    rowTitle: 'Na hoeveel dagen',
    adviceTitle: 'Na hoeveel dagen',
    note: 'Hoeveel dagen na de geplande dag de vraag of het overslaan komt: 1, 2 of 3.',
    keywords: ['gemist', 'dagen', 'wachten', 'training die niet doorging'],
    choice: { key: 'nietDoorgegaanDagen', def: PLANNING_MISSED_CHOICES.nietDoorgegaanDagen },
    showWhen: [B.missedOn],
  },
  {
    id: 'log-koppelen',
    page: 'laat-zien',
    place: { row: true },
    title: 'Log op een andere dag koppelen',
    note: 'Staat een training van je horloge op een andere dag, dan krijg je de vraag of die bij je geplande training hoort.',
    keywords: ['koppelen', 'horloge', 'garmin', 'andere dag', 'gemist', 'log', 'hoort bij', 'training die niet doorging'],
  },
  {
    id: 'samenvoegen',
    page: 'laat-zien',
    place: { row: true },
    title: 'Gemiste training samenvoegen',
    note: 'Als inhalen niet past, stelt ASCEND voor de zware lifts van een gemiste krachttraining samen te doen met een andere van dezelfde week. Pas na Akkoord verandert er iets.',
    keywords: ['training die niet doorging', 'samenvoegen', 'gemist', 'gemiste training', 'inhalen', 'kracht', 'bovenlichaam', 'benen', 'zware lifts', 'voorstel', 'akkoord'],
  },
  {
    id: 'bijvullen',
    page: 'laat-zien',
    place: { row: true },
    title: 'Gemiste sets bijvullen',
    note: 'Een gemiste krachttraining laat sets liggen. ASCEND stelt voor een deel later in dezelfde week bij te vullen, als het past. Pas na Akkoord verandert er iets.',
    keywords: ['training die niet doorging', 'bijvullen', 'gemist', 'gemiste training', 'sets', 'tekort', 'kracht', 'spieren', 'weekvolume', 'voorstel', 'akkoord'],
  },
  {
    id: 'bijvullen-extra',
    page: 'planning',
    place: { in: 'bundel-niet-doorgegaan' },
    title: 'Bijvullen: hoogstens erbij',
    rowTitle: 'Hoogstens erbij',
    adviceTitle: 'Hoogstens erbij bij bijvullen',
    note: 'Zoveel extra sets krijgt een latere training hoogstens: 10, 20 of 30 procent.',
    keywords: ['bijvullen', 'procent', 'extra sets', 'hoogstens', 'training die niet doorging'],
    choice: { key: 'bijvullenExtra', def: PLANNING_MISSED_CHOICES.bijvullenExtra },
    showWhen: [B.extraSetsOn],
  },
  {
    id: 'bijvullen-boven',
    page: 'planning',
    place: { in: 'bundel-niet-doorgegaan' },
    title: 'Bijvullen: boven je kern',
    rowTitle: 'Boven je kern',
    adviceTitle: 'Bijvullen boven je kern',
    note: 'Onder je kern komt alles terug. Daarboven niets, de helft of alles.',
    keywords: ['bijvullen', 'kern', 'tekort', 'helft', 'training die niet doorging'],
    choice: { key: 'bijvullenBoven', def: PLANNING_MISSED_CHOICES.bijvullenBoven },
    showWhen: [B.topUpOn],
  },
  {
    id: 'oefening-terug',
    page: 'planning',
    place: { in: 'bundel-niet-doorgegaan' },
    title: leftOutText.setting.title,
    note: leftOutText.setting.note,
    keywords: leftOutText.setting.keywords,
    choice: { key: 'oefeningTerug', def: PLANNING_MISSED_CHOICES.oefeningTerug },
  },
];
