// Moving trainings in the week and the zones after a test.

import { settingsText } from '../../../../text/settings';
import { B, def } from '../parts';
import type { SettingDef } from '../types';

export const PLANNING_MOVES_CHOICES = {
  loslaten: def({
    group: settingsText.groups.week,
    title: 'Loslaten op een training',
    line: 'Wat er gebeurt als je in Week een training loslaat op een dag waar al een training staat.',
    advice: 'swap' as 'swap' | 'together',
    help: 'loslatenTraining',
    options: [
      { value: 'swap', label: 'Ruilen', note: 'De twee ruilen van dag, als die ene training mag bewegen', short: 'Ruilen' },
      { value: 'together', label: 'Samen', note: 'Ze staan samen op die dag', short: 'Samen' },
    ],
  }),
} as const;

export const PLANNING_MOVES: SettingDef[] = [
  {
    id: 'instap-rustdag',
    page: 'laat-zien',
    place: { row: true },
    title: 'Gemiste training op een lege dag',
    note: 'Na een pauze zonder ziekte stelt de rustiger instap voor om een lichte training die je miste op je eerste lege dag te doen.',
    keywords: ['training die niet doorging', 'pauze', 'vakantie', 'terug', 'instap', 'rustdag', 'gemist', 'inhalen', 'niet fit', 'na de vakantie'],
    help: true,
  },
  {
    id: 'lange-loop-benen',
    page: 'planning',
    place: { row: true, advanced: true },
    title: 'Beenkracht de dag na de lange duurloop',
    note: 'Uit: 48 uur tussen de lange duurloop en een zware beendag. Aan mag beenkracht de dag erna, nooit de dag ervoor.',
    keywords: ['lange duurloop', 'lange loop', 'benen', 'beenkracht', 'benen a', 'zware beendag', '48 uur', '24 uur', 'dag erna', 'maandag', 'herstel'],
    help: true,
    helpKey: 'langeLoopBenen',
  },
  {
    id: 'weekendblok',
    page: 'planning',
    place: { row: true, advanced: true },
    title: 'Weekendblok',
    note: 'Heuvels op zaterdag en de lange duurloop op zondag bewust achter elkaar; uit krijgen ook zij 48 uur ertussen.',
    keywords: ['weekendblok', 'heuvels', 'heuvelintervallen', 'lange duurloop', 'zaterdag', 'zondag', 'achter elkaar', 'zware beendag', '48 uur', 'vermoeide benen', 'weekend'],
    help: true,
  },
  {
    id: 'bundel-slepen',
    page: 'planning',
    place: { row: true, advanced: true },
    title: 'Trainingen slepen in Week',
    search: false,
    sheet: { eyebrow: settingsText.groups.week, title: 'Trainingen slepen in Week', line: 'Een training met het greepje naar een andere dag.' },
    help: true,
    helpKey: 'slepenWeek',
  },
  {
    id: 'slepen-week',
    page: 'planning',
    place: { in: 'bundel-slepen' },
    title: 'Trainingen slepen in Week',
    note: 'Sleep een training met het greepje naar een andere dag. Uit haalt de grepen weg.',
    keywords: ['slepen', 'verplaatsen', 'verslepen', 'greep', 'week', 'dag', 'ruilen', 'wisselen'],
    help: { from: 'bundel-slepen' },
  },
  {
    id: 'loslaten-training',
    page: 'planning',
    place: { in: 'bundel-slepen' },
    title: 'Loslaten op een training',
    note: 'Laat je in Week een training los op een andere training, dan ruilen ze van dag. Of kies Samen.',
    keywords: ['ruilen', 'wisselen', 'slepen', 'loslaten', 'samen', 'week', 'dag', 'omwisselen'],
    help: true,
    helpKey: 'loslatenTraining',
    choice: { key: 'loslaten', def: PLANNING_MOVES_CHOICES.loslaten },
    showWhen: [B.dragWeek],
  },
  {
    id: 'volgorde-stand',
    page: 'planning',
    place: { row: true, advanced: true },
    title: 'Volgorde van Al je cijfers',
    note: 'Kies zelf de volgorde van de regels en de rijen achter Al je cijfers op Je stand. Het verandert niets aan je planning of je cijfers.',
    keywords: ['volgorde', 'ordenen', 'slepen', 'kaarten', 'blokken', 'regels', 'rijen', 'lijst', 'stand', 'kracht', 'forge', 'sorteren'],
    help: true,
    helpKey: 'volgordeStand',
  },
];
