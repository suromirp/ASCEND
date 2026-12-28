// Quotes, sound and making today lighter or shorter.

import { doneText } from '../../../../text/doneScreen';
import { settingsText } from '../../../../text/settings';
import { B, def } from '../parts';
import type { SettingDef } from '../types';
import { defaultQuoteLanguage } from '../../quoteSettings';

export const ADVICE_SHEET_NOTE = 'Een groot voorstel, zoals een rustiger instap, komt bij het openen één keer als blad naar voren.';

export const TODAY_MISSION_CHOICES = {
  dagcitaat: def({
    group: settingsText.groups.app,
    title: 'Citaat op Vandaag',
    line: 'Het citaat onderaan Vandaag.',
    advice: defaultQuoteLanguage() as 'en' | 'nl' | 'off',
    help: 'dagcitaat',
    options: [
      { value: 'en', label: 'Engels', note: 'De gangbare vertaling, het Nederlands een tik verder', short: 'Engels' },
      { value: 'nl', label: 'Nederlands', note: 'Onze eigen vertaling, het origineel een tik verder', short: 'Nederlands' },
      { value: 'off', label: 'Uit', note: 'Geen citaat onderaan Vandaag', short: 'Uit' },
    ],
  }),
  korterVandaag: def({
    group: settingsText.groups.week,
    title: 'Minder tijd vandaag',
    line: 'In het menu van je missie: dezelfde training in 30, 45 of 60 minuten.',
    advice: 'kern' as 'kern' | 'volume' | 'off',
    help: 'korterVandaag',
    options: [
      { value: 'kern', label: 'Kernsets', note: 'De kernoefeningen of de kern van de loop blijven, de rest gaat eraf', short: 'Kernsets' },
      { value: 'volume', label: 'Minder van alles', note: 'Alle oefeningen blijven, met een set minder per oefening', short: 'Minder van alles' },
      { value: 'off', label: 'Uit', note: 'Geen regel in het menu van je missie', short: 'Uit' },
    ],
  }),
  lichterbenen: def({
    group: settingsText.groups.week,
    title: 'Lichter bij vermoeide benen',
    line: 'Na spierpijn of een zware loop een lichtere beendag of een dag later.',
    advice: 'voorstel' as 'voorstel' | 'regel' | 'uit',
    help: 'lichterbenen',
    options: [
      { value: 'voorstel', label: 'Met een voorstel', note: 'Een kaart met Lichter, een dag later en Liever niet', short: 'Voorstel' },
      { value: 'regel', label: 'Alleen een regel', note: 'Wat opvalt, zonder dat er iets te kiezen is', short: 'Regel' },
      { value: 'uit', label: 'Uit', note: 'Niets, ook niet bij het verplaatsen van een beendag', short: 'Uit' },
    ],
  }),
  lichterbenenHoe: def({
    group: settingsText.groups.week,
    title: 'Hoe licht',
    line: 'Wat Lichter doet met een beendag.',
    advice: 'standaard' as 'standaard' | 'alleen-gewicht' | 'extra',
    help: 'lichterbenenHoe',
    options: [
      { value: 'standaard', label: 'Standaard', note: 'Zeker 3 herhalingen over en een set minder per oefening', short: 'Standaard' },
      { value: 'alleen-gewicht', label: 'Alleen gewicht', note: 'Zeker 3 herhalingen over, alle sets blijven staan', short: 'Alleen gewicht' },
      { value: 'extra', label: 'Extra licht', note: 'Zeker 4 herhalingen over en een set minder', short: 'Extra licht' },
    ],
  }),
} as const;

export const TODAY_MISSION: SettingDef[] = [
  {
    id: 'scherm-na-training',
    page: 'laat-zien',
    place: { row: true },
    title: doneText.setting.title,
    note: doneText.setting.note,
    keywords: doneText.setting.keywords,
    help: true,
  },
  {
    id: 'citaten',
    page: 'laat-zien',
    place: { row: true },
    title: 'Citaat na een training',
    adviceTitle: 'Citaat',
    note: 'Een citaat op het rustige scherm na een training. Uit zetten haalt alleen het citaat weg.',
    keywords: ['citaat', 'quote', 'gedaan', 'afronden', 'feestje', 'scherm', 'mijlpaal', 'citaten'],
    help: true,
  },
  {
    id: 'dagcitaat',
    page: 'app',
    place: { row: true, advanced: true },
    title: 'Citaat op Vandaag',
    note: 'Het citaat onderaan Vandaag, in de taal van de app. Een tik toont het origineel.',
    keywords: ['citaat', 'quote', 'engels', 'nederlands', 'taal', 'stoïcijnen', 'spreuk', 'onderaan', 'uit'],
    help: true,
    choice: { key: 'dagcitaat', def: TODAY_MISSION_CHOICES.dagcitaat },
  },
  {
    id: 'geluid',
    page: 'app',
    place: { in: 'bundel-gevoel' },
    title: 'Geluid',
    note: 'Een alarm als een afteltimer afloopt, bijvoorbeeld bij rekken, en een klank als je een training afrondt. In de Android-app klinkt ook het openingsscherm, één keer per dag.',
    keywords: ['geluid', 'audio', 'tonen', 'klank', 'stil', 'uitzetten', 'timer', 'geluidseffecten'],
    help: true,
  },
  {
    id: 'lichterbenen',
    page: 'planning',
    place: { row: true },
    title: 'Lichter bij vermoeide benen',
    note: 'Na spierpijn of een zware loop een lichtere beendag of een dag later voorstellen. Met een voorstel, alleen een regel of uit.',
    keywords: ['spierpijn', 'benen', 'vermoeid', 'lichter', 'beendag', 'beenindex', 'zware beendag', 'testloop', 'minder gewicht', 'reserve', 'verplaatsen'],
    help: true,
    choice: { key: 'lichterbenen', def: TODAY_MISSION_CHOICES.lichterbenen },
  },
  {
    id: 'lichterbenen-hoe',
    page: 'planning',
    place: { in: 'lichterbenen' },
    title: 'Hoe licht',
    note: 'Wat Lichter doet: zeker 3 herhalingen over en een set minder, alleen het gewicht, of extra licht.',
    keywords: ['lichter', 'beendag', 'herhalingen over', 'reserve', 'sets', 'gewicht', 'spierpijn', 'extra licht'],
    help: true,
    helpKey: 'lichterbenenHoe',
    choice: { key: 'lichterbenenHoe', def: TODAY_MISSION_CHOICES.lichterbenenHoe },
    showWhen: [B.legEaseOffers],
  },
  {
    id: 'korter-vandaag',
    page: 'planning',
    place: { row: true },
    title: 'Minder tijd vandaag',
    note: 'In het menu van je missie dezelfde training korter voorstellen, in 30, 45 of 60 minuten.',
    keywords: ['korter', 'minder tijd', 'geen tijd', 'kort', 'kernsets', 'kern', 'volume', '30 minuten', '45 minuten', '60 minuten', 'missie'],
    help: true,
    helpKey: 'korterVandaag',
    choice: { key: 'korterVandaag', def: TODAY_MISSION_CHOICES.korterVandaag },
  },
  {
    id: 'advies-blad',
    page: 'laat-zien',
    place: { row: true },
    title: 'Belangrijk advies als blad',
    note: ADVICE_SHEET_NOTE,
    keywords: ['advies', 'blad', 'voorstel', 'openen', 'rustiger instap', 'terugkeer', 'golven', 'ladder', 'niet nu', 'melding'],
    help: true,
    helpKey: 'adviesBlad',
  },
];
