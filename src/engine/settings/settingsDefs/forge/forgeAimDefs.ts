// What you train strength for, smart shortening, mountain muscles and related choices.

import { B, def } from '../parts';
import type { SettingDef } from '../types';
import { PROPOSAL_LINE } from '../../../../data/proposalLine';

export const FORGE_AIM_CHOICES = {
  doorvoeren: def({
    group: 'Kracht',
    title: 'Wijzigingen doorvoeren',
    line: 'Wat er met de latere sets gebeurt als je een set aanpast.',
    advice: 'equal' as 'equal' | 'shift' | 'off',
    help: 'forgeDoorvoeren',
    options: [
      { value: 'equal', label: 'Gelijke sets', note: 'Latere sets die precies hetzelfde waren nemen de nieuwe waarde over', short: 'Gelijke sets' },
      { value: 'shift', label: 'Zelfde verschil', note: 'Het gewicht van de sets erna schuift evenveel mee', short: 'Zelfde verschil' },
      { value: 'off', label: 'Uit', note: 'Elke set pas je zelf aan', short: 'Uit' },
    ],
  }),
  forgeModus: def({
    group: 'Kracht',
    title: 'Slim of vast',
    line: 'Hoe Forge een training korter maakt als je tijd op is.',
    advice: 'vast' as 'vast' | 'slim',
    help: 'forge-slim',
    options: [
      { value: 'vast', label: 'Vast', note: 'Het advies. De zwaarste oefeningen houden al hun sets, de andere leveren in', short: 'Vast' },
      { value: 'slim', label: 'Slim', note: 'Eerst gaan sets weg van spieren die deze week al genoeg kregen', short: 'Slim' },
    ],
  }),
  // The stored values stay when a label changes (strengthChoices.ts#STRENGTH_AIMS).
  krachtDoel: def({
    group: 'Kracht',
    title: 'Waar train je kracht voor',
    line: 'Bepaalt hoeveel sets elke spier per week nodig heeft, bij Slim en bij Vast.',
    advice: 'hypertrofie' as 'hypertrofie' | 'kracht' | 'lopen_bergen' | 'fitheid',
    help: 'forge-doel',
    options: [
      { value: 'hypertrofie', label: 'Hypertrofie (spieropbouw)', note: 'Het advies. Meer sets per spier, 6 tot 15 herhalingen', short: 'Hypertrofie' },
      { value: 'kracht', label: 'Maximale kracht', note: 'Zwaarder en minder herhalingen op de grote oefeningen, elke spier twee keer per week', short: 'Maximale kracht' },
      { value: 'lopen_bergen', label: 'Sterk voor de berg', note: 'Benen, kuiten en romp voorop, de rest op peil. Past naast veel lopen', short: 'Sterk voor de berg' },
      { value: 'fitheid', label: 'Algemene fitheid', note: 'Alles een beetje, korte trainingen voor het hele lichaam', short: 'Algemene fitheid' },
    ],
  }),
} as const;

