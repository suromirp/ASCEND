// The week proposal, the week after a choice and a full week.

import { settingsText } from '../../../../text/settings';
import { def } from '../parts';
import type { SettingDef } from '../types';
import { coachText } from '../../../../text/coach';

const floor = coachText.settings;

export const PLANNING_WEEK_CHOICES = {
  weekNaKeuze: def({
    group: settingsText.groups.week,
    title: 'Melding na jouw keuze',
    line: 'Wat Week zegt als je op Vandaag koos dat een beendag blijft staan.',
    advice: 'mine' as 'mine' | 'plain',
    help: 'weekNaKeuze',
    options: [
      { value: 'mine', label: 'Met jouw keuze', note: 'De melding zegt dat jij koos, het voorstel is een gewone tekstknop', short: 'Met jouw keuze' },
      { value: 'plain', label: 'Gewone melding', note: 'Zoals altijd, met Bekijk voorstel als hoofdknop', short: 'Gewone melding' },
    ],
  }),
  belangrijksteKracht: def({
    group: floor.group,
    title: floor.strength.title,
    line: floor.strength.line,
    advice: 'plan' as 'plan' | 0 | 1 | 2 | 3,
    help: 'belangrijkste-kracht',
    options: [
      { value: 'plan', label: floor.strength.plan, note: floor.strength.planNote, short: floor.strength.plan },
      { value: 1, label: floor.strength.one, note: floor.strength.oneNote, short: floor.strength.one },
      { value: 2, label: floor.strength.two, note: floor.strength.twoNote, short: floor.strength.two },
      { value: 3, label: floor.strength.three, note: floor.strength.threeNote, short: floor.strength.three },
      { value: 0, label: floor.strength.none, note: floor.strength.noneNote, short: floor.strength.none },
    ],
  }),
  sportDuur: def({
    group: settingsText.groups.week,
    title: 'Duur aanpassen na een sport',
    line: 'Als een vaste sport of een gelogde sportdag een training van ASCEND korter of rustiger maakt.',
    advice: 'propose' as 'propose' | 'auto',
    help: 'sport-duur',
    options: [
      { value: 'propose', label: 'Eerst een voorstel', note: 'In Week, met de minuten ervoor en erna; pas na Akkoord verandert er iets', short: 'Eerst een voorstel' },
      { value: 'auto', label: 'Vanzelf, met melding', note: 'Meteen aangepast, met de melding Planning bijgewerkt', short: 'Vanzelf' },
    ],
  }),
} as const;

export const PLANNING_WEEK: SettingDef[] = [
  {
    id: 'bundel-weekmelding',
    page: 'planning',
    place: { row: true },
    title: 'Meldingen in Week',
    search: false,
    sheet: { eyebrow: settingsText.groups.week, title: 'Meldingen in Week', line: 'Wat Week zegt als er iets niet klopt, en wat voorgaat in een volle week.' },
  },
  {
    id: 'weekvoorstel',
    page: 'laat-zien',
    place: { row: true },
    title: 'Voorstel bij een probleem in de week',
    note: 'Klopt er iets niet in je week bij een training die je zelf vastzette, dan krijg je een voorstel met Akkoord.',
    keywords: ['week', 'melding', 'probleem', 'rustdag', 'voorstel', 'waarschuwing', 'let op', 'zware beendag', 'te dicht', 'zonder sportschool'],
    help: true,
    helpKey: 'weekVoorstel',
  },
  {
    id: 'week-na-keuze',
    page: 'planning',
    place: { in: 'bundel-weekmelding' },
    title: 'Melding na jouw keuze',
    note: 'Koos je op Vandaag Benen fris, dan zegt de melding in Week dat jij koos om de training te laten staan.',
    keywords: ['week', 'melding', 'benen fris', 'keuze', 'beendag', 'te dicht', 'voorstel', 'let op', 'laten staan'],
    help: true,
    helpKey: 'weekNaKeuze',
    choice: { key: 'weekNaKeuze', def: PLANNING_WEEK_CHOICES.weekNaKeuze },
  },
  {
    id: 'sport-duur',
    page: 'planning',
    place: { in: 'bundel-weekmelding' },
    title: 'Duur aanpassen na een sport',
    note: 'Maakt een vaste sport of een gelogde sportdag een training korter of rustiger, dan krijg je eerst een voorstel in Week.',
    keywords: ['sport', 'voetbal', 'padel', 'zwemmen', 'duur', 'korter', 'rustiger', 'harde dagen', 'vaste afspraak', 'voorstel', 'vanzelf', 'week'],
    help: true,
    choice: { key: 'sportDuur', def: PLANNING_WEEK_CHOICES.sportDuur },
  },
  {
    id: 'week-vol',
    page: 'laat-zien',
    place: { row: true },
    title: 'Vragen als je week te vol wordt',
    note: 'Viel er een dag weg en is de rest van je week te vol, dan krijg je de vraag welke training mag vervallen, met een advies.',
    keywords: ['vol', 'te vol', 'druk', 'zwaar', 'gemist', 'weggevallen', 'niet kunnen', 'vervallen', 'laten vallen', 'overslaan', 'dubbele dag', 'twee trainingen', 'loopdagen', 'extra loop', 'voorstel', 'week'],
    help: true,
    helpKey: 'weekVol',
  },
  {
    id: 'belangrijkste-kracht',
    page: 'planning',
    place: { in: 'bundel-weekmelding' },
    title: floor.strength.title,
    note: floor.strength.note,
    keywords: floor.strength.keywords,
    help: true,
    choice: { key: 'belangrijksteKracht', def: PLANNING_WEEK_CHOICES.belangrijksteKracht },
  },
  {
    id: 'belangrijkste-lang',
    page: 'planning',
    place: { in: 'bundel-weekmelding' },
    title: floor.long.title,
    note: floor.long.note,
    keywords: floor.long.keywords,
    help: true,
  },
];
