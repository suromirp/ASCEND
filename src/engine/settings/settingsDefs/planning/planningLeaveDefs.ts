// Days without a gym, vacation and public holidays.

import { settingsText } from '../../../../text/settings';
import { B, def } from '../parts';
import { HOLIDAY_COUNTRIES, type HolidayCountry } from '../../../week/publicHolidays';
import type { SettingDef } from '../types';

export const PLANNING_LEAVE_CHOICES = {
  vakantieOpzij: def({
    group: settingsText.groups.week,
    title: 'Opzij voor een vakantie',
    line: 'Een training die moet wijken voor een vakantie of een tocht.',
    advice: 'drop' as 'drop' | 'shift',
    help: 'vakantieOpzij',
    options: [
      { value: 'drop', label: 'Liever laten vervallen', note: 'Als hij anders vlak voor of na zijn volgende keer komt', short: 'Laten vervallen' },
      { value: 'shift', label: 'Toch verschuiven', note: 'Naar elke dag van die week die past', short: 'Verschuiven' },
    ],
  }),
  vakantieSchuiven: def({
    group: settingsText.groups.week,
    title: 'Rond een vakantie schuiven',
    line: 'Hoeveel er mag schuiven om je weken rond een vakantie zo goed mogelijk in te delen.',
    advice: 'wide' as 'wide' | 'little',
    help: 'vakantieSchuiven',
    options: [
      { value: 'wide', label: 'Flink', note: 'De beste indeling over alle werkbare dagen, ook over de weekgrens', short: 'Flink' },
      { value: 'little', label: 'Weinig', note: 'Een training schuift alleen naar de dichtstbijzijnde dag van zijn eigen week', short: 'Weinig' },
    ],
  }),
  vakantieAchteraf: def({
    group: settingsText.groups.week,
    title: 'Periode achteraf vastleggen',
    line: 'Hoe ver terug je een vakantie of periode weg nog mag vastleggen of verlengen.',
    advice: 'four_weeks' as 'four_weeks' | 'two_weeks' | 'eight_weeks' | 'off',
    help: 'vakantieAchteraf',
    options: [
      { value: 'four_weeks', label: 'Tot 4 weken terug', note: 'Dagen die voorbij zijn tellen dan als weg, niet als gemist', short: '4 weken' },
      { value: 'two_weeks', label: 'Tot 2 weken terug', note: 'Alleen de laatste twee weken', short: '2 weken' },
      { value: 'eight_weeks', label: 'Tot 8 weken terug', note: 'Ook een langere reis van een tijd geleden', short: '8 weken' },
      { value: 'off', label: 'Niet achteraf', note: 'Een periode die al voorbij is kun je niet meer vastleggen', short: 'Niet achteraf' },
    ],
  }),
  feestdagenLand: def({
    group: settingsText.groups.week,
    title: 'Land van je feestdagen',
    line: 'Van welk land ASCEND de officiële feestdagen ophaalt.',
    advice: 'NL' as HolidayCountry,
    help: 'feestdagen-land',
    options: HOLIDAY_COUNTRIES.map((c) => ({ value: c.value as HolidayCountry, label: c.label, short: c.label })),
  }),
  zonderSportschool: def({
    group: settingsText.groups.week,
    title: 'Kracht zonder sportschool',
    line: 'Wat er met kracht in de sportschool gebeurt als je een periode zonder sportschool toevoegt.',
    advice: 'bodyweight' as 'bodyweight' | 'drop',
    help: 'zonderSportschool',
    options: [
      { value: 'bodyweight', label: 'Eigen gewicht', note: 'Een korte sessie van 15 tot 20 minuten met squats, lunges, push-ups en kuitheffingen', short: 'Eigen gewicht' },
      { value: 'drop', label: 'Laten vervallen', note: 'Geen kracht in die periode, alleen lopen', short: 'Laten vervallen' },
    ],
  }),
} as const;