export const FORGE_AIM: SettingDef[] = [
  {
    id: 'forge-slim',
    page: 'forge',
    place: { row: true },
    title: 'Slim of vast',
    note: 'Hoe Forge een training korter maakt als je tijd op is: vast, met de zwaarste oefeningen heel, of slim op wat elke spier deze week al kreeg.',
    keywords: ['forge', 'slim', 'vast', 'inkorten', 'korter', 'tijd', 'spieren', 'sets per spier', 'spierbudget', 'week', 'bijwerk', 'kern', 'extra', 'tijdsgrens'],
    help: true,
    choice: { key: 'forgeModus', def: FORGE_AIM_CHOICES.forgeModus },
  },
  {
    id: 'forge-doel',
    page: 'forge',
    place: { row: true },
    title: 'Waar train je kracht voor',
    note: 'Hypertrofie (spieropbouw), maximale kracht, sterk voor de berg of algemene fitheid. Dit bepaalt hoeveel sets elke spier per week nodig heeft, bij Slim en bij Vast.',
    keywords: ['forge', 'doel', 'krachtdoel', 'spiermassa', 'hypertrofie', 'spieropbouw', 'uiterlijk', 'kracht', 'maximale kracht', 'lopen', 'bergen', 'berg', 'fitheid', 'algemene fitheid', 'sets per spier', 'groei', 'onderhoud', 'slim', 'vast'],
    help: true,
    choice: { key: 'krachtDoel', def: FORGE_AIM_CHOICES.krachtDoel },
  },
  {
    id: 'forge-soort',
    page: 'forge',
    place: { in: 'bundel-invullen' },
    title: 'Calisthenics per training',
    note: `Per krachttraining kracht met gewicht, calisthenics met je eigen gewicht, of samen. ${PROPOSAL_LINE}`,
    keywords: ['forge', 'calisthenics', 'eigen gewicht', 'soort', 'training', 'kracht', 'samen', 'ladder', 'push-up', 'optrekken', 'dip', 'handstand', 'bovenlichaam', 'akkoord'],
    help: true,
    helpKey: 'forgeSoort',
  },
  {
    id: 'forge-doorvoeren',
    page: 'forge',
    place: { in: 'bundel-invullen' },
    title: 'Wijzigingen doorvoeren',
    note: 'Pas je het gewicht of de herhalingen van een set aan, dan volgen de latere sets: gelijke sets, met hetzelfde verschil, of niet.',
    keywords: ['forge', 'kracht', 'doorvoeren', 'doorgeven', 'overnemen', 'gewicht', 'herhalingen', 'sets', 'workout', 'invoer', 'bij het invullen'],
    help: true,
    helpKey: 'forgeDoorvoeren',
    choice: { key: 'doorvoeren', def: FORGE_AIM_CHOICES.doorvoeren },
  },
  {
    id: 'forge-schijven',
    page: 'laat-zien',
    place: { row: true },
    title: 'Schijven bij de set tonen',
    note: 'Onder elke werkset met een stang een kleine regel met de schijven per kant. Standaard uit; het cijferblok toont ze altijd.',
    keywords: ['forge', 'schijven', 'stang', 'per kant', 'calculator', 'sets', 'workout', 'bij het invullen'],
    help: true,
    helpKey: 'forgeSchijven',
  },
  {
    id: 'forge-opwarmset-later',
    page: 'forge',
    place: { in: 'bundel-invullen' },
    title: 'Opwarmset later dempen',
    note: 'Een opwarmset op een beweging die al warm is staat gedempt, met één zin waarom. Afvinken of laten liggen, laten liggen telt niet als gemist.',
    keywords: ['forge', 'kracht', 'opwarmen', 'opwarmset', 'aanloopset', 'warm', 'later', 'dempen', 'overslaan', 'leg press'],
    help: true,
    helpKey: 'forgeOpwarmsetLater',
  },
  {
    id: 'forge-bergspieren-aan',
    page: 'laat-zien',
    place: { row: true },
    title: 'Spieren voor de berg',
    adviceTitle: 'Spieren voor de berg',
    note: 'Bij een bergdoel zegt de weekterugblik het als kuiten, scheenspier, bilspieren of je evenwicht vier weken te weinig sets kregen, met een voorstel voor één oefening. Dat staat ook bovenaan de training. Valt je enige beendag vaak uit, dan komt er bij elk doel een voorstel voor één beenoefening in een andere training.',
    keywords: ['spieren', 'spierindex', 'kuiten', 'kuit', 'tibialis', 'scheen', 'bilspieren', 'billen', 'berg', 'bergdoel', 'tocht', 'sets', 'ruilen', 'weekterugblik', 'aan', 'uit', 'melding', 'voorstel', 'forge', 'kracht', 'enkel'],
    help: true,
    helpKey: 'forgeBergspieren',
    showWhen: [B.forge],
  },
  {
    id: 'forge-enkel',
    page: 'laat-zien',
    place: { row: true },
    title: 'Enkel en evenwicht',
    note: 'Bij een bergdoel ook een voorstel voor een evenwichtsoefening als je die vier weken bijna niet deed. Evenwichtstraining verlaagt verzwikkingen met ongeveer een derde. Het advies is aan.',
    keywords: ['enkel', 'enkels', 'evenwicht', 'balans', 'verzwikken', 'verstuiken', 'één been', 'op één been staan', 'star excursion', 'proprioceptie', 'berg', 'forge'],
    help: true,
    helpKey: 'forgeEnkel',
    showWhen: [B.forge, B.mountain],
  },
];
