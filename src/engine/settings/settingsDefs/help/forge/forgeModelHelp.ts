// Explanations for forgeModelDefs.ts.

import type { SettingsHelp } from '../../../../../data/settingsHelp';
import { TICK_TARGET_NOTE, KEPT_TARGET_NOTE } from '../../forge/forgeModelDefs';

export const FORGE_MODEL_HELP: Record<string, SettingsHelp> = {
  'bundel-rekenmodel': {
    title: 'Rekenmodel',
    lead: 'Zeven keuzes over hoe Forge rekent. Het advies past bij de meeste mensen, je hoeft hier niets te doen.',
    points: [
      { head: 'Staat er Advies', text: 'dan staat alles op het advies. Anders staat er hoeveel keuzes anders staan. Terugzetten kan per keuze, of met Terug naar het advies bovenaan Instellingen.' },
      { head: 'Alleen voorstellen', text: 'het model verandert nooit stil je planning of je trainingen. Het stelt gewichten voor, jij beslist.' },
    ],
  },
  'forge-rekent-mee': {
    title: 'Forge rekent mee',
    lead: 'Forge rekent tijdens je training mee, met de regel van het voorschrift. Wat je zelf typt of al deed, verandert nooit.',
    points: [
      { head: 'Een ander gewicht', text: 'typ je een gewicht, dan zet Forge bij Herh. wat je daarbij waarschijnlijk haalt.' },
      { head: 'Na een set', text: 'ging het anders dan gevraagd, dan past Forge de volgende open set aan, zo nodig ook het gewicht. Na een topset met bekende RIR volgen de terugsets je kracht van die dag.' },
      { head: 'De volgende keer', text: 'haalde je de bovenkant met de gevraagde RIR, dan staat een stap zwaarder klaar. Zonder eigen RIR pas bij 3 of meer boven de bovenkant (10 bij 7+). Terugzetten kan met één tik.' },
      { head: 'Uit', text: 'de vakken blijven zoals voorgesteld en het gewicht volgt alleen je geschatte kracht.' },
    ],
  },
  'forge-afvinken-doel': {
    title: 'Afvinken telt als het doel',
    lead: TICK_TARGET_NOTE,
    points: [
      { head: 'Wanneer het telt', text: 'je deed minstens de gevraagde herhalingen met minstens het gewicht van het voorschrift, en de set erna viel niet 2 of meer tekort. Dat houdt je kracht vast, meer herhalingen tellen half. Een stap zwaarder pas als al je werksets de bovenkant halen, of je topset twee keer op rij. Oudere trainingen tellen met de onderkant van het bereik.' },
      { head: 'Bij twijfel', text: 'vraagt Forge hoeveel je over had: onder het doel, 2 of meer boven het bereik, de eerste set op een zwaarder gewicht en je eerste drie trainingen van een oefening.' },
      { head: 'Uit', text: 'een set zonder eigen RIR telt zoals voorheen. Je log verandert nooit.' },
    ],
  },
  'forge-gelaten-doel': {
    title: 'Gelaten doel telt als antwoord',
    lead: KEPT_TARGET_NOTE,
    points: [
      { head: 'Wanneer het telt', text: 'je vinkte de set af, de herhalingen of het gewicht weken af van wat Forge vroeg, en je liet het bolletje staan. Het bolletje klopt dan: klopt het niet, tik het aan en kies zelf.' },
      { head: 'Waar het in meetelt', text: 'in hoeveel kracht je per set verliest, in de voorspelling van Hoe goed kent Forge je en in de stap zwaarder. Je gewichten kunnen daardoor iets zakken na een training die te zwaar was.' },
      { head: 'Wat niet telt', text: 'een set waar alles Forges eigen getallen waren houdt je kracht vast, maar geldt niet als nieuwe meting. Oudere trainingen zonder wat Forge vroeg en ingelezen trainingen blijven zoals ze waren.' },
      { head: 'Uit', text: 'een doel dat je laat staan telt niet als jouw antwoord als een set anders ging. Je log verandert nooit, ook niet bij Aan.' },
    ],
  },
  'forge-vermoeidheid': {
    title: 'Vermoeidheid per set',
    lead: 'Elke werkset kost de volgende een beetje kracht. Hoeveel verschilt per oefening.',
    points: [
      { head: 'Leren per oefening', text: 'je eigen sets laten zien hoeveel geschatte kracht je per set verliest. Daarmee rekent Forge de latere sets, de verwachte herhalingen en het bijsturen. Een oefening met weinig sets begint bij jouw daling over al je oefeningen. Zonder eigen sets is dat 3%.' },
      { head: 'Vast 3%', text: 'elke oefening krijgt dezelfde daling, wat je ook deed.' },
      { head: 'Waarom', text: 'hoeveel herhalingen je per set verliest hangt af van de oefening, het gewicht en de rust (matig bewijs).' },
    ],
  },
  'forge-tussen-oefeningen': {
    title: 'Vermoeidheid tussen oefeningen',
    lead: 'Staan er meer harde sets voor dezelfde spieren voor een oefening dan normaal, dan begint de eerste set iets lichter.',
    points: [
      { head: 'Wat telt', text: 'werksets met 3 of minder over. Een gedeelde hoofdspier telt een hele set, een hulpspier een halve.' },
      { head: 'Hoeveel', text: 'ongeveer 2% kracht per harde set meer dan normaal, nooit meer dan 10%. Eerst in herhalingen, anders een stap lichter. Met Vermoeidheid per set op Geleerd leert Forge het per oefening, vanaf zes keer.' },
      { head: 'Uit', text: 'alleen de vermoeidheid binnen een oefening telt. Je log verandert nooit.' },
    ],
  },
  'forge-pauze': {
    title: 'Na een pauze lichter beginnen',
    lead: 'Na meer dan vier weken zonder krachttraining rekent het voorstel met 5% minder kracht. Na die training kijkt het opnieuw.',
    points: [
      { head: 'Waarom', text: 'tot ongeveer vier weken verlies je weinig kracht, daarna meer (matig bewijs).' },
      { head: 'Alleen een echte pauze', text: 'rustte alleen deze oefening terwijl je wel krachttraining deed, dan begint hij op je laatste niveau.' },
      { head: 'Uit', text: 'ook na een lange pauze begint het voorstel op je laatste niveau.' },
    ],
  },
};
