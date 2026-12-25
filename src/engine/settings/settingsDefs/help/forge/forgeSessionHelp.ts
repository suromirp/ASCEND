// Explanations for forgeSessionDefs.ts.

import type { SettingsHelp } from '../../../../../data/settingsHelp';

export const FORGE_SESSION_HELP: Record<string, SettingsHelp> = {
  'bundel-rusttimer': {
    title: 'Rusttimer',
    lead: 'Na elke werkset en je laatste opwarmset start de rust, met een tijd per oefening.',
    points: [
      { head: 'Signaal', text: 'of en hoe de rusttimer je laat weten dat de rust om is, kies je in het blad.' },
    ],
  },
  'forge-scherm': {
    title: 'Scherm aan tijdens je training',
    lead: 'Je scherm blijft aan zolang je training open is, ook als je alleen meekijkt.',
    points: [
      { head: 'Uit', text: 'dan volgt je scherm de instelling van je telefoon.' },
    ],
  },
  'forge-bijsturen': {
    title: 'Bijsturen in de training',
    lead: 'Was een set zwaarder dan bedoeld, dan stelt Forge voor de volgende sets een lichter gewicht voor.',
    points: [
      { head: 'Wanneer', text: 'herhalingen plus RIR blijven onder de onderkant van het bereik plus de gevraagde RIR. Zonder eigen RIR beslissen de herhalingen.' },
      { head: 'Zo rekent het', text: 'uit die set je kracht van vandaag, iets minder per volgende set. Forge kiest het zwaarste gewicht waarmee je de onderkant nog haalt. Past er niets, dan geen voorstel.' },
      { head: 'Jij beslist', text: 'Lichter zet het gewicht in de open sets die je niet zelf aanpaste. Liever niet laat alles staan.' },
    ],
  },
  'forge-zwaarder': {
    title: 'Zwaarder voorstellen in de training',
    lead: 'Ging een set beter dan gevraagd, dan zet Forge de volgende sets zwaarder. Of het vraagt eerst, of het doet niets.',
    points: [
      { head: 'Zelf zetten', text: 'het advies. In de rijen staat het nieuwe gewicht met een pijl omhoog en het oude doorgestreept. Ongedaan maken zet alles terug. Tik op de markering bij de oefening voor de reden.' },
      { head: 'Eerst vragen', text: 'Forge stelt het voor. Zwaarder zet het, Liever niet laat alles staan.' },
      { head: 'Zo rekent het', text: 'uit die set je kracht van vandaag, iets minder per volgende set. Forge kiest het zwaarste gewicht waarmee je de onderkant nog haalt, zoals bij je voorschrift.' },
      { head: 'Minstens', text: 'een set boven de grens van Sets die meetellen telt als die grens. Je kon dus minstens zoveel.' },
      { head: 'Nooit', text: 'een set die je zelf aanpaste, of een set die al bezig is. Haal je met het zwaardere gewicht de onderkant niet, dan gaat de rest terug naar het vorige gewicht.' },
      { head: 'Alleen deze training', text: 'je plan verandert hierdoor niet. Wat je tilt telt zoals altijd mee voor de volgende keer.' },
    ],
  },
  'forge-spotter': {
    title: 'Zonder spotter',
    lead: 'Een stang op je borst of je schouders kan je klem zetten als je tot het uiterste gaat. Daarom schrijft Forge hier minstens 1 herhaling in reserve voor.',
    points: [
      { head: 'Welke oefeningen', text: 'bankdrukken en schuin bankdrukken met een stang, en squatten met de stang op je rug of voor je. Toestellen, kabels en dumbbells niet.' },
      { head: 'Nooit een slot', text: 'een klein teken bij de eerste set legt het uit. Ging het tot 0, vul dan 0 in: dat wordt bewaard zoals je het deed. Een bewuste 1 waar 0 voorgeschreven stond, telt niet als misser.' },
      { head: 'Veiligheidsarmen', text: 'heeft je sportschool die of een rek met vangers, zet dat aan bij Je sportschool. Dan mag het 0 zijn.' },
    ],
  },
};
