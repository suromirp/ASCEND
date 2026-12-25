// Explanations for forgeGymDefs.ts.

import type { SettingsHelp } from '../../../../../data/settingsHelp';

export const FORGE_GYM_HELP: Record<string, SettingsHelp> = {
  'bundel-sportschool': {
    title: 'Sportschool',
    lead: 'Train je in twee sportscholen, kies dan hier waar je nu bent.',
    points: [
      { head: 'Wat erbij hoort', text: 'de stangen, schijven en dumbbells, de gewichten per toestel en wat bekend is over de gewichten die je gebruikte.' },
      { head: 'Je log', text: 'een nieuwe krachttraining onthoudt zijn sportschool. Oudere trainingen hebben dat niet en tellen overal mee.' },
    ],
  },
  spotterrek: {
    title: 'Veiligheidsarmen',
    lead: 'Zijn er in deze sportschool veiligheidsarmen of een rek met vangers, dan kun je een stang laten zakken als het niet lukt.',
    points: [
      { head: 'Dan mag het 0 zijn', text: 'Forge schrijft bij een stangoefening dan geen extra reserve voor, ook niet met Zonder spotter aan.' },
      { head: 'Per sportschool', text: 'dit hoort bij de sportschool die je koos. In een andere sportschool zonder rek staat het weer uit.' },
    ],
  },
  'opwarm-gereedschap': {
    title: 'Warming-up',
    lead: 'De warming-up kiest per stap een oefening die kan met wat er in je sportschool staat.',
    points: [
      { head: 'Zonder elastiek', text: 'dat is de standaard. Dan doe je bijvoorbeeld face pulls aan de kabel in plaats van band pull-aparts.' },
      { head: 'Per sportschool', text: 'wat je hier aanzet en wat je met Ruilen kiest, hoort bij deze sportschool.' },
      { head: 'Afgeleid', text: 'de vervangers doen hetzelfde werk met ander gereedschap. Ze zijn niet los onderzocht.' },
    ],
  },
  'opwarm-timer': {
    title: 'Timer bij de warming-up',
    lead: 'Elke oefening van de warming-up heeft een vaste tijd. De timer telt die af.',
    points: [
      { head: 'Zelf starten', text: 'het advies. Je tikt op de timer als je begint. Loopt hij af, dan vinkt de stap zichzelf af; een tik haalt het vinkje weg.' },
      { head: 'Vanzelf de volgende', text: 'na een vinkje start de timer van de volgende stap. De eerste start je zelf.' },
      { head: 'Uit', text: 'geen timerknop, alleen vinkjes.' },
    ],
  },
  'forge-dumbbells': {
    title: 'Dumbbells in je log',
    lead: 'Sommigen loggen bij een duwoefening het totaal van twee dumbbells, anderen het gewicht per dumbbell.',
    points: [
      { head: 'Vanzelf herkennen', text: 'MacroFactor logt twee dumbbells samen, dus zo\'n training telt voor de helft: Forge vraagt het gewicht per dumbbell, zoals je het pakt. Bij trainingen die je zelf logde geldt: een gewicht boven je zwaarste dumbbell, tot het dubbele, betekent totaal. Log je ook lichtere oefeningen als totaal, kies dan Totaal van twee.' },
      { head: 'Totaal', text: 'de gewichten zijn sommen van twee gelijke dumbbells uit je rek, zoals "60 kg (2 x 30)".' },
      { head: 'Eén dumbbell', text: 'een oefening met één dumbbell, zoals de goblet squat, wordt nooit verdubbeld.' },
    ],
  },
  toestelgewichten: {
    title: 'Standen per toestel',
    lead: 'Een stand is een gewicht dat een kabel of toestel in jouw sportschool heeft. Forge onthoudt ze zelf. Hier pas je ze aan.',
    points: [
      { head: 'Weghalen', text: 'tik op een stand om hem door te strepen, zoals een typefout. Nog een tik zet hem terug.' },
      { head: 'Veel tegelijk', text: 'vaste stappen vul je in één keer in, als lijst of bereik: 4,5 tot 113 per 7.' },
      { head: 'Alleen deze standen', text: 'dan stelt Forge nooit een gewicht voor dat je niet zelf intikte, anders schat het ook ertussen en erboven. Standen horen bij een sportschool. Wissen laat je logboek staan.' },
    ],
  },
  'standen-onthouden': {
    title: 'Standen onthouden',
    lead: 'Forge onthoudt de gewichten die je op een kabel of toestel met blok afvinkt. Minder en Meer springen dan van stand naar stand.',
    points: [
      { head: 'Zonder vraag', text: 'na het afvinken staat er een regel met Terugdraaien. Die haalt alleen de stand weg, niet je set.' },
      { head: 'Eerste keer', text: 'bij een nieuw toestel neemt Forge de gewichten over uit je eerdere trainingen in deze sportschool. Een oude typefout streep je weg bij Standen per toestel.' },
      { head: 'Uit', text: 'er komen geen standen bij. Wat er staat blijft werken, anders gaan Minder en Meer met de stap van je sportschool.' },
    ],
  },
  tussengewichten: {
    title: 'Tussengewichten',
    lead: 'Een los plaatje of magneet bij het blok van een toestel vul je één keer in. Het telt op bij elk gewicht van het blok.',
    points: [
      { head: 'Voorbeeld', text: 'een blok per 5 kg met 2,3 kg los geeft 65, 67,3, 70 en verder. Forge toont het als 70 + 2,3.' },
      { head: 'Waar het geldt', text: 'alle toestellen met een gewichtstapel in deze sportschool. Per toestel kies je een eigen tussengewicht of geen.' },
      { head: 'Meer dan één', text: 'hoogstens drie, zoals 1,25 en 2,5. Ze tellen alleen of samen, elk één keer.' },
    ],
  },
};
