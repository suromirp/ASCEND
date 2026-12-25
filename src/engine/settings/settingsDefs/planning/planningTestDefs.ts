// The test run and the rest day back.

import { settingsText } from '../../../../text/settings';
import { testDueText } from '../../../../text/testDue';
import { def } from '../parts';
import type { SettingDef } from '../types';

export const THRESHOLD_FROM_TEST_NOTE = 'Je hartslag loopt in een halfuur voluit hoger op dan in een stappentest; ASCEND trekt er 2 procent af.';
export const TEST_WITHOUT_STRAP_NOTE = 'Aan de pols zit een horloge er bij hard lopen 5 tot 15 slagen naast, een borstband 1 tot 2.';
export const SHORT_TEST_NOTE = 'Elke week 4 minuten op je drempeltempo aan het begin van een rustige loop. Een losse test zegt weinig, een reeks wel.';

export const PLANNING_TESTS_CHOICES = {
  testStilstaan: def({
    group: settingsText.groups.week,
    title: 'Stilstaan bij een testloop',
    line: 'Wachten voor een stoplicht in je snelste 5 km.',
    advice: 'skip' as 'skip' | 'count',
    help: 'testStilstaan',
    options: [
      { value: 'skip', label: 'Niet meetellen', note: 'De tijd dat je stilstond telt niet, de stops staan erbij', short: 'Niet meetellen' },
      { value: 'count', label: 'Meetellen', note: 'De klok loopt door, zoals het was', short: 'Meetellen' },
    ],
  }),
  drempelUitTest: def({
    group: settingsText.groups.week,
    title: 'Drempel uit je test',
    line: 'Hoeveel van je hartslag in de test je drempel wordt.',
    advice: 'careful' as 'careful' | 'friel',
    help: 'drempelUitTest',
    options: [
      { value: 'careful', label: 'Voorzichtig', note: '98 procent van je hartslag over de laatste 20 minuten', short: 'Voorzichtig' },
      { value: 'friel', label: 'Zoals Friel', note: '100 procent, dezelfde getallen als TrainingPeaks', short: 'Zoals Friel' },
    ],
  }),
  testZonderBand: def({
    group: settingsText.groups.week,
    title: 'Test zonder borstband',
    line: 'Of een test met hartslag van je pols telt voor je drempel.',
    advice: 'skip' as 'skip' | 'margin',
    help: 'testZonderBand',
    options: [
      { value: 'skip', label: 'Telt niet voor je drempel', note: 'Je tempo\'s tellen wel', short: 'Telt niet' },
      { value: 'margin', label: 'Telt met ruime marge', note: '10 slagen marge, pas als twee tests het eens zijn', short: 'Ruime marge' },
    ],
  }),
  testRust: def({
    group: settingsText.groups.week,
    title: 'Rust voor een test',
    line: 'Hoelang na een zware loop- of beendag een testloop mag staan.',
    advice: 72 as 72 | 48,
    help: 'testRust',
    options: [
      { value: 72, label: '72 uur', note: 'Twee dagen ertussen, de test op de derde dag', short: '72 uur' },
      { value: 48, label: '48 uur', note: 'Eén dag ertussen', short: '48 uur' },
    ],
  }),
} as const;

