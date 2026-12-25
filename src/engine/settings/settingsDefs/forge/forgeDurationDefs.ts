// How long a strength training may take and what gives way.

import { B, def } from '../parts';
import type { SettingDef } from '../types';

export const FORGE_DURATION_CHOICES = {
  // How long a merged training may get (engine/history/mergeSessions.ts).
  samenvoegenGrens: def({
    group: 'Kracht',
    title: 'Hoogstens bij samenvoegen',
    line: 'Zo wordt een samengevoegde training nooit langer dan je wilt.',
    advice: 'grens' as 'grens' | 75 | 90,
    options: [
      { value: 'grens', label: 'Je tijdsgrens', note: 'Het advies. Zonder tijdsgrens hoogstens 90 minuten', short: 'Je tijdsgrens' },
      { value: 75, label: '75 minuten', note: 'Ook als je tijdsgrens hoger staat of uit is', short: '75 minuten' },
      { value: 90, label: '90 minuten', note: 'Ook als je tijdsgrens lager staat', short: '90 minuten' },
    ],
  }),
  // What wins when your time limit and the minimum per muscle clash.
  alsHetNietPast: def({
    group: 'Kracht',
    title: 'Als het niet past',
    line: 'Wat voorgaat bij Slim als je tijd en het minimum per spier niet samen passen.',
    advice: 'tijd' as 'tijd' | 'minimum',
    help: 'forge-niet-past',
    options: [
      { value: 'tijd', label: 'Tijd gaat voor', note: 'Het advies. Past het anders niet, dan mag een spier deze week onder zijn minimum', short: 'Tijd gaat voor' },
      { value: 'minimum', label: 'Minimum gaat voor', note: 'Elke spier houdt zijn minimum, ook als de training dan langer duurt', short: 'Minimum gaat voor' },
    ],
  }),
  grensKracht: def({
    group: 'Kracht',
    title: 'Gewone krachttraining',
    line: 'Hoogstens zo lang, voor een krachttraining die geen beendag is.',
    advice: 0 as 0 | 45 | 60 | 75 | 90,
    help: 'forgeTijdsgrens',
    options: [
      { value: 0, label: 'Tonen, niet inkorten', note: 'Het advies. De hele training staat er; is de kern af, dan zegt een regel na 60 minuten wat nog open staat', short: 'Niet inkorten' },
      { value: 45, label: '45 minuten', short: '45 min' },
      { value: 60, label: '60 minuten', short: '60 min' },
      { value: 75, label: '75 minuten', short: '75 min' },
      { value: 90, label: '90 minuten', short: '90 min' },
    ],
  }),
  grensBeen: def({
    group: 'Kracht',
    title: 'Beendag',
    line: 'Hoogstens zo lang, voor een zware beendag.',
    advice: 0 as 0 | 45 | 60 | 75 | 90,
    help: 'forgeTijdsgrens',
    options: [
      { value: 0, label: 'Tonen, niet inkorten', note: 'Het advies. De hele training staat er; is de kern af, dan zegt een regel na 75 minuten wat nog open staat', short: 'Niet inkorten' },
      { value: 45, label: '45 minuten', short: '45 min' },
      { value: 60, label: '60 minuten', short: '60 min' },
      { value: 75, label: '75 minuten', short: '75 min' },
      { value: 90, label: '90 minuten', short: '90 min' },
    ],
  }),
} as const;

export const FORGE_DURATION: SettingDef[] = [
  {
    id: 'trainingsduur',
    page: 'forge',
    place: { row: true, advanced: true },
    title: 'Trainingsduur',
    note: 'Hoe lang een krachttraining duurt, geleerd uit je trainingen.',
    keywords: ['duur', 'minuten', 'hoe lang', 'kracht', 'schatten', 'leren'],
    help: true,
    showWhen: [B.trainings],
  },
  {
    id: 'forge-tijdsgrens',
    page: 'forge',
    place: { row: true, advanced: true },
    title: 'Hoogstens per krachttraining',
    note: 'Het advies is tonen, niet inkorten: de hele training staat er met kern, bijwerk en extra. Met een grens haalt Forge eerst sets bijwerk weg.',
    keywords: ['tijdsgrens', 'kern', 'extra', 'niet inkorten', 'tonen', 'uitlopen', 'grens', 'hoogstens', 'maximaal', 'max', 'duur', 'minuten', 'hoe lang', 'korter', 'inkorten', 'bijwerk', 'kracht', 'beendag', 'forge', '60 minuten', '75 minuten'],
    sheet: { eyebrow: 'Kracht', title: 'Hoogstens per krachttraining', line: 'Het advies: de hele training tonen, met kern, bijwerk en extra. Met een grens gaat eerst bijwerk weg.' },
    help: true,
    helpKey: 'forgeTijdsgrens',
  },
  {
    id: 'forge-grens-kracht',
    page: 'forge',
    place: { in: 'forge-tijdsgrens' },
    title: 'Gewone krachttraining',
    note: 'Hoogstens zoveel minuten voor een krachttraining die geen beendag is. Het advies is tonen, niet inkorten.',
    keywords: ['tijdsgrens', 'hoogstens', 'kracht', 'bovenlichaam', 'minuten', 'duur', 'inkorten', 'forge'],
    choice: { key: 'grensKracht', def: FORGE_DURATION_CHOICES.grensKracht },
  },
  {
    id: 'forge-samenvoegen-grens',
    page: 'forge',
    place: { in: 'forge-tijdsgrens' },
    title: 'Hoogstens bij samenvoegen',
    note: 'Zo wordt een samengevoegde training nooit langer dan je wilt. Het advies is je eigen tijdsgrens, zonder grens 90 minuten.',
    keywords: ['forge', 'samenvoegen', 'hoogstens', 'minuten', 'tijdsgrens', 'duur', 'gemiste training', 'zware lifts'],
    choice: { key: 'samenvoegenGrens', def: FORGE_DURATION_CHOICES.samenvoegenGrens },
  },
  {
    id: 'forge-grens-been',
    page: 'forge',
    place: { in: 'forge-tijdsgrens' },
    title: 'Beendag',
    note: 'Hoogstens zoveel minuten voor een zware beendag. Het advies is tonen, niet inkorten.',
    keywords: ['tijdsgrens', 'hoogstens', 'beendag', 'benen', 'onderlichaam', 'minuten', 'duur', 'inkorten', 'forge'],
    choice: { key: 'grensBeen', def: FORGE_DURATION_CHOICES.grensBeen },
  },
  {
    id: 'forge-niet-past',
    page: 'forge',
    place: { row: true, advanced: true },
    title: 'Als het niet past',
    note: 'Bij Slim: gaat je tijd voor, of houdt elke spier zijn minimum aan sets per week, ook als de training dan langer duurt.',
    keywords: ['forge', 'slim', 'past niet', 'minimum', 'tijd', 'tijdsgrens', 'langer', 'sets per spier', 'spierbudget', 'inkorten'],
    help: true,
    choice: { key: 'alsHetNietPast', def: FORGE_DURATION_CHOICES.alsHetNietPast },
  },
];