export const PLANNING_LEAVE: SettingDef[] = [
  {
    id: 'zonder-sportschool',
    page: 'planning',
    place: { in: 'bundel-vakantie' },
    title: 'Kracht zonder sportschool',
    note: 'In een periode zonder sportschool wordt kracht een korte sessie met je eigen gewicht, of vervalt.',
    keywords: ['sportschool', 'gym', 'eigen gewicht', 'lichaamsgewicht', 'weg', 'reis', 'vakantie', 'kracht', 'push-ups', 'squats'],
    help: true,
    helpKey: 'zonderSportschool',
    choice: { key: 'zonderSportschool', def: PLANNING_LEAVE_CHOICES.zonderSportschool },
  },
  {
    id: 'bundel-vakantie',
    page: 'planning',
    // A bundle, because the page is at its limit of 12 rows.
    place: { row: true },
    title: 'Rond een vakantie',
    search: false,
    sheet: { eyebrow: settingsText.groups.week, title: 'Rond een vakantie', line: 'Welke feestdagen de app voorstelt.' },
  },
  {
    id: 'vakantie-schuiven',
    page: 'planning',
    place: { in: 'bundel-vakantie' },
    title: 'Rond een vakantie schuiven',
    note: 'Hoeveel er mag schuiven om je weken rond een vakantie zo goed mogelijk in te delen, ook over de weekgrens.',
    keywords: ['vakantie', 'vrij', 'verschuiven', 'schuiven', 'indelen', 'weekgrens', 'flink', 'weinig', 'dubbele dag'],
    help: true,
    helpKey: 'vakantieSchuiven',
    choice: { key: 'vakantieSchuiven', def: PLANNING_LEAVE_CHOICES.vakantieSchuiven },
  },
  {
    id: 'vakantie-achteraf',
    page: 'planning',
    place: { in: 'bundel-vakantie' },
    title: 'Periode achteraf vastleggen',
    note: 'Een vakantie of periode weg mag je achteraf nog vastleggen of verlengen, standaard tot 4 weken terug, zodat die dagen niet als gemist tellen.',
    keywords: ['vakantie', 'achteraf', 'verlengen', 'vergeten', 'weg', 'gemist', 'periode', 'zonder sportschool', 'terug'],
    help: true,
    helpKey: 'vakantieAchteraf',
    choice: { key: 'vakantieAchteraf', def: PLANNING_LEAVE_CHOICES.vakantieAchteraf },
  },
  {
    id: 'vakantie-opzij',
    page: 'planning',
    place: { in: 'bundel-vakantie' },
    title: 'Opzij voor een vakantie',
    note: 'Een training die voor een vakantie moet wijken, vervalt liever dan dat hij vlak voor zijn volgende keer komt.',
    keywords: ['vakantie', 'vrij', 'verschuiven', 'vervallen', 'schuiven', 'opzij', 'tocht', 'te dicht', 'volgende keer'],
    help: true,
    helpKey: 'vakantieOpzij',
    choice: { key: 'vakantieOpzij', def: PLANNING_LEAVE_CHOICES.vakantieOpzij },
  },
  {
    id: 'feestdagen',
    page: 'planning',
    place: { in: 'bundel-vakantie' },
    title: 'Feestdagen voorstellen',
    note: 'Valt er een officiële feestdag in je planning, dan krijg je in Week een voorstel om hem als vrije dag te zetten.',
    keywords: ['feestdag', 'feestdagen', 'pasen', 'kerst', 'pinksteren', 'koningsdag', 'hemelvaart', 'vrije dag', 'vrij', 'voorstel'],
    help: true,
  },
  {
    id: 'feestdagen-land',
    page: 'planning',
    place: { in: 'bundel-vakantie' },
    showWhen: [B.holidays],
    title: 'Land van je feestdagen',
    note: 'Van welk land ASCEND de officiële feestdagen ophaalt, standaard Nederland.',
    keywords: ['feestdag', 'feestdagen', 'land', 'nederland', 'belgië', 'duitsland', 'buitenland'],
    help: true,
    choice: { key: 'feestdagenLand', def: PLANNING_LEAVE_CHOICES.feestdagenLand },
  },
];