export const PLANNING_TESTS: SettingDef[] = [
  {
    id: 'bundel-testloop',
    page: 'planning',
    place: { row: true },
    title: 'Testloop',
    search: false,
    sheet: { eyebrow: settingsText.groups.week, title: 'Testloop', line: 'Hoe een test telt en wanneer hij komt.' },
  },
  {
    id: 'twijfeltest',
    page: 'laat-zien',
    place: { row: true },
    title: 'Twijfeltest eerst vragen',
    note: 'Is een testloop duidelijk trager dan je vorige, niet sneller of onwaarschijnlijk veel sneller dan je gewone lopen, dan krijg je eerst de vraag of hij meetelt voor je tempo\'s.',
    keywords: ['test', 'testloop', 'tempo', 'trager', 'wind', 'telt mee', 'telt niet mee', 'slechte dag', 'voorspelling', 'vdot'],
    help: true,
  },
  {
    id: 'test-stilstaan',
    page: 'planning',
    place: { in: 'bundel-testloop' },
    title: 'Stilstaan bij een testloop',
    note: 'Of de tijd dat je voor een stoplicht stond meetelt in je snelste 5 km.',
    keywords: ['test', 'testloop', 'stoplicht', 'stilstaan', 'wachten', 'pauze', 'auto-pauze', 'stops', 'snelste 5 km'],
    help: true,
    helpKey: 'testStilstaan',
    choice: { key: 'testStilstaan', def: PLANNING_TESTS_CHOICES.testStilstaan },
  },
  {
    id: 'nieuwe-test',
    page: 'laat-zien',
    place: { row: true },
    title: 'Nieuwe test voorstellen bij stilstand',
    note: 'Had je testloop veel stilstand, dan komt er een nieuwe poging als voorstel in plaats van je eerstvolgende harde loop.',
    keywords: ['test', 'testloop', 'stilstaan', 'stoplicht', 'opnieuw', 'nieuwe poging', 'herkansing', 'harde loop'],
    help: true,
    helpKey: 'nieuweTest',
  },
  {
    id: 'test-oud',
    page: 'laat-zien',
    place: { row: true },
    title: testDueText.setting.title,
    note: testDueText.setting.note,
    keywords: ['testloop', 'oud', 'wedstrijd'],
    help: true,
  },
  {
    id: 'test-rust',
    page: 'planning',
    place: { in: 'bundel-testloop' },
    title: 'Rust voor een test',
    note: 'Hoelang na een zware loop- of beendag een testloop mag staan. Het advies is 72 uur.',
    keywords: ['test', 'testloop', 'rust', 'herstel', 'fris', '72 uur', '48 uur', 'lange duurloop', 'zware beendag', 'heuvels', 'benen'],
    help: true,
    helpKey: 'testRust',
    choice: { key: 'testRust', def: PLANNING_TESTS_CHOICES.testRust },
  },
  {
    id: 'drempel-uit-test',
    page: 'planning',
    place: { in: 'bundel-testloop' },
    title: 'Drempel uit je test',
    note: THRESHOLD_FROM_TEST_NOTE,
    keywords: ['drempel', 'drempelhartslag', 'lthr', 'test', 'testloop', 'friel', '98 procent', 'factor', 'zones', 'hartslag'],
    help: true,
    helpKey: 'drempelUitTest',
    choice: { key: 'drempelUitTest', def: PLANNING_TESTS_CHOICES.drempelUitTest },
  },
  {
    id: 'test-zonder-band',
    page: 'planning',
    place: { in: 'bundel-testloop' },
    title: 'Test zonder borstband',
    note: TEST_WITHOUT_STRAP_NOTE,
    keywords: ['borstband', 'band', 'pols', 'polsmeting', 'hartslag', 'drempel', 'test', 'testloop', 'marge'],
    help: true,
    helpKey: 'testZonderBand',
    choice: { key: 'testZonderBand', def: PLANNING_TESTS_CHOICES.testZonderBand },
  },
  {
    id: 'test-klaar-melden',
    page: 'laat-zien',
    place: { row: true },
    title: 'Melden op een testdag',
    note: 'Mist er iets voor je test, zoals je borstband bij je laatste loop, dan één regel in de Briefing.',
    keywords: ['test', 'testloop', 'klaar', 'klaar voor je test', 'borstband', 'band', 'rr', 'hrv', 'elke seconde', 'opslag', 'data recording', 'briefing', 'horloge'],
    help: true,
    helpKey: 'testKlaarMelden',
  },
  {
    id: 'korte-test',
    page: 'planning',
    place: { in: 'bundel-testloop' },
    title: 'Korte test',
    note: SHORT_TEST_NOTE,
    keywords: ['korte test', 'submaximaal', 'submax', 'test', 'hartslag', 'vorm', 'vermoeidheid', 'fitter', 'moe', 'rustige loop', 'drempeltempo', 'stilstaan', 'herstel'],
    help: true,
    helpKey: 'korteTest',
  },
  {
    id: 'rustdag-terug',
    page: 'laat-zien',
    place: { row: true },
    title: 'Rustdag terugzetten voorstellen',
    note: 'Liet een voorstel je rustdag vervallen en is die dag weer leeg, dan komt er een voorstel om hem terug te zetten.',
    keywords: ['rustdag', 'rust', 'herstel', 'terug', 'terugzetten', 'vrij', 'leeg', 'vervallen', 'voorstel'],
    help: true,
    helpKey: 'rustdagTerug',
  },
];
