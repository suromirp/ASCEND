// Days, time per training, rest day and heavy things together.

import { trainingDaysText } from '../../../../text/trainingDays';
import { settingsText } from '../../../../text/settings';
import { B, def } from '../parts';
import type { SettingDef } from '../types';

export const PLANNING_DAYS_CHOICES = {
  meerdere: def({
    group: settingsText.groups.week,
    title: 'Twee trainingen per dag',
    line: 'Als je tijd per dag het toelaat.',
    advice: 'automatic' as 'automatic' | 'always' | 'only_if_useful' | 'never',
    help: 'meerdere',
    options: [
      { value: 'automatic', label: 'Automatisch', note: 'Hangt af van je tijd per dag', short: 'Auto' },
      { value: 'always', label: 'Ja', note: 'Zoveel mogelijk samen als de tijd het toelaat', short: 'Ja' },
      { value: 'only_if_useful', label: 'Alleen als het moet', note: 'Alleen als er anders echt geen plek is', short: 'Alleen nodig' },
      { value: 'never', label: 'Nee', note: 'Nooit meer dan één training per dag', short: 'Nee' },
    ],
  }),
  // An upper limit in minutes (engine/planning/sessionCap.ts); a change is a proposal.
  tijdPerTraining: def({
    group: settingsText.groups.week,
    title: 'Tijd per training',
    line: 'Hoogstens zo lang per training. Een wedstrijd of test blijft zoals hij is.',
    advice: 0 as 0 | 30 | 45 | 60 | 75 | 90,
    help: 'tijd-per-training',
    options: [
      { value: 0, label: 'Geen vaste grens', note: 'Het advies. De training is zo lang als je doel vraagt', short: 'Geen grens' },
      { value: 30, label: 'Hoogstens 30 minuten', short: '30 min' },
      { value: 45, label: 'Hoogstens 45 minuten', short: '45 min' },
      { value: 60, label: 'Hoogstens 60 minuten', short: '60 min' },
      { value: 75, label: 'Hoogstens 75 minuten', short: '75 min' },
      { value: 90, label: 'Hoogstens 90 minuten', short: '90 min' },
    ],
  }),
} as const;

export const PLANNING_DAYS: SettingDef[] = [
  {
    id: 'bundel-dagen',
    page: 'planning',
    place: { row: true },
    title: 'Dagen en tijd',
    search: false,
    sheet: { eyebrow: settingsText.groups.week, title: 'Dagen en tijd', line: 'Op welke dagen je traint en hoeveel tijd je hebt.' },
  },
  {
    id: 'trainingsdagen',
    page: 'planning',
    place: { in: 'bundel-dagen' },
    title: trainingDaysText.title,
    note: trainingDaysText.note,
    keywords: trainingDaysText.keywords,
  },
  {
    id: 'trainingstijd',
    page: 'planning',
    place: { in: 'bundel-dagen' },
    title: 'Trainingstijd per dag',
    note: 'Hoeveel tijd je normaal hebt per dag.',
    keywords: ['tijd', 'minuten', 'budget', 'dagbudget', 'uur', 'beschikbaar', 'dagen en tijd'],
    help: true,
  },
  {
    id: 'trainingstijd-telt',
    page: 'planning',
    place: { in: 'bundel-dagen' },
    title: 'Trainingstijd per dag meetellen',
    note: 'Uit: de minuten per dag tellen niet, en een tweede training op een dag komt alleen als de week geen andere vrije dag heeft.',
    keywords: ['tijd', 'minuten', 'budget', 'dagbudget', 'uit', 'aan', 'meetellen', 'twee trainingen', 'zelfde dag', 'dagen en tijd'],
  },
  {
    id: 'tijd-per-training',
    page: 'planning',
    place: { in: 'bundel-dagen' },
    title: 'Tijd per training',
    note: 'Hoogstens zo lang per training. Past je doel er niet in, dan zegt het voorstel dat.',
    keywords: ['tijd', 'minuten', 'duur', 'lengte', 'korter', 'grens', 'hoogstens', 'per training', 'dagen en tijd'],
    help: true,
    choice: { key: 'tijdPerTraining', def: PLANNING_DAYS_CHOICES.tijdPerTraining },
  },
  {
    id: 'meerdere',
    page: 'planning',
    place: { row: true },
    title: 'Twee trainingen per dag',
    note: 'Of er twee trainingen op één dag mogen staan.',
    keywords: ['meerdere', 'dubbel', 'twee keer', 'zelfde dag', 'combineren', 'samen', 'zware dingen', 'sessies', 'meerdere trainingen'],
    help: true,
    choice: { key: 'meerdere', def: PLANNING_DAYS_CHOICES.meerdere },
  },
  {
    id: 'zware-dingen',
    page: 'planning',
    place: { in: 'meerdere' },
    title: 'Benen en een zware loop',
    note: 'Of een zware beentraining en een zware loop op één dag mogen, met de loop eerst.',
    keywords: ['zware dingen', 'heuvels', 'zelfde dag', 'beentraining', 'kracht'],
    showWhen: [B.pairing],
  },
];
