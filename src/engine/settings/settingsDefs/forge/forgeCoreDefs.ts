// Counting strength at all, what goes up first and the warm-up sets.

import { B, def } from '../parts';
import type { SettingDef } from '../types';

export const FORGE_CORE_CHOICES = {
  volgorde: def({
    group: 'Kracht',
    title: 'Eerst ophogen',
    line: 'Wat zwaarder wordt als het goed gaat.',
    advice: 'weight_first' as 'weight_first' | 'reps_first',
    options: [
      { value: 'weight_first', label: 'Gewicht', note: 'Een stap zwaarder zodra het kan' },
      { value: 'reps_first', label: 'Herhalingen', note: 'Eerst de bovenkant van je bereik' },
    ],
  }),
  opwarmen: def({
    group: 'Kracht',
    title: 'Opwarmen',
    line: 'Volledig bij de eerste zware oefening, daarna één set of niets.',
    advice: 'smart' as 'smart' | 'scheme' | 'off',
    options: [
      { value: 'smart', label: 'Slim', note: 'Uit je geschatte kracht en je schijven' },
      { value: 'scheme', label: 'Schema', note: '40, 60 en 80% van je werkgewicht' },
      { value: 'off', label: 'Uit', note: 'Geen opwarmsets' },
    ],
  }),
  opwarmbereik: def({
    group: 'Kracht',
    title: 'Opwarmen per',
    line: 'Wie de volle opbouw krijgt.',
    advice: 'group' as 'group' | 'exercise',
    options: [
      { value: 'group', label: 'Per spiergroep', note: 'Volle opbouw bij de eerste zware oefening van benen of bovenlichaam, daarna één set', short: 'Per spiergroep' },
      { value: 'exercise', label: 'Per oefening', note: 'Elke samengestelde oefening de volle opbouw', short: 'Per oefening' },
    ],
  }),
} as const;

export const FORGE_CORE: SettingDef[] = [
  {
    id: 'forge',
    page: 'forge',
    place: { row: true },
    title: 'Kracht meerekenen (Forge)',
    rowTitle: 'Kracht meerekenen',
    adviceTitle: 'Kracht meerekenen',
    note: 'Je krachttrainingen tellen stil mee, met een voorstel voor wat je de volgende keer kunt doen.',
    keywords: ['forge', 'kracht', 'gym', 'sets', 'gewicht', 'progressie', 'voorstel', 'rir'],
    route: '/forge',
    help: true,
  },
  {
    id: 'forge-volgorde',
    page: 'forge',
    place: { row: true },
    title: 'Eerst gewicht of herhalingen',
    rowTitle: 'Eerst ophogen',
    adviceTitle: 'Eerst ophogen',
    note: 'Wat eerst omhooggaat als het goed gaat in je krachttraining.',
    keywords: ['forge', 'kracht', 'progressie', 'dubbele progressie', 'zwaarder', 'herhalingen', 'gewicht'],
    help: true,
    helpKey: 'forgeVolgorde',
    choice: { key: 'volgorde', def: FORGE_CORE_CHOICES.volgorde },
    showWhen: [B.forge],
  },
  {
    id: 'forge-opwarmen',
    page: 'forge',
    place: { row: true },
    title: 'Opwarmsets bij kracht',
    rowTitle: 'Opwarmen',
    adviceTitle: 'Opwarmen',
    note: 'Volledig bij je eerste zware oefening per lichaamsdeel, daarna één aanloopset of niets. Slim, vast schema of uit.',
    keywords: ['forge', 'kracht', 'opwarmen', 'opwarmset', 'warming-up', 'schema', 'slim'],
    help: true,
    helpKey: 'forgeOpwarmen',
    choice: { key: 'opwarmen', def: FORGE_CORE_CHOICES.opwarmen },
    showWhen: [B.forge],
  },
  {
    id: 'forge-opwarmbereik',
    page: 'forge',
    place: { row: true },
    title: 'Opwarmen per spiergroep of per oefening',
    rowTitle: 'Opwarmen per',
    adviceTitle: 'Opwarmen per',
    note: 'Volle opbouw alleen bij de eerste zware oefening van een lichaamsdeel, of bij elke samengestelde oefening.',
    keywords: ['forge', 'kracht', 'opwarmen', 'opwarmset', 'spiergroep', 'oefening', 'lichaamsdeel'],
    choice: { key: 'opwarmbereik', def: FORGE_CORE_CHOICES.opwarmbereik },
    showWhen: [B.forge],
  },
];
